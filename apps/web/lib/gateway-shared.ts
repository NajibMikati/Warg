/**
 * ──────────────────────────────────────────────────────────────────────────
 *  SHARED DOOR LOGIC — one decision path for every door warg stands in
 * ──────────────────────────────────────────────────────────────────────────
 *
 * The LLM gateway sees a tool call as text in a request; the MCP proxy sees
 * it where it executes. Both doors authenticate the same warg key, run the
 * same first-match-wins policy decision, layer the same trust-tier baseline
 * (most restrictive wins), and record through the same atomic append path.
 * This module is that shared spine, extracted from lib/gateway.ts so the MCP
 * proxy reuses it instead of forking a copy.
 *
 * Everything here FAILS OPEN on internal errors: a broken policy engine must
 * never deny a customer's agent. Only an explicit, successful match blocks.
 */

import {
  PolicyEngine,
  computeHash,
  type AgentEvent,
  type DecisionTrace,
  type Policy,
  type SealedEvent,
} from "@accountability/core";
import { getStore, appendToSession } from "./store";
import { loadRules, classifyAction, classifyEvent, type ReversibilityRule } from "./reversibility";
import { tierBaseline, GOV_AGENT, TRUST_ACTION, DEFAULT_TIER, type Tier } from "./trust";
import { hashApiKey } from "./api-key";

export type { DecisionTrace } from "@accountability/core";

/** A governed action extracted from the request (a tool/function call). */
export interface ToolCall {
  name: string;
  inputs: Record<string, unknown>;
}

/* ── Policy decision (synchronous, fail-open) ──────────────────────────────*/

export interface GatewayDecision {
  decision: "allow" | "block" | "require_approval";
  call?: ToolCall;
  rule?: Policy;
  observed?: number;
}

/**
 * Evaluate tool calls against the account's policies. SYNCHRONOUS once rules
 * are loaded, and FAILS OPEN: any error → allow + log. We only block on an
 * explicit, successful match.
 */
export function decide(
  rules: Policy[],
  calls: ToolCall[],
  agentId: string,
  /** Per-call reversibility class, so a rule can match `class == irreversible`. */
  classOf?: (call: ToolCall) => string | undefined,
): GatewayDecision {
  try {
    const engine = new PolicyEngine({ rules });
    let pending: GatewayDecision | null = null;
    for (const call of calls) {
      // Pass the acting agent so agent-scoped flow rules evaluate correctly, and
      // the action's class so reversibility-class rules can fire.
      const d = engine.evaluate(call.name, call.inputs, {
        agentId,
        reversibilityClass: classOf?.(call),
      });
      if (d.decision === "block") {
        return { decision: "block", call, rule: d.rule, observed: d.observed };
      }
      if (d.decision === "require_approval" && !pending) {
        pending = { decision: "require_approval", call, rule: d.rule, observed: d.observed };
      }
    }
    return pending ?? { decision: "allow" };
  } catch (err) {
    // FAIL OPEN — never deny the agent because our policy code threw.
    console.error("[warg:door] policy evaluation threw — failing open", err);
    return { decision: "allow" };
  }
}

/* ── Trust-tier enforcement (cached; keeps the request path fast) ──────────*/

interface TierEntry {
  tier: Tier;
  suspended: boolean;
}
interface TierContext {
  tiers: Map<string, TierEntry>;
  rules: Map<string, ReversibilityRule>;
  at: number;
}
const TIER_TTL_MS = 30_000;
const tierCache = new Map<string, TierContext>();

/** Latest assigned tier per agent for an account, read from trust events. */
async function loadTierMap(accountId: string): Promise<Map<string, TierEntry>> {
  const store = getStore();
  const { events } = await store.query({
    account_id: accountId,
    action_type: TRUST_ACTION,
    limit: 1000,
    offset: 0,
  });
  const chron = [...events].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  const map = new Map<string, TierEntry>();
  for (const e of chron) {
    const o = (e.outcome ?? {}) as Record<string, unknown>;
    const target = String(o.target ?? "");
    if (!target) continue;
    map.set(target, { tier: (o.tier as Tier) ?? DEFAULT_TIER, suspended: Boolean(o.suspended) });
  }
  return map;
}

/** Cached tier + reversibility context, refreshed in the background. */
async function tierContext(accountId: string): Promise<TierContext> {
  const hit = tierCache.get(accountId);
  if (hit && Date.now() - hit.at < TIER_TTL_MS) return hit;
  const [tiers, rules] = await Promise.all([loadTierMap(accountId), loadRules(accountId)]);
  const ctx = { tiers, rules, at: Date.now() };
  tierCache.set(accountId, ctx);
  return ctx;
}

/**
 * Layer the agent's tier baseline onto the explicit policy decision.
 * Enforcement engages only for an EXPLICITLY assigned agent (unassigned stays
 * autonomous, so existing behavior is preserved). The most restrictive verdict
 * wins; a suspended agent is blocked outright.
 */
export async function applyTier(
  accountId: string,
  agentId: string,
  calls: ToolCall[],
  decision: GatewayDecision,
): Promise<GatewayDecision> {
  if (agentId === GOV_AGENT) return decision;
  const ctx = await tierContext(accountId);
  const entry = ctx.tiers.get(agentId);
  if (!entry) return decision; // unassigned → tier enforcement is opt-in

  if (entry.suspended) {
    const call = decision.call ?? calls[0];
    return { decision: "block", call, rule: decision.rule, observed: decision.observed };
  }
  if (decision.decision === "block") return decision; // already most restrictive

  for (const call of calls) {
    const cls = classifyEvent({ tool_name: call.name, action_type: call.name }, ctx.rules).classification;
    const baseline = tierBaseline(entry.tier, cls);
    if (baseline === "require_approval" && decision.decision === "allow") {
      return { decision: "require_approval", call, rule: decision.rule, observed: decision.observed };
    }
  }
  return decision;
}

/* ── Unified decision (policy + tier) with a structured trace ──────────────*/

/** A human-readable rule name for the trace (label, else action + condition). */
function ruleName(rule: Policy): string {
  if (rule.label && rule.label.length > 0) return rule.label;
  const cond = rule.field && rule.field.length > 0 ? ` ${rule.field} ${rule.operator} ${rule.threshold}` : "";
  return `${rule.action_type}${cond}`;
}

function ruleExpr(rule: Policy): string | undefined {
  if (rule.field && rule.field.length > 0) return `${rule.field} ${rule.operator} ${rule.threshold}`;
  if (rule.value) return `${rule.field || "class"} ${rule.operator} ${rule.value}`;
  return undefined;
}

export interface ResolvedDecision {
  decision: GatewayDecision;
  trace: DecisionTrace;
  /** The reversibility class of the governing call (the first when allow). */
  governingClass: string;
}

/**
 * Resolve a tool call the way both doors do — first-match policy, then the
 * agent's tier baseline (most restrictive wins) — and capture the WHOLE
 * resolution as one DecisionTrace. Fails open (and records fail_open) so a
 * broken policy path never denies the agent. Gateway and MCP call this with the
 * same inputs, so they produce identical traces for the same logical action.
 */
export async function resolveDecision(
  accountSlug: string,
  agentId: string,
  calls: ToolCall[],
  enforceRules: Policy[],
): Promise<ResolvedDecision> {
  try {
    const ctx = await tierContext(accountSlug);
    const classOf = (call: ToolCall): string =>
      classifyAction(call.name, call.name, call.inputs, ctx.rules);

    const policyDecision = decide(enforceRules, calls, agentId, classOf);
    const finalDecision = await applyTier(accountSlug, agentId, calls, policyDecision);

    const governingCall = finalDecision.call ?? policyDecision.call ?? calls[0];
    const governingClass = governingCall ? classOf(governingCall) : "irreversible";

    const policyTrace: DecisionTrace["policy"] = policyDecision.rule
      ? {
          matched: ruleName(policyDecision.rule),
          decision: policyDecision.decision,
          rule_expr: ruleExpr(policyDecision.rule),
          ...(policyDecision.rule.id ? { rule_id: policyDecision.rule.id } : {}),
        }
      : "no match";

    let tierTrace: DecisionTrace["tier"] = "not enforced";
    if (agentId !== GOV_AGENT) {
      const entry = ctx.tiers.get(agentId);
      if (entry) {
        const upgraded =
          policyDecision.decision !== finalDecision.decision
            ? `${policyDecision.decision}→${finalDecision.decision}`
            : undefined;
        tierTrace = {
          agentTier: entry.tier,
          baselineApplied: Boolean(upgraded) || entry.suspended,
          ...(upgraded ? { upgraded } : {}),
        };
      }
    }

    const trace: DecisionTrace = {
      classified: governingClass,
      policy: policyTrace,
      tier: tierTrace,
      final: finalDecision.decision,
    };
    return { decision: finalDecision, trace, governingClass };
  } catch (err) {
    // FAIL OPEN — a broken policy path forwards the action and says so.
    console.error("[warg:door] resolveDecision threw — failing open", err);
    return {
      decision: { decision: "allow" },
      trace: { classified: "irreversible", policy: "no match", tier: "not enforced", final: "allow", fail_open: true },
      governingClass: "irreversible",
    };
  }
}

/* ── Recording (fire-and-forget, never delays the response) ────────────────*/

export interface RecordParams {
  accountSlug: string;
  agentId: string;
  sessionId: string;
  authority: string;
  /** metadata.gateway value: "openai" | "anthropic" | "mcp". */
  door: string;
  action_type: string;
  tool_name: string | null;
  inputs: Record<string, unknown>;
  outcome: Record<string, unknown>;
  status: AgentEvent["status"];
  reasoning?: string | null;
  /** Extra metadata keys merged into the event's metadata (e.g. mcp_server). */
  extraMeta?: Record<string, unknown>;
  /** Pre-generated event id, so a response body can reference the event. */
  id?: string;
}

/**
 * Build a hash-chained event and insert it. Reuses the SAME integrity
 * primitive (computeHash) and store as the SDK ingest path, so door-captured
 * evidence is verifiable by the exact same verifyChain. Best-effort: never
 * throws.
 */
export async function recordEvent(p: RecordParams): Promise<void> {
  try {
    const store = getStore();
    // Classify at capture: stamp the reversibility class into metadata (covered
    // by the event hash, zero schema change) so policy and the panel can read it
    // without recomputing. One place for both server doors. A caller-supplied
    // class in extraMeta wins. Best-effort — never blocks recording.
    const extra = p.extraMeta ?? {};
    let revClass = extra.reversibility_class;
    if (typeof revClass !== "string") {
      try {
        // Reuse the 30s-cached reversibility rules (same cache the tier path
        // uses), so stamping adds no extra DB round-trip on the hot path.
        const { rules } = await tierContext(p.accountSlug);
        revClass = classifyAction(p.action_type, p.tool_name, p.inputs, rules);
      } catch {
        /* leave unset → consumers fall back to compute-on-read */
      }
    }
    // Atomic append: serializes against concurrent writers to the same
    // session and re-chains on conflict, so the chain can never fork.
    await appendToSession(
      store,
      p.sessionId,
      async (prevHash) => {
        const draft: AgentEvent = {
          id: p.id ?? crypto.randomUUID(),
          timestamp: new Date().toISOString(),
          agent_id: p.agentId,
          session_id: p.sessionId,
          action_type: p.action_type,
          tool_name: p.tool_name,
          inputs: p.inputs,
          reasoning: p.reasoning ?? null,
          authority: p.authority,
          outcome: p.outcome,
          status: p.status,
          metadata: {
            account_id: p.accountSlug,
            gateway: p.door,
            ...(typeof revClass === "string" ? { reversibility_class: revClass } : {}),
            ...extra,
          },
          prev_hash: prevHash,
          hash: null,
        };
        const hash = await computeHash(draft, prevHash);
        return { ...draft, hash } satisfies SealedEvent;
      },
      p.accountSlug,
    );
  } catch (err) {
    // Recording must never affect the host agent or surface an error.
    console.error("[warg:door] record failed (swallowed)", err);
  }
}

/** Kick off recording without awaiting — the response is already on its way. */
export function fireRecord(p: RecordParams): void {
  void recordEvent(p);
}

/* ── Auth ──────────────────────────────────────────────────────────────────*/

/** Warg key may arrive as `Authorization: Bearer` (OpenAI) or `x-api-key` (Anthropic). */
export function wargKeyFrom(headers: Headers): string | null {
  const auth = headers.get("authorization") ?? "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    const t = auth.slice(7).trim();
    if (t) return t;
  }
  const xk = headers.get("x-api-key");
  return xk && xk.trim().length > 0 ? xk.trim() : null;
}

export type WargAuth =
  | { ok: true; accountSlug: string; keyId: string }
  | { ok: false; reason: string };

/** Resolve the presented warg key to an account (and touch last_used_at). */
export async function resolveWargAccount(headers: Headers): Promise<WargAuth> {
  const presented = wargKeyFrom(headers);
  if (!presented) return { ok: false, reason: "Missing Warg API key." };
  try {
    const resolved = await getStore().resolveApiKey(await hashApiKey(presented));
    if (!resolved) return { ok: false, reason: "Invalid or revoked Warg API key." };
    void getStore().touchApiKey(resolved.key_id).catch(() => {});
    return { ok: true, accountSlug: resolved.account_slug, keyId: resolved.key_id };
  } catch {
    return { ok: false, reason: "Could not verify Warg API key." };
  }
}

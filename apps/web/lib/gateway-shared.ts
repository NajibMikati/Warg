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
  redactParts,
  DEFAULT_REDACTION_CONFIG,
  INTENT_DRIFT_FIELD,
  type AgentEvent,
  type DecisionTrace,
  type Policy,
  type RedactionConfig,
  type SealedEvent,
} from "@accountability/core";
import { getStore, appendToSession } from "./store";
import { loadRules, classifyAction, classifyEvent, type ReversibilityRule } from "./reversibility";
import { tierBaseline, GOV_AGENT, TRUST_ACTION, DEFAULT_TIER, type Tier } from "./trust";
import { hashApiKey } from "./api-key";
// Imported as a namespace so the lazy drift call goes through the module and can
// be spied/asserted in tests (the "scoreDrift is never called" guarantee).
import * as intentDrift from "./intent-drift";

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
  /** Set when this block was forced by an opt-in fail-closed scope. */
  failClosed?: true;
  /** Human reason, present for fail-closed blocks. */
  reason?: string;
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
  /** The acting agent's failure mode for an ENGINE-level error. Default "open". */
  failMode: "open" | "closed" = "open",
  /**
   * Per-call intent-drift score (0..1), precomputed by `resolveDecision` ONLY
   * when an enabled rule references `intent_drift`. Null/absent = the
   * `intent_drift` condition never matches (fail-open).
   */
  driftOf?: (call: ToolCall) => number | null,
): GatewayDecision {
  try {
    const engine = new PolicyEngine({ rules });
    let pending: GatewayDecision | null = null;
    for (const call of calls) {
      // Pass the acting agent so agent-scoped flow rules evaluate correctly, the
      // action's class so reversibility-class rules can fire, and the drift score
      // so an `intent_drift` rule can fire (null when none applies).
      const d = engine.evaluate(call.name, call.inputs, {
        agentId,
        reversibilityClass: classOf?.(call),
        intentDrift: driftOf?.(call) ?? null,
      });
      // A fail-closed RULE blocked because its own evaluation threw.
      if (d.failClosed) {
        return { decision: "block", call, rule: d.rule, failClosed: true, reason: d.reason };
      }
      // The ENGINE itself errored: fail open by default, block only if this
      // agent opted into fail-closed. The invariant holds for everyone else.
      if (d.error && failMode === "closed") {
        return {
          decision: "block",
          call,
          failClosed: true,
          reason: "policy engine error, fail-closed enforced",
        };
      }
      if (d.decision === "block") {
        return { decision: "block", call, rule: d.rule, observed: d.observed };
      }
      if (d.decision === "require_approval" && !pending) {
        pending = { decision: "require_approval", call, rule: d.rule, observed: d.observed };
      }
    }
    return pending ?? { decision: "allow" };
  } catch (err) {
    // The decide path itself threw (not a single rule). Honour the agent's
    // failure mode: fail closed blocks, the default fails open.
    console.error("[warg:door] policy evaluation threw", err);
    if (failMode === "closed") {
      return { decision: "block", call: calls[0], failClosed: true, reason: "policy engine error, fail-closed enforced" };
    }
    return { decision: "allow" };
  }
}

/* ── Trust-tier enforcement (cached; keeps the request path fast) ──────────*/

interface TierEntry {
  tier: Tier;
  suspended: boolean;
  /** Per-agent behaviour when the policy ENGINE errors. Default "open". */
  failMode: "open" | "closed";
}
interface TierContext {
  tiers: Map<string, TierEntry>;
  rules: Map<string, ReversibilityRule>;
  /** Account redaction config (defaults merged in), cached with the tier map. */
  redaction: RedactionConfig;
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
    const prev = map.get(target);
    // fail_mode is sticky across assignments that do not restate it, so changing
    // a tier never silently resets a deliberately-set fail-closed posture.
    const failMode =
      o.fail_mode === "closed" ? "closed" : o.fail_mode === "open" ? "open" : prev?.failMode ?? "open";
    map.set(target, {
      tier: (o.tier as Tier) ?? DEFAULT_TIER,
      suspended: Boolean(o.suspended),
      failMode,
    });
  }
  return map;
}

/** Cached tier + reversibility context, refreshed in the background. */
async function tierContext(accountId: string): Promise<TierContext> {
  const hit = tierCache.get(accountId);
  if (hit && Date.now() - hit.at < TIER_TTL_MS) return hit;
  const [tiers, rules, redactionRaw] = await Promise.all([
    loadTierMap(accountId),
    loadRules(accountId),
    getStore()
      .getRedactionConfig(accountId)
      .catch(() => null),
  ]);
  const redaction: RedactionConfig = redactionRaw ?? DEFAULT_REDACTION_CONFIG;
  const ctx = { tiers, rules, redaction, at: Date.now() };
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

/** True iff this rule's primary or ANDed conditions reference intent_drift. */
function ruleUsesIntentDrift(rule: Policy): boolean {
  if (rule.field === INTENT_DRIFT_FIELD) return true;
  return Boolean(rule.all?.some((c) => c.field === INTENT_DRIFT_FIELD));
}

/** True iff at least one ENABLED rule in the set references intent_drift. */
export function rulesUseIntentDrift(rules: Policy[]): boolean {
  return rules.some((r) => r.enabled !== false && ruleUsesIntentDrift(r));
}

/** Optional inputs for the (lazy, off-by-default) intent-drift path. */
export interface ResolveOptions {
  /** Session scope: resolves/stores intent and caches the drift score. */
  sessionId?: string;
  /** Explicit intent (x-warg-intent header / SDK option), if present. */
  intentHint?: string;
  /** Live first messages for best-effort derivation (gateway only). */
  deriveMessages?: { system?: string; user?: string };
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
  opts?: ResolveOptions,
): Promise<ResolvedDecision> {
  try {
    const ctx = await tierContext(accountSlug);
    const failMode = agentId === GOV_AGENT ? "open" : ctx.tiers.get(agentId)?.failMode ?? "open";
    const classOf = (call: ToolCall): string =>
      classifyAction(call.name, call.name, call.inputs, ctx.rules);

    // ── Intent drift (LAZY, OFF BY DEFAULT) ───────────────────────────────
    // scoreDrift runs ONLY when an enabled rule references intent_drift AND the
    // session has a resolvable intent. Otherwise there is zero added latency and
    // zero judge cost. A null score never matches the condition (fail-open).
    let driftOf: ((call: ToolCall) => number | null) | undefined;
    let driftByCall: Map<ToolCall, intentDrift.DriftResult> | undefined;
    if (opts?.sessionId && rulesUseIntentDrift(enforceRules)) {
      const intent = await intentDrift.resolveSessionIntent(accountSlug, opts.sessionId, {
        header: opts.intentHint,
        deriveMessages: opts.deriveMessages,
        accountId: accountSlug,
      });
      if (intent) {
        driftByCall = new Map();
        const scoreByCall = new Map<ToolCall, number | null>();
        await Promise.all(
          calls.map(async (call) => {
            const r = await intentDrift.scoreDrift(
              intent,
              { action_type: call.name, tool_name: call.name, inputs: call.inputs },
              { accountId: accountSlug, sessionId: opts.sessionId },
            );
            scoreByCall.set(call, r ? r.score : null);
            if (r) driftByCall!.set(call, r);
          }),
        );
        driftOf = (call) => scoreByCall.get(call) ?? null;
      }
    }

    const policyDecision = decide(enforceRules, calls, agentId, classOf, failMode, driftOf);
    // A fail-closed block is already most-restrictive; skip tier layering.
    const finalDecision = policyDecision.failClosed
      ? policyDecision
      : await applyTier(accountSlug, agentId, calls, policyDecision);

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

    // Record the drift score + reason only when a drift rule was evaluated and a
    // score was obtained for the governing call (never the prompt or response).
    const governingDrift = governingCall && driftByCall ? driftByCall.get(governingCall) : undefined;

    const trace: DecisionTrace = {
      classified: governingClass,
      policy: policyTrace,
      tier: tierTrace,
      final: finalDecision.decision,
      ...(finalDecision.failClosed ? { fail_closed: true } : {}),
      ...(governingDrift ? { drift: governingDrift } : {}),
    };
    return { decision: finalDecision, trace, governingClass };
  } catch (err) {
    // The resolve path itself threw. Fail open by default (the invariant); a
    // per-agent fail-closed posture blocks instead and records it honestly.
    console.error("[warg:door] resolveDecision threw", err);
    let failMode: "open" | "closed" = "open";
    try {
      const ctx = await tierContext(accountSlug);
      failMode = agentId === GOV_AGENT ? "open" : ctx.tiers.get(agentId)?.failMode ?? "open";
    } catch {
      /* cannot read config → safest is the fail-open invariant */
    }
    if (failMode === "closed") {
      return {
        decision: { decision: "block", call: calls[0], failClosed: true, reason: "policy engine error, fail-closed enforced" },
        trace: { classified: "irreversible", policy: "no match", tier: "not enforced", final: "block", fail_closed: true },
        governingClass: "irreversible",
      };
    }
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
    // Redact BEFORE hashing: the raw value never enters the draft, the hash, or
    // the database. There is no unredacted copy — warg cannot reveal what it
    // never stored. The forwarded provider/tool payload is untouched; this only
    // changes what warg RECORDS. Reuse the 30s-cached config (and rules) so the
    // hot path takes no extra DB round-trip.
    let inputs = p.inputs;
    let outcome = p.outcome;
    let reasoning = p.reasoning ?? null;
    let redactions: { path: string; type: string }[] = [];
    try {
      const { rules, redaction } = await tierContext(p.accountSlug);
      if (typeof revClass !== "string") {
        revClass = classifyAction(p.action_type, p.tool_name, p.inputs, rules);
      }
      const r = redactParts({ inputs, outcome, reasoning }, redaction);
      inputs = r.inputs;
      outcome = r.outcome;
      reasoning = r.reasoning;
      redactions = r.redactions;
    } catch {
      /* config unreachable → record verbatim (never block the host agent) */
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
          inputs,
          reasoning,
          authority: p.authority,
          outcome,
          status: p.status,
          metadata: {
            account_id: p.accountSlug,
            gateway: p.door,
            ...(typeof revClass === "string" ? { reversibility_class: revClass } : {}),
            ...(redactions.length > 0 ? { redactions } : {}),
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

/**
 * ──────────────────────────────────────────────────────────────────────────
 *  WARG GATEWAY — transparent LLM proxy with in-path policy + capture
 * ──────────────────────────────────────────────────────────────────────────
 *
 * Any agent can route its LLM calls through Warg by changing ONE thing: its
 * base URL. The gateway then sits in the request path and:
 *
 *   1. AUTHENTICATES the warg API key (Bearer or x-api-key) → account.
 *   2. Extracts the governed ACTION (a tool/function call in the request).
 *   3. Runs a SYNCHRONOUS policy check BEFORE forwarding. FAILS OPEN: if our
 *      policy code errors, we forward anyway and log — a broken policy engine
 *      must never deny a customer's agent.
 *   4. FORWARDS to the real provider using the account's DECRYPTED provider key.
 *   5. Returns the provider's response UNCHANGED (transparent).
 *   6. AFTER responding, records the exchange as a tamper-evident, hash-chained
 *      event (fire-and-forget) — recording NEVER delays the response.
 *
 * AGENT TYPES (which capture path to use):
 *   • LLM agents (OpenAI/Anthropic/n8n/etc.) → THIS gateway. Zero SDK changes
 *     beyond the base URL; capture + interception happen in the network path.
 *   • Code agents / non-LLM tool actions (custom tools, DB writes, shell) →
 *     the @accountability/core SDK `track()` + generic adapter, which captures
 *     deep in-process actions the gateway can't see. Both paths feed the SAME
 *     event schema, integrity chain, and console.
 */

import {
  PolicyEngine,
  computeHash,
  type AgentEvent,
  type Policy,
  type SealedEvent,
} from "@accountability/core";
import { getStore, appendToSession } from "./store";
import { loadEnforcementRules } from "./governance";
import { loadRules, classifyEvent, type ReversibilityRule } from "./reversibility";
import { tierBaseline, GOV_AGENT, TRUST_ACTION, DEFAULT_TIER, type Tier } from "./trust";
import { hashApiKey } from "./api-key";
import { decryptSecret, isEncryptionConfigured } from "./crypto";
import { parseSseTranscript, extractResponseToolCalls } from "./stream-parse";

export type ProviderName = "openai" | "anthropic";

/** A governed action extracted from the request (a tool/function call). */
interface ToolCall {
  name: string;
  inputs: Record<string, unknown>;
}

interface ProviderConfig {
  provider: ProviderName;
  /**
   * Resolved at REQUEST time (not module load). Bracket-notation env access is
   * used deliberately so Next.js does not statically inline it at build time —
   * the override must be honored from the runtime environment. Lets self-hosters
   * point at Azure/OpenAI-compatible or proxied endpoints.
   */
  upstreamUrl: () => string;
  /** Build the upstream auth headers from the DECRYPTED provider key. */
  authHeaders: (key: string, incoming: Headers) => Record<string, string>;
  /** Pull tool/function calls out of the request body (the governed actions). */
  extractToolCalls: (body: unknown) => ToolCall[];
  /** Best-effort model name for the recorded event. */
  modelOf: (body: unknown) => string | null;
  /** A clean blocked response the calling agent can handle (provider shape). */
  blockedBody: (msg: string, detail: Record<string, unknown>) => unknown;
  /** A clean pending/approval response. */
  pendingBody: (msg: string, detail: Record<string, unknown>) => unknown;
  /** A clean config-error response (e.g. no provider key saved). */
  errorBody: (msg: string) => unknown;
}

/* ── Provider definitions ──────────────────────────────────────────────────*/

export const OPENAI: ProviderConfig = {
  provider: "openai",
  upstreamUrl: () =>
    process.env["WARG_OPENAI_UPSTREAM"] ?? "https://api.openai.com/v1/chat/completions",
  authHeaders: (key) => ({ authorization: `Bearer ${key}` }),
  extractToolCalls: (body) => {
    const out: ToolCall[] = [];
    const b = body as { messages?: unknown };
    const msgs = Array.isArray(b?.messages) ? b.messages : [];
    for (const m of msgs as Record<string, unknown>[]) {
      const tcs = Array.isArray(m?.tool_calls) ? m.tool_calls : [];
      for (const tc of tcs as Record<string, unknown>[]) {
        const fn = tc?.function as { name?: string; arguments?: unknown } | undefined;
        if (fn?.name) out.push({ name: fn.name, inputs: parseArgs(fn.arguments) });
      }
      const fc = m?.function_call as { name?: string; arguments?: unknown } | undefined;
      if (fc?.name) out.push({ name: fc.name, inputs: parseArgs(fc.arguments) });
    }
    return out;
  },
  modelOf: (body) => (body as { model?: string })?.model ?? null,
  blockedBody: (message, warg) => ({
    error: { message, type: "warg_policy_block", code: "policy_block", warg },
  }),
  pendingBody: (message, warg) => ({
    error: { message, type: "warg_pending_approval", code: "pending_approval", warg },
  }),
  errorBody: (message) => ({
    error: { message, type: "warg_gateway_error", code: "gateway_error" },
  }),
};

export const ANTHROPIC: ProviderConfig = {
  provider: "anthropic",
  upstreamUrl: () =>
    process.env["WARG_ANTHROPIC_UPSTREAM"] ?? "https://api.anthropic.com/v1/messages",
  authHeaders: (key, incoming) => ({
    "x-api-key": key,
    "anthropic-version": incoming.get("anthropic-version") ?? "2023-06-01",
  }),
  extractToolCalls: (body) => {
    const out: ToolCall[] = [];
    const b = body as { messages?: unknown };
    const msgs = Array.isArray(b?.messages) ? b.messages : [];
    for (const m of msgs as Record<string, unknown>[]) {
      const content = m?.content;
      if (Array.isArray(content)) {
        for (const block of content as Record<string, unknown>[]) {
          if (block?.type === "tool_use" && typeof block?.name === "string") {
            const input = block.input;
            out.push({
              name: block.name,
              inputs:
                input && typeof input === "object" && !Array.isArray(input)
                  ? (input as Record<string, unknown>)
                  : {},
            });
          }
        }
      }
    }
    return out;
  },
  modelOf: (body) => (body as { model?: string })?.model ?? null,
  blockedBody: (message, warg) => ({
    type: "error",
    error: { type: "warg_policy_block", message },
    warg,
  }),
  pendingBody: (message, warg) => ({
    type: "error",
    error: { type: "warg_pending_approval", message },
    warg,
  }),
  errorBody: (message) => ({ type: "error", error: { type: "warg_gateway_error", message } }),
};

function parseArgs(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  if (typeof raw === "string") {
    try {
      const p = JSON.parse(raw);
      return p && typeof p === "object" && !Array.isArray(p) ? p : {};
    } catch {
      return {};
    }
  }
  return {};
}

/* ── Policy decision (synchronous, fail-open) ──────────────────────────────*/

interface GatewayDecision {
  decision: "allow" | "block" | "require_approval";
  call?: ToolCall;
  rule?: Policy;
  observed?: number;
}

/**
 * Evaluate the request's tool calls against the account's policies. SYNCHRONOUS
 * once rules are loaded, and FAILS OPEN: any error → allow + log. We only block
 * on an explicit, successful match.
 */
function decide(rules: Policy[], calls: ToolCall[], agentId: string): GatewayDecision {
  try {
    const engine = new PolicyEngine({ rules });
    let pending: GatewayDecision | null = null;
    for (const call of calls) {
      // Pass the acting agent so agent-scoped flow rules evaluate correctly.
      const d = engine.evaluate(call.name, call.inputs, { agentId });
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
    console.error("[warg:gateway] policy evaluation threw — failing open", err);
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
 * Layer the agent's tier baseline onto the explicit policy decision. Enforcement
 * engages only for an EXPLICITLY assigned agent (unassigned stays autonomous, so
 * existing behavior is preserved). The most restrictive verdict wins; a suspended
 * agent is blocked outright.
 */
async function applyTier(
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

/* ── Recording (fire-and-forget, never delays the response) ────────────────*/

interface RecordParams {
  accountSlug: string;
  agentId: string;
  sessionId: string;
  authority: string;
  provider: ProviderName;
  action_type: string;
  tool_name: string | null;
  inputs: Record<string, unknown>;
  outcome: Record<string, unknown>;
  status: AgentEvent["status"];
  reasoning?: string | null;
  /** Extra metadata keys merged into the event's metadata (e.g. stream_parse). */
  extraMeta?: Record<string, unknown>;
}

/**
 * Build a hash-chained event and insert it. Reuses the SAME integrity primitive
 * (computeHash) and store as the SDK ingest path, so gateway-captured evidence
 * is verifiable by the exact same verifyChain. Best-effort: never throws.
 */
async function recordEvent(p: RecordParams): Promise<void> {
  try {
    const store = getStore();
    // Atomic append: serializes against concurrent gateway/SDK writes to the
    // same session and re-chains on conflict, so the chain can never fork.
    await appendToSession(
      store,
      p.sessionId,
      async (prevHash) => {
        const draft: AgentEvent = {
          id: crypto.randomUUID(),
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
          metadata: { account_id: p.accountSlug, gateway: p.provider, ...(p.extraMeta ?? {}) },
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
    console.error("[warg:gateway] record failed (swallowed)", err);
  }
}

/** Kick off recording without awaiting — the response is already on its way. */
function fireRecord(p: RecordParams): void {
  void recordEvent(p);
}

/* ── Auth ──────────────────────────────────────────────────────────────────*/

/** Warg key may arrive as `Authorization: Bearer` (OpenAI) or `x-api-key` (Anthropic). */
function wargKeyFrom(headers: Headers): string | null {
  const auth = headers.get("authorization") ?? "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    const t = auth.slice(7).trim();
    if (t) return t;
  }
  const xk = headers.get("x-api-key");
  return xk && xk.trim().length > 0 ? xk.trim() : null;
}

/* ── Main handler ──────────────────────────────────────────────────────────*/

export async function handleGateway(
  request: Request,
  cfg: ProviderConfig,
): Promise<Response> {
  // (a) Authenticate the warg key → account.
  const presented = wargKeyFrom(request.headers);
  if (!presented) {
    return json(401, cfg.errorBody("Missing Warg API key."));
  }
  let accountSlug: string;
  let keyId: string;
  try {
    const resolved = await getStore().resolveApiKey(await hashApiKey(presented));
    if (!resolved) return json(401, cfg.errorBody("Invalid or revoked Warg API key."));
    accountSlug = resolved.account_slug;
    keyId = resolved.key_id;
  } catch {
    return json(401, cfg.errorBody("Could not verify Warg API key."));
  }
  void getStore().touchApiKey(keyId).catch(() => {});

  // (a') Agent identity — one account routes ANY number of agents. We never
  // assume or cap the agent count; identity comes from headers per request.
  const agentId = request.headers.get("x-warg-agent-id")?.trim() || "gateway-agent";
  const sessionId =
    request.headers.get("x-warg-session-id")?.trim() || crypto.randomUUID();
  const authority =
    request.headers.get("x-warg-authority")?.trim() || `account:${accountSlug}`;

  // Read the body ONCE; keep the original bytes for a byte-faithful forward.
  const rawText = await request.text();
  let body: unknown = {};
  try {
    body = JSON.parse(rawText);
  } catch {
    // Not JSON — still forward transparently; nothing to govern.
  }
  const model = cfg.modelOf(body);
  const streaming = (body as { stream?: boolean })?.stream === true;

  // (b)+(c) Extract governed actions and run the SYNCHRONOUS, FAIL-OPEN policy
  // check BEFORE forwarding.
  let decision: GatewayDecision = { decision: "allow" };
  try {
    const calls = cfg.extractToolCalls(body);
    if (calls.length > 0) {
      // Explicit rules first, then the agent's tier baseline (most restrictive wins).
      const rules = await loadEnforcementRules(accountSlug);
      decision = decide(rules, calls, agentId);
      decision = await applyTier(accountSlug, agentId, calls, decision);
    }
  } catch (err) {
    console.error("[warg:gateway] pre-forward policy path threw — failing open", err);
    decision = { decision: "allow" };
  }

  const ruleSummary = decision.rule
    ? {
        action_type: decision.rule.action_type,
        field: decision.rule.field,
        operator: decision.rule.operator,
        threshold: decision.rule.threshold,
        mode: decision.rule.mode,
        observed: decision.observed,
      }
    : null;

  // BLOCK → do NOT forward. Record 'blocked'. Return a clean blocked response.
  if (decision.decision === "block" && decision.call) {
    const msg = `Action "${decision.call.name}" was blocked by a Warg policy and not sent to ${cfg.provider}.`;
    fireRecord({
      accountSlug,
      agentId,
      sessionId,
      authority,
      provider: cfg.provider,
      action_type: "tool_call",
      tool_name: decision.call.name,
      inputs: decision.call.inputs,
      outcome: { blocked_by_policy: true, policy: ruleSummary },
      status: "blocked",
      reasoning: `Blocked in the gateway path before forwarding to ${cfg.provider}.`,
    });
    return json(403, cfg.blockedBody(msg, { rule: ruleSummary }));
  }

  // REQUIRE_APPROVAL → do NOT forward. Record 'pending' (shows in Approvals).
  if (decision.decision === "require_approval" && decision.call) {
    const msg = `Action "${decision.call.name}" is held for human approval and was not sent to ${cfg.provider}.`;
    fireRecord({
      accountSlug,
      agentId,
      sessionId,
      authority,
      provider: cfg.provider,
      action_type: "tool_call",
      tool_name: decision.call.name,
      inputs: decision.call.inputs,
      // outcome.policy is what the Approvals view reads to show the matched rule.
      outcome: { held_for_approval: true, policy: ruleSummary },
      status: "pending",
      reasoning: `Held for approval in the gateway path before forwarding to ${cfg.provider}.`,
    });
    return json(202, cfg.pendingBody(msg, { rule: ruleSummary }));
  }

  // (d) ALLOW → forward to the real provider with the account's DECRYPTED key.
  if (!isEncryptionConfigured()) {
    return json(
      500,
      cfg.errorBody("Gateway is not configured for secure key storage."),
    );
  }
  let providerKey: string;
  try {
    const ciphertext = await getStore().getProviderKeyCiphertext(
      accountSlug,
      cfg.provider,
    );
    if (!ciphertext) {
      return json(
        400,
        cfg.errorBody(
          `No ${cfg.provider} key configured for this workspace. Add one in Settings → Connect.`,
        ),
      );
    }
    providerKey = decryptSecret(ciphertext);
  } catch {
    return json(400, cfg.errorBody("Stored provider key could not be read."));
  }

  let upstream: Response;
  try {
    upstream = await fetch(cfg.upstreamUrl(), {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...cfg.authHeaders(providerKey, request.headers),
      },
      body: rawText,
    });
  } catch (err) {
    // Upstream/network failure: surface a clean error; do NOT hang the agent.
    return json(502, cfg.errorBody(`Upstream ${cfg.provider} request failed: ${String(err)}`));
  }

  const baseMeta = {
    accountSlug,
    agentId,
    sessionId,
    authority,
    provider: cfg.provider,
    action_type: "llm_completion",
    tool_name: model,
    inputs: {
      model,
      message_count: Array.isArray((body as { messages?: unknown })?.messages)
        ? (body as { messages: unknown[] }).messages.length
        : 0,
    },
  } as const;

  // (e) Return the provider response UNCHANGED.
  const passHeaders = new Headers();
  const ct = upstream.headers.get("content-type");
  if (ct) passHeaders.set("content-type", ct);

  if (streaming && upstream.body) {
    // Tee the stream: one copy flows to the caller untouched (never buffered,
    // delayed, or modified); the other is drained in the background and parsed
    // AFTER the fact so streamed exchanges record the same evidence as
    // non-streamed ones (response id, usage, finish reason, emitted tool
    // calls). Recording never gates or delays the streamed bytes.
    const [toCaller, toRecord] = upstream.body.tee();
    const httpStatus = upstream.status;
    const status: AgentEvent["status"] = upstream.ok ? "completed" : "failed";
    void collectStream(toRecord).then((transcript) => {
      const parsed =
        transcript === null
          ? { ok: false as const }
          : parseSseTranscript(transcript, cfg.provider);
      if (!parsed.ok) {
        // Malformed/unparseable SSE: fall back to the minimal outcome, flagged.
        fireRecord({
          ...baseMeta,
          outcome: { provider: cfg.provider, http_status: httpStatus, streamed: true },
          status,
          extraMeta: { stream_parse: "failed" },
        });
        return;
      }
      fireRecord({
        ...baseMeta,
        outcome: {
          provider: cfg.provider,
          http_status: httpStatus,
          streamed: true,
          response_id: parsed.response_id,
          usage: parsed.usage,
          finish_reason: parsed.finish_reason,
          ...(parsed.tool_calls.length > 0
            ? { emitted_tool_calls: parsed.tool_calls }
            : {}),
        },
        status,
      });
    });
    return new Response(toCaller, { status: upstream.status, headers: passHeaders });
  }

  // Non-streaming: receive the full body, return it verbatim, then record async.
  const text = await upstream.text();
  let parsed: Record<string, unknown> | null = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = null;
  }
  // Parity with the streamed path: record any tool calls the model emitted.
  const emitted = extractResponseToolCalls(parsed, cfg.provider);
  fireRecord({
    ...baseMeta,
    outcome: {
      provider: cfg.provider,
      http_status: upstream.status,
      streamed: false,
      response_id: (parsed as { id?: string })?.id ?? null,
      usage: (parsed as { usage?: unknown })?.usage ?? null,
      finish_reason: emitted.finish_reason,
      ...(emitted.tool_calls.length > 0 ? { emitted_tool_calls: emitted.tool_calls } : {}),
    },
    status: upstream.ok ? "completed" : "failed",
  });
  return new Response(text, { status: upstream.status, headers: passHeaders });
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/** Bound on the drained transcript we keep in memory for parsing. */
const MAX_STREAM_TRANSCRIPT_CHARS = 2_000_000;

/**
 * Drain the tee'd recording branch into a transcript string for SSE parsing.
 * Never throws and never affects the caller branch. Returns null when the
 * stream errors or exceeds the memory bound (callers record the fallback
 * shape) — but the stream is always drained to completion either way so the
 * tee never applies backpressure to the caller's copy.
 */
async function collectStream(stream: ReadableStream<Uint8Array>): Promise<string | null> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let overflowed = false;
  try {
    // eslint-disable-next-line no-constant-condition
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!overflowed && value) {
        text += decoder.decode(value, { stream: true });
        if (text.length > MAX_STREAM_TRANSCRIPT_CHARS) {
          overflowed = true;
          text = "";
        }
      }
    }
    return overflowed ? null : text + decoder.decode();
  } catch {
    return null;
  }
}

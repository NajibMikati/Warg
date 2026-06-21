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

import type { AgentEvent } from "@accountability/core";
import { getStore } from "./store";
import { loadEnforcementRules } from "./governance";
import { decryptSecret, isEncryptionConfigured } from "./crypto";
import { parseSseTranscript, extractResponseToolCalls } from "./stream-parse";
// The decision spine (decide / applyTier / recording / auth) is shared with
// the MCP door — see lib/gateway-shared.ts. Do not fork copies of it here.
import {
  resolveDecision,
  fireRecord,
  resolveWargAccount,
  type DecisionTrace,
  type GatewayDecision,
  type RecordParams,
  type ToolCall,
} from "./gateway-shared";
import { tryConsumeGrant, GRANT_TTL_MS } from "./approval-grants";
import { notifyPendingApproval } from "./notify-slack";

export type ProviderName = "openai" | "anthropic";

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

/**
 * Pull the first system + first user message out of a request body for the
 * best-effort intent derivation (OpenAI `messages[]`, Anthropic `system` +
 * `messages[]`). Content may be a string or an array of blocks; we stringify
 * conservatively. Only ever read when a drift rule is enabled and no intent was
 * declared, so it is off the hot path by default.
 */
function firstMessages(body: unknown): { system?: string; user?: string } | undefined {
  const b = body as { system?: unknown; messages?: unknown };
  const msgs = Array.isArray(b?.messages) ? (b.messages as Record<string, unknown>[]) : [];
  let system = typeof b?.system === "string" ? b.system : undefined;
  let user: string | undefined;
  for (const m of msgs) {
    const role = m?.role;
    const content = blockText(m?.content);
    if (role === "system" && !system) system = content;
    if (role === "user" && !user) user = content;
    if (system && user) break;
  }
  if (!system && !user) return undefined;
  return { system, user };
}

/** Flatten message content (string, or an array of {text}/{content} blocks). */
function blockText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((c) => (typeof c === "string" ? c : typeof (c as { text?: unknown })?.text === "string" ? (c as { text: string }).text : ""))
      .filter(Boolean)
      .join(" ");
  }
  return "";
}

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

/* ── Main handler ──────────────────────────────────────────────────────────*/

export async function handleGateway(
  request: Request,
  cfg: ProviderConfig,
): Promise<Response> {
  // (a) Authenticate the warg key → account (shared with the MCP door).
  const auth = await resolveWargAccount(request.headers);
  if (!auth.ok) return json(401, cfg.errorBody(auth.reason));
  const accountSlug = auth.accountSlug;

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
  // The structured trace of the whole resolution (classified → policy → tier →
  // final), persisted on the recorded event as metadata.decision.
  let trace: DecisionTrace | null = null;
  // Set when an approve-then-retry grant let this exact call through once.
  let consumedApprovalId: string | null = null;
  try {
    const calls = cfg.extractToolCalls(body);
    if (calls.length > 0) {
      // One shared path: first-match policy, then the tier baseline, plus the
      // full decision trace (identical to the MCP door for the same action).
      const rules = await loadEnforcementRules(accountSlug);
      // Intent (header > derivation) only matters when a drift rule is enabled;
      // resolveDecision evaluates that laziness internally before touching it.
      const headerIntent = request.headers.get("x-warg-intent")?.trim() || undefined;
      const resolved = await resolveDecision(accountSlug, agentId, calls, rules, {
        sessionId,
        intentHint: headerIntent,
        deriveMessages: firstMessages(body),
      });
      decision = resolved.decision;
      trace = resolved.trace;
      // Approve-then-retry: before holding on require_approval, check whether
      // an operator already approved this exact call (same tool + arguments +
      // agent). Consuming the grant is atomic — it bypasses the rule ONCE.
      if (decision.decision === "require_approval" && decision.call) {
        const grant = await tryConsumeGrant(
          accountSlug,
          agentId,
          decision.call.name,
          decision.call.inputs,
        );
        if (grant) {
          consumedApprovalId = grant.approval_event_id;
          decision = { decision: "allow" };
          trace = { ...trace, final: "allow", grant: true };
        }
      }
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
      door: cfg.provider,
      action_type: "tool_call",
      tool_name: decision.call.name,
      inputs: decision.call.inputs,
      outcome: { blocked_by_policy: true, policy: ruleSummary },
      status: "blocked",
      reasoning: `Blocked in the gateway path before forwarding to ${cfg.provider}.`,
      ...(trace ? { extraMeta: { decision: trace } } : {}),
    });
    return json(403, cfg.blockedBody(msg, { rule: ruleSummary }));
  }

  // REQUIRE_APPROVAL → do NOT forward. Record 'pending' (shows in Approvals).
  // The id is pre-generated so the 202 body can carry approval_id: approving
  // in the console arms a retry grant for this exact call (see lib/approval-grants.ts).
  if (decision.decision === "require_approval" && decision.call) {
    const pendingId = crypto.randomUUID();
    const msg = `Action "${decision.call.name}" is held for human approval and was not sent to ${cfg.provider}.`;
    fireRecord({
      id: pendingId,
      accountSlug,
      agentId,
      sessionId,
      authority,
      door: cfg.provider,
      action_type: "tool_call",
      tool_name: decision.call.name,
      inputs: decision.call.inputs,
      // outcome.policy is what the Approvals view reads to show the matched rule.
      outcome: { held_for_approval: true, policy: ruleSummary },
      status: "pending",
      reasoning: `Held for approval in the gateway path before forwarding to ${cfg.provider}.`,
      ...(trace ? { extraMeta: { decision: trace } } : {}),
    });
    // Fire-and-forget Slack card (same discipline as fireRecord above).
    notifyPendingApproval(accountSlug, {
      id: pendingId,
      agent_id: agentId,
      action_type: "tool_call",
      tool_name: decision.call.name,
      inputs: decision.call.inputs,
      rule: ruleSummary,
    });
    return json(
      202,
      cfg.pendingBody(msg, {
        rule: ruleSummary,
        approval_id: pendingId,
        retry: {
          contract:
            "Approval does not re-execute this call. Once approved, retry the same call (same tool, same arguments, same agent) and it will execute exactly once.",
          window_ms: GRANT_TTL_MS,
        },
      }),
    );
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
          `No ${cfg.provider} key configured for this workspace. Add one in Settings → Connect agents.`,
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

  // Link the executed exchange to the approval decision when a grant let it
  // through, and carry the decision trace (notably grant:true on a retry).
  const approvalMeta = {
    ...(consumedApprovalId ? { approval_id: consumedApprovalId } : {}),
    ...(trace ? { decision: trace } : {}),
  };
  const baseMeta = {
    accountSlug,
    agentId,
    sessionId,
    authority,
    door: cfg.provider,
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
          extraMeta: { ...approvalMeta, stream_parse: "failed" },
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
        extraMeta: approvalMeta,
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
    extraMeta: approvalMeta,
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

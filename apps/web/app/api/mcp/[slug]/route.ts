/**
 * ──────────────────────────────────────────────────────────────────────────
 *  WARG MCP PROXY — /api/mcp/[slug]  (the third capture path)
 * ──────────────────────────────────────────────────────────────────────────
 *
 * Any MCP server registered in Settings → Connect agents → MCP sits behind this
 * route. The gateway sees a tool call as text inside an LLM response; MCP is
 * where the call executes — this proxy puts warg at the execution point.
 *
 * REQUEST LIFECYCLE (mirrors the LLM gateway):
 *   1. AUTHENTICATE  warg key (Authorization: Bearer) → account; the slug
 *      must belong to the account. Failures are JSON-RPC errors.
 *   2. SESSION + IDENTITY  MCP session id ↔ warg session_id (chains stay
 *      per-session). agent_id: x-warg-agent-id → initialize client name →
 *      server default_agent_id → "mcp-client". x-warg-authority honored.
 *   3. PASSTHROUGH  initialize / tools/list / resources/* / prompts/* are
 *      proxied unchanged; recorded only when record_full_traffic is on
 *      (action_type "mcp_protocol"). Evidence is actions, not plumbing.
 *   4. INTERCEPT  tools/call → the SAME first-match-wins policy decision and
 *      trust-tier baseline as the gateway (shared helpers, fail-open), plus
 *      the approve-then-retry grant check. Verdicts are tool-level results
 *      (result.isError true, parseable body) — never protocol errors.
 *   5. FORWARD  byte-for-byte to upstream_url with decrypted auth; progress
 *      notifications pass through unbuffered (SSE tee).
 *   6. RECORD  fire-and-forget after responding, hash-chained via the atomic
 *      append path: tool name → action_type AND tool_name, arguments →
 *      inputs, metadata.gateway = "mcp", metadata.mcp_server = slug.
 */

import { getStore } from "@/lib/store";
import { loadEnforcementRules } from "@/lib/governance";
import {
  resolveDecision,
  fireRecord,
  resolveWargAccount,
  type DecisionTrace,
  type GatewayDecision,
} from "@/lib/gateway-shared";
import { tryConsumeGrant } from "@/lib/approval-grants";
import { notifyPendingApproval } from "@/lib/notify-slack";
import {
  parseJsonRpc,
  rpcError,
  toolVerdictResult,
  forwardUpstream,
  passthroughResponseHeaders,
  readJsonRpcResponse,
  truncateToolResult,
  type JsonRpcMessage,
  type McpServerWithAuth,
} from "@/lib/mcp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Hold-window support: a held tools/call can stay open up to the server's
// hold_window_seconds (default 50) plus forwarding time.
export const maxDuration = 60;

/** Same-instance memory of initialize client names per MCP session id. */
const sessionClientNames = new Map<string, string>();
const MAX_SESSION_NAMES = 2000;

function rememberClientName(sessionId: string | null, name: string | undefined): void {
  if (!sessionId || !name) return;
  if (sessionClientNames.size >= MAX_SESSION_NAMES) {
    const first = sessionClientNames.keys().next().value;
    if (first) sessionClientNames.delete(first);
  }
  sessionClientNames.set(sessionId, name);
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

interface Ctx {
  params: { slug: string };
}

/* ── GET: server-initiated SSE stream — pure passthrough ───────────────────*/

export async function GET(request: Request, ctx: Ctx): Promise<Response> {
  const resolved = await resolve(request, ctx.params.slug, null);
  if (!resolved.ok) return resolved.response;
  const upstream = await forwardUpstream(resolved.server, "GET", null, request.headers);
  return new Response(upstream.body, {
    status: upstream.status,
    headers: passthroughResponseHeaders(upstream),
  });
}

/* ── DELETE: session termination — pure passthrough ────────────────────────*/

export async function DELETE(request: Request, ctx: Ctx): Promise<Response> {
  const resolved = await resolve(request, ctx.params.slug, null);
  if (!resolved.ok) return resolved.response;
  const upstream = await forwardUpstream(resolved.server, "DELETE", null, request.headers);
  return new Response(upstream.body, {
    status: upstream.status,
    headers: passthroughResponseHeaders(upstream),
  });
}

/* ── POST: JSON-RPC messages ───────────────────────────────────────────────*/

export async function POST(request: Request, ctx: Ctx): Promise<Response> {
  const rawText = await request.text();
  let parsedBody: unknown = null;
  try {
    parsedBody = JSON.parse(rawText);
  } catch {
    /* forwarded as-is below; nothing to govern */
  }
  const msg = parseJsonRpc(parsedBody);
  const msgId = msg?.id ?? null;

  const resolved = await resolve(request, ctx.params.slug, msgId);
  if (!resolved.ok) return resolved.response;
  const { server, accountSlug } = resolved;

  // Batched requests cannot be governed call-by-call; fail closed only when
  // a tools/call hides inside one (current MCP revisions do not batch).
  if (Array.isArray(parsedBody)) {
    const hasToolCall = parsedBody.some(
      (m) => parseJsonRpc(m)?.method === "tools/call",
    );
    if (hasToolCall) {
      return json(
        200,
        rpcError(null, -32600, "Batched tools/call is not supported through the warg proxy; send one call per request."),
      );
    }
    return passthrough(server, rawText, request);
  }

  // ── Identity ─────────────────────────────────────────────────────────────
  const mcpSessionId = request.headers.get("mcp-session-id");
  if (msg?.method === "initialize") {
    const clientName = (msg.params as { clientInfo?: { name?: string } } | undefined)?.clientInfo
      ?.name;
    // The session id arrives on the RESPONSE for initialize; remember below.
    const res = await passthrough(server, rawText, request, async (upstream) => {
      rememberClientName(upstream.headers.get("mcp-session-id"), clientName);
    });
    return res;
  }

  const agentId =
    request.headers.get("x-warg-agent-id")?.trim() ||
    (mcpSessionId ? sessionClientNames.get(mcpSessionId) : undefined) ||
    server.default_agent_id ||
    "mcp-client";
  const sessionId =
    request.headers.get("x-warg-session-id")?.trim() ||
    (mcpSessionId ? `mcp-${mcpSessionId}` : crypto.randomUUID());
  const authority =
    request.headers.get("x-warg-authority")?.trim() || `account:${accountSlug}`;

  const identity = { accountSlug, agentId, sessionId, authority, slug: server.slug };

  // ── Non-tool messages: passthrough (recorded only with record_full_traffic).
  if (msg?.method !== "tools/call") {
    return passthrough(server, rawText, request, async (upstream) => {
      if (server.record_full_traffic && msg?.method) {
        fireRecord({
          accountSlug,
          agentId,
          sessionId,
          authority,
          door: "mcp",
          action_type: "mcp_protocol",
          tool_name: msg.method,
          inputs: { method: msg.method },
          outcome: { http_status: upstream.status },
          status: upstream.ok ? "completed" : "failed",
          extraMeta: { mcp_server: server.slug },
        });
      }
    });
  }

  // ── INTERCEPT tools/call ─────────────────────────────────────────────────
  const params = (msg.params ?? {}) as {
    name?: string;
    arguments?: Record<string, unknown>;
    _meta?: { progressToken?: string | number };
  };
  const toolName = typeof params.name === "string" ? params.name : "unknown_tool";
  const args =
    params.arguments && typeof params.arguments === "object" && !Array.isArray(params.arguments)
      ? params.arguments
      : {};
  const progressToken = params._meta?.progressToken;

  // The synchronous, fail-open policy decision (shared with the gateway). The
  // decision trace (classified → policy → tier → final) is identical to the
  // gateway's for the same logical action and is persisted on the event.
  let decision: GatewayDecision = { decision: "allow" };
  let trace: DecisionTrace | null = null;
  let consumedApprovalId: string | null = null;
  try {
    const rules = await loadEnforcementRules(accountSlug);
    const calls = [{ name: toolName, inputs: args }];
    // MCP carries no LLM messages to derive from, so intent comes from the
    // explicit x-warg-intent header (when present). Drift stays lazy/off unless
    // an enabled rule uses it.
    const headerIntent = request.headers.get("x-warg-intent")?.trim() || undefined;
    const resolved = await resolveDecision(accountSlug, agentId, calls, rules, {
      sessionId,
      intentHint: headerIntent,
    });
    decision = resolved.decision;
    trace = resolved.trace;
    if (decision.decision === "require_approval") {
      const grant = await tryConsumeGrant(accountSlug, agentId, toolName, args);
      if (grant) {
        consumedApprovalId = grant.approval_event_id;
        decision = { decision: "allow" };
        trace = { ...trace, final: "allow", grant: true };
      }
    }
  } catch (err) {
    console.error("[warg:mcp] policy path threw — failing open", err);
    decision = { decision: "allow" };
  }

  const ruleName = decision.rule
    ? (decision.rule.label && decision.rule.label.length > 0
        ? decision.rule.label
        : `${decision.rule.action_type}${decision.rule.field ? ` ${decision.rule.field} ${decision.rule.operator} ${decision.rule.threshold}` : ""}`)
    : null;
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

  // BLOCK → do not forward. Tool-level error result the model can read.
  if (decision.decision === "block") {
    const eventId = crypto.randomUUID();
    fireRecord({
      id: eventId,
      ...identityRecord(identity),
      action_type: toolName,
      tool_name: toolName,
      inputs: args,
      outcome: { blocked_by_policy: true, policy: ruleSummary },
      status: "blocked",
      reasoning: "Blocked at the MCP door before reaching the server.",
      extraMeta: { mcp_server: identity.slug, ...(trace ? { decision: trace } : {}) },
    });
    return json(
      200,
      toolVerdictResult(msgId, {
        decision: "blocked",
        rule: ruleName,
        event_id: eventId,
        message: `Tool call "${toolName}" was blocked by a Warg policy and did not reach the server.`,
      }),
    );
  }

  // REQUIRE_APPROVAL → record pending, then hold (progressToken) or return.
  if (decision.decision === "require_approval") {
    const pendingId = crypto.randomUUID();
    fireRecord({
      id: pendingId,
      ...identityRecord(identity),
      action_type: toolName,
      tool_name: toolName,
      inputs: args,
      outcome: { held_for_approval: true, policy: ruleSummary },
      status: "pending",
      reasoning: "Held for approval at the MCP door before reaching the server.",
      extraMeta: { mcp_server: identity.slug, ...(trace ? { decision: trace } : {}) },
    });
    // Fire-and-forget Slack card; covers both the hold-open and the
    // no-progressToken return below (same discipline as fireRecord).
    notifyPendingApproval(identity.accountSlug, {
      id: pendingId,
      agent_id: identity.agentId,
      action_type: toolName,
      tool_name: toolName,
      inputs: args,
      rule: ruleSummary,
    });

    if (progressToken !== undefined) {
      return holdForApproval({
        server,
        identity,
        rawText,
        request,
        msgId,
        toolName,
        args,
        pendingId,
        ruleName,
        progressToken,
        trace,
      });
    }

    return json(
      200,
      toolVerdictResult(msgId, {
        decision: "pending_approval",
        rule: ruleName,
        approval_id: pendingId,
        message:
          "This call is held for human approval. Approved actions can be retried; this call will execute on retry within 10 minutes.",
      }),
    );
  }

  // ALLOW / alert / log → forward; record with the matched policy stamped.
  return forwardAndRecord({
    server,
    identity,
    rawText,
    request,
    msgId,
    toolName,
    args,
    policy: ruleSummary,
    approvalId: consumedApprovalId,
    trace,
  });
}

/* ── Resolution (auth + server) ────────────────────────────────────────────*/

type Resolved =
  | { ok: true; server: McpServerWithAuth; accountSlug: string }
  | { ok: false; response: Response };

async function resolve(
  request: Request,
  slug: string,
  msgId: number | string | null,
): Promise<Resolved> {
  const auth = await resolveWargAccount(request.headers);
  if (!auth.ok) {
    return { ok: false, response: json(401, rpcError(msgId, -32001, auth.reason)) };
  }
  let server: McpServerWithAuth | null = null;
  try {
    server = await getStore().getMcpServer(auth.accountSlug, slug);
  } catch {
    server = null;
  }
  if (!server || !server.enabled) {
    return {
      ok: false,
      response: json(
        404,
        rpcError(msgId, -32001, `No enabled MCP server "${slug}" is registered for this workspace.`),
      ),
    };
  }
  return { ok: true, server, accountSlug: auth.accountSlug };
}

interface Identity {
  accountSlug: string;
  agentId: string;
  sessionId: string;
  authority: string;
  slug: string;
}

function identityRecord(i: Identity) {
  return {
    accountSlug: i.accountSlug,
    agentId: i.agentId,
    sessionId: i.sessionId,
    authority: i.authority,
    door: "mcp",
    extraMeta: { mcp_server: i.slug },
  } as const;
}

/* ── Passthrough (initialize, tools/list, resources/*, prompts/*, ping) ────*/

async function passthrough(
  server: McpServerWithAuth,
  rawText: string,
  request: Request,
  after?: (upstream: Response) => Promise<void>,
): Promise<Response> {
  let upstream: Response;
  try {
    upstream = await forwardUpstream(server, "POST", rawText, request.headers);
  } catch (err) {
    return json(502, rpcError(null, -32002, `Upstream MCP server unreachable: ${String(err)}`));
  }
  if (after) void after(upstream).catch(() => {});
  return new Response(upstream.body, {
    status: upstream.status,
    headers: passthroughResponseHeaders(upstream),
  });
}

/* ── Forward + record (the allow path) ─────────────────────────────────────*/

async function forwardAndRecord(p: {
  server: McpServerWithAuth;
  identity: Identity;
  rawText: string;
  request: Request;
  msgId: number | string | null;
  toolName: string;
  args: Record<string, unknown>;
  policy: Record<string, unknown> | null;
  approvalId: string | null;
  trace?: DecisionTrace | null;
}): Promise<Response> {
  let upstream: Response;
  try {
    upstream = await forwardUpstream(p.server, "POST", p.rawText, p.request.headers);
  } catch (err) {
    fireRecord({
      ...identityRecord(p.identity),
      action_type: p.toolName,
      tool_name: p.toolName,
      inputs: p.args,
      outcome: { error: `Upstream MCP server unreachable: ${String(err)}` },
      status: "failed",
      extraMeta: {
        mcp_server: p.identity.slug,
        ...(p.approvalId ? { approval_id: p.approvalId } : {}),
        ...(p.trace ? { decision: p.trace } : {}),
      },
    });
    return json(502, rpcError(p.msgId, -32002, `Upstream MCP server unreachable: ${String(err)}`));
  }

  const meta = {
    mcp_server: p.identity.slug,
    ...(p.approvalId ? { approval_id: p.approvalId } : {}),
    ...(p.trace ? { decision: p.trace } : {}),
  };
  const record = (result: JsonRpcMessage | null, httpStatus: number) => {
    const toolResult = (result?.result ?? null) as { isError?: boolean } | null;
    const failed = !result || Boolean(result.error) || Boolean(toolResult?.isError) || httpStatus >= 400;
    fireRecord({
      ...identityRecord(p.identity),
      action_type: p.toolName,
      tool_name: p.toolName,
      inputs: p.args,
      outcome: {
        http_status: httpStatus,
        ...(p.policy ? { policy: p.policy } : {}),
        ...(result?.error ? { rpc_error: result.error } : {}),
        result: truncateToolResult(result?.result ?? null),
      },
      status: failed ? "failed" : "completed",
      extraMeta: meta,
    });
  };

  const ct = upstream.headers.get("content-type") ?? "";
  if (ct.includes("text/event-stream") && upstream.body) {
    // Tee: the caller's branch streams unbuffered (progress notifications pass
    // through in real time); the drained branch is parsed for the record.
    const [toCaller, toRecord] = upstream.body.tee();
    const httpStatus = upstream.status;
    void readJsonRpcResponse(
      new Response(toRecord, { headers: { "content-type": ct } }),
      p.msgId,
    ).then((result) => record(result, httpStatus));
    return new Response(toCaller, {
      status: upstream.status,
      headers: passthroughResponseHeaders(upstream),
    });
  }

  // JSON single response: return verbatim bytes, record async.
  const text = await upstream.text();
  let result: JsonRpcMessage | null = null;
  try {
    result = parseJsonRpc(JSON.parse(text));
  } catch {
    result = null;
  }
  record(result, upstream.status);
  return new Response(text, {
    status: upstream.status,
    headers: passthroughResponseHeaders(upstream),
  });
}

/* ── Hold-open approval (progressToken present) ────────────────────────────*/

const HEARTBEAT_MS = 10_000;
const DECISION_POLL_MS = 2_500;
// maxDuration = 60 above: a hold past 50s would be killed mid-hold by the
// platform, so the effective hold is clamped regardless of the stored value
// (older rows may predate the 5..50 API validation).
const MAX_HOLD_SECONDS = 50;

const DECISION_PAGE = 200;
const DECISION_MAX_PAGES = 5;

/**
 * Poll for the human decision on a held event. The grant row is the primary
 * signal: it is armed at decision time keyed by the held event id, so its
 * existence means "approved" exactly, no matter how many other decisions
 * landed during the hold. The decision-event scan (bounded paging) only
 * remains to distinguish "denied" (denial arms nothing).
 */
async function pollDecision(
  accountSlug: string,
  pendingId: string,
): Promise<"approved" | "denied" | null> {
  const store = getStore();
  try {
    // Armed, consumed, or even expired: the grant only exists post-approval.
    if (await store.getApprovalGrant(pendingId)) return "approved";
  } catch {
    /* grants table unreachable — the event scan below still decides */
  }
  try {
    for (let page = 0; page < DECISION_MAX_PAGES; page++) {
      const { events } = await store.query({
        account_id: accountSlug,
        action_type: "approval_decision",
        limit: DECISION_PAGE,
        offset: page * DECISION_PAGE,
      });
      for (const e of events) {
        const m = e.metadata as { pending_event_id?: string; decision?: string };
        if (m?.pending_event_id === pendingId) {
          return m.decision === "approved" ? "approved" : "denied";
        }
      }
      if (events.length < DECISION_PAGE) break;
    }
  } catch {
    /* store unreachable — keep waiting */
  }
  return null;
}

function sseEvent(msg: JsonRpcMessage): string {
  return `event: message\ndata: ${JSON.stringify(msg)}\n\n`;
}

/**
 * Hold the tools/call open: heartbeat notifications/progress every 10s while
 * polling the decision, up to hold_window_seconds. Approved → forward and
 * emit the real result. Denied → the blocked shape with decision "denied".
 * Expired → pending_approval with the retry contract.
 */
function holdForApproval(p: {
  server: McpServerWithAuth;
  identity: Identity;
  rawText: string;
  request: Request;
  msgId: number | string | null;
  toolName: string;
  args: Record<string, unknown>;
  pendingId: string;
  ruleName: string | null;
  progressToken: string | number;
  trace?: DecisionTrace | null;
}): Response {
  const encoder = new TextEncoder();
  const holdMs = Math.min(Math.max(5, p.server.hold_window_seconds), MAX_HOLD_SECONDS) * 1000;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (msg: JsonRpcMessage) => controller.enqueue(encoder.encode(sseEvent(msg)));
      const deadline = Date.now() + holdMs;
      let lastBeat = Date.now();
      let beats = 0;

      while (Date.now() < deadline) {
        const decision = await pollDecision(p.identity.accountSlug, p.pendingId);

        if (decision === "approved") {
          // Consume the grant the approval armed (one-shot), then forward.
          await tryConsumeGrant(p.identity.accountSlug, p.identity.agentId, p.toolName, p.args);
          try {
            const upstream = await forwardUpstream(p.server, "POST", p.rawText, p.request.headers);
            const result = await readJsonRpcResponse(upstream, p.msgId);
            if (result) {
              const toolResult = (result.result ?? null) as { isError?: boolean } | null;
              fireRecord({
                ...identityRecord(p.identity),
                action_type: p.toolName,
                tool_name: p.toolName,
                inputs: p.args,
                outcome: {
                  http_status: upstream.status,
                  result: truncateToolResult(result.result ?? null),
                  ...(result.error ? { rpc_error: result.error } : {}),
                },
                status:
                  result.error || toolResult?.isError || !upstream.ok ? "failed" : "completed",
                extraMeta: {
                  mcp_server: p.identity.slug,
                  approval_id: p.pendingId,
                  ...(p.trace ? { decision: { ...p.trace, final: "allow", grant: true } } : {}),
                },
              });
              emit({ ...result, id: p.msgId });
            } else {
              emit(rpcError(p.msgId, -32002, "Upstream returned no parseable result after approval."));
            }
          } catch (err) {
            emit(rpcError(p.msgId, -32002, `Upstream MCP server unreachable after approval: ${String(err)}`));
          }
          controller.close();
          return;
        }

        if (decision === "denied") {
          emit(
            toolVerdictResult(p.msgId, {
              decision: "denied",
              rule: p.ruleName,
              event_id: p.pendingId,
              message: `Tool call "${p.toolName}" was denied by a human reviewer and did not reach the server.`,
            }),
          );
          controller.close();
          return;
        }

        if (Date.now() - lastBeat >= HEARTBEAT_MS) {
          lastBeat = Date.now();
          beats += 1;
          emit({
            jsonrpc: "2.0",
            method: "notifications/progress",
            params: {
              progressToken: p.progressToken,
              progress: beats,
              message: "Held for human approval in warg.",
            },
          });
        }
        await new Promise((r) => setTimeout(r, DECISION_POLL_MS));
      }

      // Hold window expired: hand the caller the retry contract.
      emit(
        toolVerdictResult(p.msgId, {
          decision: "pending_approval",
          rule: p.ruleName,
          approval_id: p.pendingId,
          message:
            "This call is held for human approval. Approved actions can be retried; this call will execute on retry within 10 minutes.",
        }),
      );
      controller.close();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "content-type": "text/event-stream",
      "cache-control": "no-cache, no-transform",
    },
  });
}

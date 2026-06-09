/**
 * ──────────────────────────────────────────────────────────────────────────
 *  MCP DOOR — shared plumbing for warg's MCP proxy (/api/mcp/[slug])
 * ──────────────────────────────────────────────────────────────────────────
 *
 * The gateway sees a tool call as text inside an LLM response; MCP is where
 * the call actually executes. This module holds everything the proxy route
 * and the MCP compensation executor share:
 *
 *   - JSON-RPC 2.0 message helpers (MCP streamable HTTP speaks JSON-RPC).
 *   - Upstream forwarding with decrypted auth + Mcp-Session-Id passthrough.
 *   - The verdict shapes for intercepted tools/call requests. Verdicts are
 *     TOOL-LEVEL results (result.isError true, one parseable text item),
 *     never protocol errors, so the calling model can read and adapt.
 *   - A minimal MCP client (initialize -> initialized -> tools/call) used by
 *     the "mcp" compensation executor to run inverse tools upstream.
 *   - argsTemplate resolution for inverse tools.
 *
 * Decrypted upstream auth lives only inside the request that needs it; it is
 * never logged, recorded, or returned.
 */

import { decryptSecret } from "./crypto";
import type { StoredMcpServer } from "./store";

/* ── JSON-RPC ──────────────────────────────────────────────────────────────*/

export interface JsonRpcMessage {
  jsonrpc: "2.0";
  id?: number | string | null;
  method?: string;
  params?: Record<string, unknown>;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

export function parseJsonRpc(raw: unknown): JsonRpcMessage | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const m = raw as JsonRpcMessage;
  return m.jsonrpc === "2.0" ? m : null;
}

/** A JSON-RPC protocol error response (auth/config failures only). */
export function rpcError(
  id: number | string | null,
  code: number,
  message: string,
): JsonRpcMessage {
  return { jsonrpc: "2.0", id, error: { code, message } };
}

/* ── Verdict shapes (tool-level, model-readable) ───────────────────────────*/

export interface WargVerdict {
  decision: "blocked" | "denied" | "pending_approval";
  rule?: string | null;
  event_id?: string | null;
  approval_id?: string | null;
  message: string;
}

/**
 * An intercepted tools/call verdict: a SUCCESSFUL JSON-RPC response whose
 * result is a tool error with one parseable text item. The model reads the
 * body and can adapt (retry after approval, choose another path, explain).
 */
export function toolVerdictResult(
  id: number | string | null,
  verdict: WargVerdict,
): JsonRpcMessage {
  return {
    jsonrpc: "2.0",
    id,
    result: {
      isError: true,
      content: [{ type: "text", text: JSON.stringify({ warg: verdict }) }],
    },
  };
}

/* ── Upstream forwarding ───────────────────────────────────────────────────*/

export type McpServerWithAuth = StoredMcpServer & { encrypted_auth: string | null };

/**
 * Decrypt and shape the upstream auth. The stored plaintext is either a JSON
 * object (a header map) or a bare token (sent as Authorization: Bearer).
 * Returns {} when no auth is configured. Never logs the decrypted value.
 */
export function upstreamAuthHeaders(encryptedAuth: string | null): Record<string, string> {
  if (!encryptedAuth) return {};
  const plain = decryptSecret(encryptedAuth);
  try {
    const parsed = JSON.parse(plain) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof v === "string") out[k.toLowerCase()] = v;
      }
      return out;
    }
  } catch {
    /* not JSON — treat as a bearer token */
  }
  return { authorization: `Bearer ${plain}` };
}

/** Headers we pass from the client through to the upstream MCP server. */
const PASSTHROUGH_REQUEST_HEADERS = ["accept", "mcp-session-id", "mcp-protocol-version", "last-event-id"];
/** Headers we pass from the upstream back to the client. */
const PASSTHROUGH_RESPONSE_HEADERS = ["content-type", "mcp-session-id", "mcp-protocol-version"];

export function buildUpstreamHeaders(
  server: McpServerWithAuth,
  incoming: Headers,
  contentType = "application/json",
): Record<string, string> {
  const headers: Record<string, string> = { "content-type": contentType };
  for (const h of PASSTHROUGH_REQUEST_HEADERS) {
    const v = incoming.get(h);
    if (v) headers[h] = v;
  }
  if (!headers.accept) headers.accept = "application/json, text/event-stream";
  return { ...headers, ...upstreamAuthHeaders(server.encrypted_auth) };
}

/** Copy the passthrough response headers from an upstream response. */
export function passthroughResponseHeaders(upstream: Response): Headers {
  const out = new Headers();
  for (const h of PASSTHROUGH_RESPONSE_HEADERS) {
    const v = upstream.headers.get(h);
    if (v) out.set(h, v);
  }
  return out;
}

/** Forward a raw body upstream (POST/GET/DELETE), byte-for-byte. */
export async function forwardUpstream(
  server: McpServerWithAuth,
  method: "POST" | "GET" | "DELETE",
  rawBody: string | null,
  incoming: Headers,
): Promise<Response> {
  return fetch(server.upstream_url, {
    method,
    headers: buildUpstreamHeaders(server, incoming),
    body: method === "POST" ? rawBody : undefined,
  });
}

/* ── Response parsing (JSON or SSE single-response) ────────────────────────*/

/**
 * Extract the JSON-RPC response for `id` from an upstream response that may
 * be application/json or a text/event-stream containing it. Used where warg
 * itself needs the result (recording, the executor, hold-window resume); the
 * proxy passthrough path never buffers the caller's copy.
 */
export async function readJsonRpcResponse(
  res: Response,
  id: number | string | null,
): Promise<JsonRpcMessage | null> {
  const ct = res.headers.get("content-type") ?? "";
  try {
    if (ct.includes("text/event-stream")) {
      const text = await res.text();
      for (const block of text.split(/\n\n/)) {
        const dataLines = block
          .split(/\n/)
          .filter((l) => l.startsWith("data:"))
          .map((l) => l.slice(5).trim());
        if (dataLines.length === 0) continue;
        try {
          const msg = parseJsonRpc(JSON.parse(dataLines.join("")));
          if (msg && msg.id === id && (msg.result !== undefined || msg.error !== undefined)) {
            return msg;
          }
        } catch {
          /* skip non-JSON SSE data */
        }
      }
      return null;
    }
    const msg = parseJsonRpc(await res.json());
    return msg && (msg.result !== undefined || msg.error !== undefined) ? msg : null;
  } catch {
    return null;
  }
}

/* ── Minimal MCP client (executor path) ────────────────────────────────────*/

export interface UpstreamToolResult {
  ok: boolean;
  isError: boolean;
  /** The tool result object (content etc.) when the call completed. */
  result?: Record<string, unknown>;
  error?: string;
}

/**
 * Run one tool call against an upstream MCP server: initialize ->
 * notifications/initialized -> tools/call, with Mcp-Session-Id threading.
 * Used by the "mcp" compensation executor; the policy check and the evidence
 * record for the compensation happen in compensateEvent's existing path, so
 * this client only performs the upstream side.
 */
export async function callUpstreamTool(
  server: McpServerWithAuth,
  tool: string,
  args: Record<string, unknown>,
  opts: { timeoutMs?: number } = {},
): Promise<UpstreamToolResult> {
  const timeoutMs = opts.timeoutMs ?? 15_000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const baseHeaders: Record<string, string> = {
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
    ...upstreamAuthHeaders(server.encrypted_auth),
  };
  const post = (body: unknown, extra: Record<string, string> = {}) =>
    fetch(server.upstream_url, {
      method: "POST",
      headers: { ...baseHeaders, ...extra },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

  try {
    // 1. initialize (some servers are stateless and accept tools/call directly,
    //    but the handshake is cheap and universally safe).
    const initRes = await post({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-03-26",
        capabilities: {},
        clientInfo: { name: "warg-compensator", version: "1.0.0" },
      },
    });
    const sessionId = initRes.headers.get("mcp-session-id");
    const session: Record<string, string> = sessionId ? { "mcp-session-id": sessionId } : {};
    const init = await readJsonRpcResponse(initRes, 1);
    if (!initRes.ok || init?.error) {
      return {
        ok: false,
        isError: true,
        error: `MCP initialize failed (${initRes.status}${init?.error ? `: ${init.error.message}` : ""}).`,
      };
    }

    // 2. notifications/initialized (fire-and-forget; 202 expected).
    await post({ jsonrpc: "2.0", method: "notifications/initialized" }, session).catch(() => {});

    // 3. tools/call.
    const callRes = await post(
      { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: tool, arguments: args } },
      session,
    );
    const msg = await readJsonRpcResponse(callRes, 2);
    if (!callRes.ok || !msg) {
      return { ok: false, isError: true, error: `MCP tools/call failed (${callRes.status}).` };
    }
    if (msg.error) {
      return { ok: false, isError: true, error: `MCP error ${msg.error.code}: ${msg.error.message}` };
    }
    const result = (msg.result ?? {}) as Record<string, unknown>;
    return { ok: true, isError: Boolean(result.isError), result };
  } catch (err) {
    return {
      ok: false,
      isError: true,
      error:
        err instanceof Error && err.name === "AbortError"
          ? `MCP request timed out after ${timeoutMs}ms.`
          : `MCP request failed: ${err instanceof Error ? err.message : String(err)}`,
    };
  } finally {
    clearTimeout(timer);
  }
}

/* ── argsTemplate resolution ───────────────────────────────────────────────*/

/**
 * Resolve an inverse tool's argsTemplate against the original event.
 * String values "$.inputs.<key>" and "$.outcome.<key>" are replaced by the
 * referenced value; everything else passes through as a literal.
 */
export function buildArgsFromTemplate(
  template: Record<string, unknown> | undefined,
  original: { inputs?: unknown; outcome?: unknown },
): Record<string, unknown> {
  if (!template) return {};
  const sources: Record<string, Record<string, unknown>> = {
    inputs: asObject(original.inputs),
    outcome: asObject(original.outcome),
  };
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(template)) {
    if (typeof value === "string") {
      const m = /^\$\.(inputs|outcome)\.(.+)$/.exec(value);
      if (m) {
        out[key] = sources[m[1]!]?.[m[2]!];
        continue;
      }
    }
    out[key] = value;
  }
  return out;
}

function asObject(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

/* ── Outcome truncation (same limits as the gateway's recorded payloads) ───*/

export const MAX_MCP_OUTCOME_CHARS = 4000;

/** Bound a recorded tool result so evidence stays small (mirror of MAX_TOOL_ARGS_CHARS). */
export function truncateToolResult(result: unknown): unknown {
  const raw = JSON.stringify(result ?? null);
  if (raw.length <= MAX_MCP_OUTCOME_CHARS) return result;
  return { truncated: true, preview: raw.slice(0, MAX_MCP_OUTCOME_CHARS) };
}

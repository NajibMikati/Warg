/**
 * COMPOSIO TOOL EXECUTION — the "act" arm for OAuth connectors warg connects but
 * does not hold a long-lived token for (Google: Gmail, Sheets, ...).
 *
 * composio.ts handles HOW a connector authenticates (the OAuth dance + refresh).
 * This module is the other half: it EXECUTES one Composio tool against the
 * customer's connected account, server-to-server, scoped to that account's
 * Composio user id (`warg:<accountId>`). Composio holds the live, auto-refreshed
 * token, so warg never copies a short-lived Google access token into its own
 * store - the connection stays a marker and Composio runs the call.
 *
 * Used only by connector perform() implementations at compensation time. It is
 * idempotent in spirit (callers pass the compensation idempotency key as the
 * external reference) but Composio tool calls are not themselves deduplicated,
 * so connectors must build inverses that are safe to repeat (clear/restore).
 */

import { composioBase, isComposioConfigured } from "./composio";

export interface ComposioExecuteResult {
  /** True only when Composio reported the tool ran successfully. */
  ok: boolean;
  /** Composio's `data` payload (ids, ranges, message ids) for evidence. */
  data?: Record<string, unknown>;
  /** A non-secret reason the call did not succeed. */
  error?: string;
}

function pruneUndefined(o: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null) out[k] = v;
  return out;
}

/**
 * Execute one Composio tool (e.g. "GMAIL_SEND_EMAIL", "GOOGLESHEETS_CLEAR_VALUES")
 * for a warg account's connected app. Returns ok:false (never throws) on any
 * transport, HTTP, or tool-level failure so the connector can map it to a
 * recorded/failed compensation rather than crash the dispatcher.
 */
export async function executeComposioTool(opts: {
  /** The Composio user id for this account, i.e. userIdFor(accountId). */
  userId: string;
  /** The Composio tool slug to run. */
  toolSlug: string;
  /** Tool arguments, per the toolkit's schema. */
  args: Record<string, unknown>;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): Promise<ComposioExecuteResult> {
  if (!isComposioConfigured()) {
    return { ok: false, error: "Composio is not configured on this deployment." };
  }
  const fetchImpl = opts.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 15_000);
  try {
    const res = await fetchImpl(
      `${composioBase()}/api/v3/tools/execute/${encodeURIComponent(opts.toolSlug)}`,
      {
        method: "POST",
        headers: {
          "x-api-key": process.env.COMPOSIO_API_KEY?.trim() ?? "",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          user_id: opts.userId,
          arguments: pruneUndefined(opts.args),
        }),
        signal: controller.signal,
      },
    );
    let body: Record<string, unknown> = {};
    try {
      body = (await res.json()) as Record<string, unknown>;
    } catch {
      /* non-JSON body - keep {} */
    }
    if (!res.ok) {
      return { ok: false, error: `Composio returned ${res.status}.`, data: dataOf(body) };
    }
    // Composio reports tool-level success on `successful` (older payloads used
    // `successfull`); a transport 200 with successful:false is still a failure.
    const successful = body.successful ?? (body as { successfull?: unknown }).successfull;
    if (successful === false) {
      const err = typeof body.error === "string" ? body.error : "Tool reported a failure.";
      return { ok: false, error: err, data: dataOf(body) };
    }
    return { ok: true, data: dataOf(body) };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error && err.name === "AbortError"
          ? "Composio request timed out."
          : `Composio request failed: ${err instanceof Error ? err.message : String(err)}`,
    };
  } finally {
    clearTimeout(timer);
  }
}

function dataOf(body: Record<string, unknown>): Record<string, unknown> | undefined {
  const data = body.data;
  return data && typeof data === "object" ? (data as Record<string, unknown>) : undefined;
}

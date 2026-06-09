/**
 * ──────────────────────────────────────────────────────────────────────────
 *  APPROVAL WAIT — waitForDecision(eventId) for the SDK door
 * ──────────────────────────────────────────────────────────────────────────
 *
 * When a wrapped tool is held by a require_approval rule, the SDK records a
 * pending event and throws. The host agent can then wait for the human
 * decision and retry: approval ARMS a one-shot retry grant server-side (it
 * never re-executes the action by itself), and the retried call consumes it
 * via the events ingest path (metadata.approval_id).
 *
 * This module long-polls GET /api/approvals/status?event_id= until the
 * decision lands or the caller's timeout elapses. Fail-safe: network errors
 * keep polling until the timeout, then resolve "timeout".
 */

export type ApprovalDecision = "approved" | "denied" | "timeout";

export interface WaitForDecisionOptions {
  /** Total time to wait before resolving "timeout". Default 120s. */
  timeoutMs?: number;
  /** Injectable fetch (tests). */
  fetchImpl?: typeof fetch;
}

/** Per-request long-poll window (kept under serverless response limits). */
const SERVER_WAIT_MS = 20_000;
/** Pause between polls when the server answered immediately. */
const RETRY_PAUSE_MS = 2_000;

export async function waitForDecision(
  apiBase: string,
  eventId: string,
  opts: WaitForDecisionOptions & { apiKey?: string } = {},
): Promise<ApprovalDecision> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const timeoutMs = opts.timeoutMs ?? 120_000;
  const deadline = Date.now() + timeoutMs;
  const base = apiBase.replace(/\/$/, "");

  while (Date.now() < deadline) {
    const remaining = deadline - Date.now();
    const waitMs = Math.max(0, Math.min(SERVER_WAIT_MS, remaining));
    const url =
      `${base}/approvals/status?event_id=${encodeURIComponent(eventId)}` +
      `&wait_ms=${waitMs}`;
    try {
      const res = await fetchImpl(url, {
        headers: opts.apiKey ? { authorization: `Bearer ${opts.apiKey}` } : {},
      });
      if (res.ok) {
        const body = (await res.json()) as { status?: string };
        if (body.status === "approved") return "approved";
        if (body.status === "denied") return "denied";
        // "pending" → keep polling.
      } else if (res.status === 404) {
        // The held event may not be queryable yet (fire-and-forget recording);
        // keep polling until the deadline.
      }
    } catch {
      // Network hiccup — pause briefly, then keep polling.
    }
    if (Date.now() >= deadline) break;
    await new Promise((r) => setTimeout(r, RETRY_PAUSE_MS));
  }
  return "timeout";
}

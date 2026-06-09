/**
 * APPROVAL STATUS — GET /api/approvals/status?event_id=...&wait_ms=...
 *
 * Long-poll endpoint for the SDK's waitForDecision(eventId): resolves the
 * human decision on one held (pending) event. With wait_ms (capped at 25s to
 * stay inside serverless limits) the request blocks until a decision lands
 * or the wait elapses; the SDK re-polls until its own timeout.
 *
 * Response: { status: "pending" | "approved" | "denied", grant? } where
 * grant reflects the armed retry grant after an approval (see
 * lib/approval-grants.ts: approval arms a retry, it never re-executes).
 */

import { NextResponse } from "next/server";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const MAX_WAIT_MS = 25_000;
const POLL_MS = 2_000;

async function decisionFor(
  accountId: string | null,
  eventId: string,
): Promise<"approved" | "denied" | null> {
  const store = getStore();
  const { events } = await store.query({
    ...(accountId ? { account_id: accountId } : { account_id: "default" }),
    action_type: "approval_decision",
    limit: 200,
    offset: 0,
  });
  for (const e of events) {
    const m = e.metadata as { pending_event_id?: string; decision?: string };
    if (m?.pending_event_id === eventId) {
      return m.decision === "approved" ? "approved" : "denied";
    }
  }
  return null;
}

export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const eventId = url.searchParams.get("event_id");
  if (!eventId) {
    return NextResponse.json(
      { error: "missing_param", message: "event_id is required." },
      { status: 400 },
    );
  }
  const waitMs = Math.min(Math.max(Number(url.searchParams.get("wait_ms")) || 0, 0), MAX_WAIT_MS);

  try {
    const held = await getStore().getById(eventId);
    if (!held) {
      return NextResponse.json({ error: "not_found", message: "No such event." }, { status: 404 });
    }
    const accountId = (held.metadata as { account_id?: string })?.account_id ?? "default";

    const deadline = Date.now() + waitMs;
    for (;;) {
      const decision = await decisionFor(accountId, eventId);
      if (decision) {
        const grant =
          decision === "approved" ? await getStore().getApprovalGrant(eventId) : null;
        return NextResponse.json({
          status: decision,
          grant: grant ? { status: grant.status, expires_at: grant.expires_at } : null,
        });
      }
      if (Date.now() >= deadline) return NextResponse.json({ status: "pending" });
      await new Promise((r) => setTimeout(r, POLL_MS));
    }
  } catch (err) {
    return NextResponse.json({ error: "store_error", message: String(err) }, { status: 500 });
  }
}

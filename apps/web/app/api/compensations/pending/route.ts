/**
 * SDK COMPENSATION POLL — GET /api/compensations/pending
 *
 * The SDK's lazy poller calls this every 5s with its agent id and the action
 * types it has handlers for. Auth is the workspace API key (same as ingest).
 *
 * Side effects, in order:
 *   1. The poll registers the runtime (agent id + action types) so the
 *      executor registry and the Connectors page know a runtime is live.
 *   2. Overdue jobs are lazily expired (10 minute TTL → compensation_failed).
 *   3. Pending jobs for this agent are ATOMICALLY claimed (single
 *      UPDATE ... RETURNING / FOR UPDATE SKIP LOCKED) — two concurrent
 *      pollers can never claim the same job.
 */

import { NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import { resolveIngestAccount } from "@/lib/auth";
import { recordRuntimePoll } from "@/lib/executors/runtime-registry";
import { sweepExpiredSdkJobs } from "@/lib/reversibility";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await resolveIngestAccount(request);
  if (!auth.ok || !auth.accountId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const url = new URL(request.url);
  const agentId = url.searchParams.get("agent_id");
  if (!agentId) {
    return NextResponse.json(
      { error: "missing_param", message: "agent_id is required." },
      { status: 400 },
    );
  }
  const actionTypes = (url.searchParams.get("action_types") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  await recordRuntimePoll(auth.accountId, agentId, actionTypes);
  await sweepExpiredSdkJobs(auth.accountId);

  try {
    const jobs = await getStore().claimCompensationJobs(auth.accountId, agentId, 5);
    return NextResponse.json({
      jobs: jobs.map((j) => ({
        id: j.id,
        account_id: j.account_id,
        agent_id: j.agent_id,
        session_id: j.session_id,
        original_event_id: j.original_event_id,
        idempotency_key: j.idempotency_key,
        descriptor: j.descriptor,
      })),
    });
  } catch (err) {
    return NextResponse.json(
      { error: "claim_failed", message: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}

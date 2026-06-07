/*
 * /api/costs — cost + token roll-ups for an account.
 *
 * GET ?account_id=...[&agent_id=...]
 *   Scans a bounded window of the account's most-recent events (cheap for
 *   high-volume accounts, same approach as /api/agents' integrity scan) and
 *   attributes each llm_completion's tokens + derived cost to its agent, its
 *   model, and its run (session). Returns totals plus per-agent, per-model and
 *   per-run breakdowns. Read-only: nothing here touches the agent request path.
 */

import { NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import { eventCost } from "@/lib/cost";
import type { AgentEvent } from "@/app/console/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const COST_SCAN = 5000;
const TOP_RUNS = 20;

interface Bucket {
  calls: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  costUsd: number;
}

function emptyBucket(): Bucket {
  return { calls: 0, inputTokens: 0, outputTokens: 0, totalTokens: 0, costUsd: 0 };
}

function add(b: Bucket, e: { inputTokens: number; outputTokens: number; totalTokens: number; costUsd: number }) {
  b.calls += 1;
  b.inputTokens += e.inputTokens;
  b.outputTokens += e.outputTokens;
  b.totalTokens += e.totalTokens;
  b.costUsd += e.costUsd;
}

export async function GET(request: Request): Promise<NextResponse> {
  const params = new URL(request.url).searchParams;
  const accountId = params.get("account_id") ?? "default";
  const agentFilter = params.get("agent_id")?.trim() || null;

  try {
    const { events } = await getStore().query({
      account_id: accountId,
      agent_id: agentFilter ?? undefined,
      limit: COST_SCAN,
      offset: 0,
    });

    const totals = emptyBucket();
    const byAgent = new Map<string, Bucket>();
    const byModel = new Map<string, Bucket>();
    const byRun = new Map<string, Bucket & { agent_id: string; started: string }>();

    for (const e of events as AgentEvent[]) {
      const c = eventCost(e);
      if (!c) continue;

      add(totals, c);

      const a = byAgent.get(e.agent_id) ?? emptyBucket();
      add(a, c);
      byAgent.set(e.agent_id, a);

      const modelKey = c.model ?? "unknown";
      const m = byModel.get(modelKey) ?? emptyBucket();
      add(m, c);
      byModel.set(modelKey, m);

      const sid = e.session_id || "unknown";
      const r = byRun.get(sid) ?? { ...emptyBucket(), agent_id: e.agent_id, started: e.timestamp };
      add(r, c);
      // Keep the earliest timestamp as the run's start.
      if (e.timestamp < r.started) r.started = e.timestamp;
      byRun.set(sid, r);
    }

    const byCost = (a: Bucket, b: Bucket) => b.costUsd - a.costUsd;

    return NextResponse.json({
      account: accountId,
      agent_id: agentFilter,
      scanned: events.length,
      window: COST_SCAN,
      totals,
      agents: Array.from(byAgent.entries())
        .map(([agent_id, b]) => ({ agent_id, ...b }))
        .sort(byCost),
      models: Array.from(byModel.entries())
        .map(([model, b]) => ({ model, ...b }))
        .sort(byCost),
      runs: Array.from(byRun.entries())
        .map(([session_id, b]) => ({ session_id, ...b }))
        .sort(byCost)
        .slice(0, TOP_RUNS),
    });
  } catch (err) {
    return NextResponse.json({ error: "store_error", message: String(err) }, { status: 500 });
  }
}

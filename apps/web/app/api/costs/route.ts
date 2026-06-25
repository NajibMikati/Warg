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

/* Time ranges. Range and bucket granularity are COUPLED and derived together so
 * every range yields a stable, readable number of points:
 *   24h -> hourly  (24 points)
 *   7d  -> 6-hour  (28 points)
 *   30d -> daily   (30 points)
 * Range-generic by construction: longer ranges drop in by adding a row here. We
 * ship only these three now (there isn't enough data to populate longer ones, and
 * a control that renders a flat line is worse than no control). */
const RANGES = {
  "24h": { ms: 24 * 60 * 60_000, bucketMs: 60 * 60_000 },
  "7d": { ms: 7 * 24 * 60 * 60_000, bucketMs: 6 * 60 * 60_000 },
  "30d": { ms: 30 * 24 * 60 * 60_000, bucketMs: 24 * 60 * 60_000 },
} as const;
type RangeKey = keyof typeof RANGES;

function parseRange(v: string | null): RangeKey {
  return v === "7d" || v === "30d" ? v : "24h";
}

export async function GET(request: Request): Promise<NextResponse> {
  const params = new URL(request.url).searchParams;
  const accountId = params.get("account_id") ?? "default";
  const agentFilter = params.get("agent_id")?.trim() || null;
  const range = parseRange(params.get("range"));
  const { ms: rangeMs, bucketMs } = RANGES[range];

  // Window the query to [from, to]. Bucket starts are aligned to bucketMs so axis
  // ticks land on clean boundaries (top of hour / 6h / day); we query from the
  // aligned start so totals and series cover exactly the same windowed events.
  const count = Math.round(rangeMs / bucketMs);
  const nowMs = Date.now();
  const endMs = Math.ceil(nowMs / bucketMs) * bucketMs;
  const startMs = endMs - count * bucketMs;
  const fromISO = new Date(startMs).toISOString();
  const toISO = new Date(nowMs).toISOString();

  try {
    const { events } = await getStore().query({
      account_id: accountId,
      agent_id: agentFilter ?? undefined,
      from: fromISO,
      to: toISO,
      limit: COST_SCAN,
      offset: 0,
    });

    // Defensive window clamp: keep aggregates correct even if a store backend
    // doesn't apply from/to (the dev LocalFileStore). Presentation-only.
    const windowed = (events as AgentEvent[]).filter((e) => {
      const ts = Date.parse(e.timestamp);
      return Number.isFinite(ts) && ts >= startMs && ts <= nowMs;
    });

    const totals = emptyBucket();
    const byAgent = new Map<string, Bucket>();
    const byModel = new Map<string, Bucket>();
    const byRun = new Map<string, Bucket & { agent_id: string; started: string }>();

    // Zero-filled series across the full window so the axis is stable even where
    // there's no spend (no gaps, no NaN).
    const series = Array.from({ length: count }, (_, i) => ({
      t: new Date(startMs + i * bucketMs).toISOString(),
      costUsd: 0,
      calls: 0,
    }));

    for (const e of windowed) {
      const c = eventCost(e);
      if (!c) continue;

      add(totals, c);

      const ts = Date.parse(e.timestamp);
      const idx = Math.floor((ts - startMs) / bucketMs);
      if (idx >= 0 && idx < count) {
        series[idx].costUsd += c.costUsd;
        series[idx].calls += 1;
      }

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
      scanned: windowed.length,
      window: COST_SCAN,
      range,
      from: fromISO,
      to: toISO,
      bucketMs,
      totals,
      series,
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

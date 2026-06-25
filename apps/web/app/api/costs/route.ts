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

/* Adaptive cost-over-time series. We don't store a time column, so we bucket the
 * priced events at read time. Bucket width is chosen from the observed span so
 * the chart shows ~12-40 points whether the data covers minutes or weeks; empty
 * buckets are filled with 0 to keep the trend continuous. When there isn't enough
 * spread to draw a trend (<2 buckets) the UI shows an honest placeholder. */
const SERIES_UNITS: { ms: number; label: string }[] = [
  { ms: 60_000, label: "per minute" },
  { ms: 5 * 60_000, label: "per 5 minutes" },
  { ms: 15 * 60_000, label: "per 15 minutes" },
  { ms: 60 * 60_000, label: "hourly" },
  { ms: 6 * 60 * 60_000, label: "per 6 hours" },
  { ms: 24 * 60 * 60_000, label: "daily" },
  { ms: 7 * 24 * 60 * 60_000, label: "weekly" },
];

interface SeriesPoint {
  t: string;
  costUsd: number;
  calls: number;
  totalTokens: number;
}

function buildSeries(points: { t: number; cost: number; tokens: number }[]) {
  if (points.length === 0) {
    return { series: [] as SeriesPoint[], from: null, to: null, granularity: null, spanMs: 0 };
  }
  let from = Infinity;
  let to = -Infinity;
  for (const p of points) {
    if (p.t < from) from = p.t;
    if (p.t > to) to = p.t;
  }
  const span = to - from;
  let unit = SERIES_UNITS[SERIES_UNITS.length - 1];
  for (const u of SERIES_UNITS) {
    if (span / u.ms <= 40) {
      unit = u;
      break;
    }
  }
  const step = unit.ms;
  const start = Math.floor(from / step) * step;
  const end = Math.floor(to / step) * step;
  const map = new Map<number, { costUsd: number; calls: number; totalTokens: number }>();
  for (let t = start; t <= end; t += step) map.set(t, { costUsd: 0, calls: 0, totalTokens: 0 });
  for (const p of points) {
    const k = Math.floor(p.t / step) * step;
    const b = map.get(k);
    if (!b) continue;
    b.costUsd += p.cost;
    b.calls += 1;
    b.totalTokens += p.tokens;
  }
  const series = Array.from(map.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([t, b]) => ({ t: new Date(t).toISOString(), ...b }))
    .slice(-60);
  return {
    series,
    from: new Date(from).toISOString(),
    to: new Date(to).toISOString(),
    granularity: unit.label,
    spanMs: span,
  };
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
    const points: { t: number; cost: number; tokens: number }[] = [];

    for (const e of events as AgentEvent[]) {
      const c = eventCost(e);
      if (!c) continue;

      add(totals, c);

      const ts = Date.parse(e.timestamp);
      if (Number.isFinite(ts)) points.push({ t: ts, cost: c.costUsd, tokens: c.totalTokens });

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
    const timeline = buildSeries(points);

    return NextResponse.json({
      account: accountId,
      agent_id: agentFilter,
      scanned: events.length,
      window: COST_SCAN,
      totals,
      series: timeline.series,
      from: timeline.from,
      to: timeline.to,
      granularity: timeline.granularity,
      spanMs: timeline.spanMs,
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

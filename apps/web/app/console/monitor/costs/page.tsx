"use client";

/*
 * COSTS. The console's flagship data page. Cost is the story, so the page leads
 * with the total and a spend-over-time chart, then breaks spend down:
 *
 *   1. Metric strip: Total cost is the hero (leftmost, nothing competes),
 *      Tokens / LLM calls / Avg per call read subordinate.
 *   2. Spend over time: a restrained area chart that breathes directly on the
 *      page (no card frame); only the tables get hairline containment.
 *   3. By agent / By model: right-sized, a single row collapses to a summary
 *      line (collapseSingle), never a one-row table.
 *   4. Top N runs by cost: the scannable list; cost is the emphasized column.
 *
 * Still and flat: depth from surface tokens and hairlines, never shadows; one
 * accent (the chart line = spend); functional motion only; the chart never
 * animates. All figures are DERIVED from recorded llm_completion usage, zero
 * overhead on the agent path. Read-only against /api/costs (poll); contract untouched.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import NumberFlow from "@number-flow/react";
import { ArrowsClockwise } from "@phosphor-icons/react";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { fmtUsd, fmtUsdAxis, fmtTokens } from "@/lib/cost";
import { fmtTime } from "@/lib/event-format";
import { Skeleton } from "@/components/ui/skeleton";
import { TrendChart, type ChartPoint } from "@/components/console/chart";
import { CostTable, SectionHeader, Stat, fmtInt, type CostRow } from "./cost-table";
import { Segmented } from "@/components/console/segmented";

const POLL_MS = 10000;

// 24h / 7d / 30d only. Each maps to a server-side window + coupled bucket
// granularity (see /api/costs). No 1y / all-time: not enough data to populate
// them, and a control that renders a flat line is worse than no control.
const RANGES = [
  { key: "24h", label: "24h" },
  { key: "7d", label: "7d" },
  { key: "30d", label: "30d" },
] as const;
type RangeKey = (typeof RANGES)[number]["key"];

interface Bucket {
  calls: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  costUsd: number;
}
interface SeriesPoint {
  t: string;
  costUsd: number;
  calls: number;
}
interface CostData {
  totals: Bucket;
  agents: (Bucket & { agent_id: string })[];
  models: (Bucket & { model: string })[];
  runs: (Bucket & { session_id: string; agent_id: string; started: string })[];
  series: SeriesPoint[];
  range: RangeKey;
  from: string | null;
  to: string | null;
  bucketMs: number;
  scanned: number;
}

/** Intl options mirroring fmtUsd's precision ladder ($1.23 / $0.0123 / $0.000123)
 *  so NumberFlow rolls the SAME digits the static formatter would print.
 *  (NumberFlow's Format narrows `notation`, so this returns its literal shape.) */
function usdFlowFormat(n: number) {
  const digits = n === 0 ? 0 : n >= 1 ? 2 : n >= 0.01 ? 4 : 6;
  return {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  } as const;
}

/** Human window summary. Inter prose, never a mono timestamp range. */
function windowSummary(range: RangeKey, to: string | null): string {
  if (range === "7d") return "Last 7 days";
  if (range === "30d") return "Last 30 days";
  const d = to ? new Date(to) : new Date();
  return `Last 24 hours · ${d.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
}

export default function CostsPage() {
  const [data, setData] = useState<CostData | null>(null);
  // Open on the widest range so the page leads with the story (a recent burst),
  // not an empty 24h. A time-ranged view defaults to the range most likely to
  // hold data, never the narrowest. 24h / 7d remain selectable.
  const [range, setRange] = useState<RangeKey>("30d");

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/costs?account_id=${encodeURIComponent(ACCOUNT)}&range=${range}`, {
        cache: "no-store",
      });
      setData((await res.json()) as CostData);
    } catch {
      /* keep last good */
    }
  }, [range]);

  // Refetch (and reset the poll) whenever the range changes; the server re-windows
  // and re-buckets, so the chart visibly changes per range. Real filtering, no fakes.
  useEffect(() => {
    void load();
    const id = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(id);
  }, [load]);

  const loading = data === null;
  const t = data?.totals;
  const avg = t && t.calls > 0 ? t.costUsd / t.calls : 0;
  const emptyRange = !loading && t != null && t.calls === 0;

  // Plot the server's zero-filled series directly (no client-side rebucketing).
  const chartData: ChartPoint[] = useMemo(
    () =>
      (data?.series ?? []).map((s) => ({
        t: s.t,
        value: s.costUsd,
        meta: [{ label: "calls", value: fmtInt(s.calls) }],
      })),
    [data?.series],
  );

  const windowText = windowSummary(range, data?.to ?? null);

  // Granularity-aware axis: derive the label format from the server bucket width.
  const bucketMs = data?.bucketMs ?? 60 * 60_000;
  const fmtAxisX = useCallback(
    (iso: string) => {
      const x = new Date(iso);
      if (bucketMs <= 60 * 60_000) {
        const p = (n: number) => String(n).padStart(2, "0");
        return `${p(x.getHours())}:${p(x.getMinutes())}`;
      }
      if (bucketMs < 24 * 60 * 60_000) return x.toLocaleDateString("en-US", { weekday: "short" });
      return x.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    },
    [bucketMs],
  );

  const agentRows: CostRow[] = (data?.agents ?? []).map((a) => ({
    key: a.agent_id,
    href: `/console/monitor/agents/${encodeURIComponent(a.agent_id)}`,
    label: <span className="truncate text-[13px] text-foreground">{a.agent_id}</span>,
    bucket: a,
  }));
  const modelRows: CostRow[] = (data?.models ?? []).map((m) => ({
    key: m.model,
    // A model id is a literal code token (versioned key), so mono is correct here.
    label: <span className="truncate font-mono text-[12.5px] text-foreground">{m.model}</span>,
    bucket: m,
  }));
  const runRows: CostRow[] = (data?.runs ?? []).map((r) => ({
    key: r.session_id,
    href: `/console/monitor/agents/${encodeURIComponent(r.agent_id)}`,
    label: (
      <div className="flex min-w-0 flex-col">
        <span className="truncate text-[13px] text-foreground">{r.agent_id}</span>
        <span className="truncate text-[11.5px] tabular-nums text-faint">
          {r.session_id.slice(0, 8)} · {fmtTime(r.started)}
        </span>
      </div>
    ),
    bucket: r,
  }));
  const runsTitle = "Top runs by cost";

  return (
    <div className="flex h-full flex-col">
      {/* Toolbar: range control + refresh as one right-side cluster. */}
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-8">
        <span className="text-[13px] font-medium">Costs</span>
        <div className="ml-auto flex items-center gap-2">
          <Segmented<RangeKey>
            value={range}
            onChange={setRange}
            ariaLabel="Time range"
            options={RANGES.map((r) => ({ value: r.key, label: r.label }))}
          />
          <button
            onClick={() => void load()}
            aria-label="Refresh"
            className="grid h-7 w-7 place-items-center rounded-md text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.04] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
          >
            <ArrowsClockwise size={14} />
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        <div className="flex w-full flex-col gap-5 px-8 py-7">
          {/* 1. Metric strip (Total cost = hero, leftmost). Borderless: the
              numbers sit on the page, hierarchy from size + color, not a box. */}
          <div className="grid grid-cols-2 gap-x-8 gap-y-5 sm:grid-cols-4">
            {/* NumberFlow: the page polls every 10s — totals ROLL when new spend
                lands while you watch (motion as state indication, PRIMITIVES §3). */}
            <Stat
              label="Total cost"
              loading={loading}
              value={t ? <NumberFlow value={t.costUsd} format={usdFlowFormat(t.costUsd)} /> : ""}
              sub={t ? `${fmtInt(t.calls)} priced LLM calls` : undefined}
            />
            <Stat
              label="Tokens"
              loading={loading}
              value={
                t ? (
                  <NumberFlow
                    value={t.totalTokens}
                    format={{ notation: "compact", maximumFractionDigits: 1 }}
                  />
                ) : (
                  ""
                )
              }
              sub={t ? `${fmtTokens(t.inputTokens)} in · ${fmtTokens(t.outputTokens)} out` : undefined}
            />
            <Stat
              label="LLM calls"
              loading={loading}
              value={t ? <NumberFlow value={t.calls} locales="en-US" /> : ""}
            />
            <Stat
              label="Avg / call"
              loading={loading}
              value={t ? <NumberFlow value={avg} format={usdFlowFormat(avg)} /> : ""}
              sub="mean priced call"
            />
          </div>

          {/* 2. Spend over time (borderless: breathes on the page) */}
          <section>
            <SectionHeader>Spend over time</SectionHeader>
            <p className="mt-0.5 text-[12px] text-faint">{windowText}</p>
            <div className="pt-3">
              {loading ? (
                <Skeleton className="h-[176px] w-full" />
              ) : (
                <TrendChart
                  data={chartData}
                  variant="area"
                  formatX={fmtAxisX}
                  formatValue={fmtUsd}
                  formatTick={fmtUsdAxis}
                  ariaLabel="Cost over time"
                />
              )}
              {emptyRange && (
                <p className="mt-2 text-[12.5px] text-muted">No attributable spend in this range.</p>
              )}
            </div>
          </section>

          {/* 3. Breakdowns: single rows collapse to summaries */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <CostTable
              title="By agent"
              head="agent_id"
              loading={loading}
              collapseSingle
              share
              empty="No attributable cost in this range."
              rows={agentRows}
            />
            <CostTable
              title="By model"
              head="model"
              loading={loading}
              collapseSingle
              share
              empty="No model usage in this range."
              rows={modelRows}
            />
          </div>

          {/* 4. Top runs by cost (the scannable list) */}
          <CostTable title={runsTitle} head="run" loading={loading} empty="No runs with cost in this range." rows={runRows} />

          <p className="text-[11.5px] leading-relaxed text-faint">
            Derived at read time from recorded <span className="font-mono">llm_completion</span> token usage at
            provider list prices. Scanned {fmtInt(data?.scanned ?? 0)} events in the selected range.
          </p>
        </div>
      </div>
    </div>
  );
}

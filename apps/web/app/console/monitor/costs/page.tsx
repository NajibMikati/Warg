"use client";

/*
 * COSTS — the console's flagship data page. Cost is the story, so the page leads
 * with the total and a spend-over-time chart, then breaks spend down:
 *
 *   1. Metric strip   — Total cost is the hero (leftmost, nothing competes),
 *      Tokens / LLM calls / Avg per call read subordinate.
 *   2. Spend over time — a restrained area chart that breathes directly on the
 *      page (no card frame); only the tables get hairline containment.
 *   3. By agent / By model — right-sized: a single row collapses to a summary
 *      line (collapseSingle), never a one-row table.
 *   4. Top N runs by cost — the scannable list; cost is the emphasized column.
 *
 * Still + flat: depth from surface tokens + hairlines, never shadows; one accent
 * (the chart line = spend); functional motion only; the chart never animates. All
 * figures are DERIVED from recorded llm_completion usage — zero overhead on the
 * agent path. Read-only against /api/costs (poll); contract untouched.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowsClockwise } from "@phosphor-icons/react";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { fmtUsd, fmtTokens } from "@/lib/cost";
import { fmtTime } from "@/lib/event-format";
import { Skeleton } from "@/components/ui/skeleton";
import { TrendChart, type ChartPoint } from "@/components/console/chart";
import { CostTable, SectionHeader, Stat, fmtInt, type CostRow } from "./cost-table";
import { cn } from "@/lib/utils";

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

/** Human window summary — Inter prose, never a mono timestamp range. */
function windowSummary(range: RangeKey, to: string | null): string {
  if (range === "7d") return "Last 7 days";
  if (range === "30d") return "Last 30 days";
  const d = to ? new Date(to) : new Date();
  return `Last 24 hours · ${d.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
}

// One hairline-bordered track wrapping the three segments; gap-px reveals the
// border between them. Press feedback is transform-only (occasional action,
// minimal motion), gated by motion-safe for reduced-motion users.
function RangeControl({ value, onChange }: { value: RangeKey; onChange: (k: RangeKey) => void }) {
  return (
    <div className="inline-flex h-[26px] items-center gap-px overflow-hidden rounded-md border border-border bg-border">
      {RANGES.map((r) => {
        const active = r.key === value;
        return (
          <button
            key={r.key}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(r.key)}
            className={cn(
              "inline-flex h-full items-center px-2.5 text-[12px] leading-none tabular-nums outline-none transition-transform duration-[120ms] ease-out motion-safe:active:scale-[0.98]",
              active ? "bg-card text-foreground" : "bg-surface text-muted hover:text-foreground",
            )}
          >
            {r.label}
          </button>
        );
      })}
    </div>
  );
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

  // Refetch (and reset the poll) whenever the range changes — the server re-windows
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
    // A model id is a literal code token (versioned key) — mono is correct here.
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
      {/* Toolbar — range control + refresh read as one right-side cluster */}
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-surface px-4">
        <span className="text-[13px] font-medium">Costs</span>
        <div className="ml-auto flex items-center gap-2">
          <RangeControl value={range} onChange={setRange} />
          <button
            onClick={() => void load()}
            aria-label="Refresh"
            className="ui-tap grid h-[26px] w-[26px] place-items-center rounded-md border border-border bg-card text-muted outline-none hover:border-border-strong hover:text-foreground"
          >
            <ArrowsClockwise size={14} />
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        <div className="mx-auto flex w-full max-w-[1080px] flex-col gap-5 px-6 py-6">
          {/* 1 — Metric strip (Total cost = hero, leftmost). Borderless: the
              numbers sit on the page, hierarchy from size + color, not a box. */}
          <div className="grid grid-cols-2 gap-x-8 gap-y-5 sm:grid-cols-4">
            <Stat
              label="Total cost"
              loading={loading}
              value={t ? fmtUsd(t.costUsd) : ""}
              sub={t ? `${fmtInt(t.calls)} priced LLM calls` : undefined}
            />
            <Stat
              label="Tokens"
              loading={loading}
              value={t ? fmtTokens(t.totalTokens) : ""}
              sub={t ? `${fmtTokens(t.inputTokens)} in · ${fmtTokens(t.outputTokens)} out` : undefined}
            />
            <Stat label="LLM calls" loading={loading} value={t ? fmtInt(t.calls) : ""} />
            <Stat label="Avg / call" loading={loading} value={t ? fmtUsd(avg) : ""} sub="mean priced call" />
          </div>

          {/* 2 — Spend over time (borderless: breathes on the page) */}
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
                  ariaLabel="Cost over time"
                />
              )}
              {emptyRange && (
                <p className="mt-2 text-[12.5px] text-muted">No attributable spend in this range.</p>
              )}
            </div>
          </section>

          {/* 3 — Breakdowns: single rows collapse to summaries */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <CostTable
              title="By agent"
              head="agent_id"
              loading={loading}
              collapseSingle
              empty="No attributable cost in this range."
              rows={agentRows}
            />
            <CostTable
              title="By model"
              head="model"
              loading={loading}
              collapseSingle
              empty="No model usage in this range."
              rows={modelRows}
            />
          </div>

          {/* 4 — Top runs by cost (the scannable list) */}
          <CostTable title={runsTitle} head="run" loading={loading} empty="No runs with cost in this range." rows={runRows} />

          <p className="text-[11.5px] leading-relaxed text-faint">
            Derived at read time from recorded <span className="font-mono">llm_completion</span> token usage at
            provider list prices. Scanned {data ? fmtInt(data.scanned) : "—"} events in the selected range.
          </p>
        </div>
      </div>
    </div>
  );
}

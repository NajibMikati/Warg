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
// Mirrors TOP_RUNS in /api/costs — used only to title the list when it's capped.
const TOP_RUNS = 20;

const RANGES = [
  { key: "1h", label: "1h", ms: 60 * 60_000 },
  { key: "24h", label: "24h", ms: 24 * 60 * 60_000 },
  { key: "7d", label: "7d", ms: 7 * 24 * 60 * 60_000 },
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
  totalTokens: number;
}
interface CostData {
  totals: Bucket;
  agents: (Bucket & { agent_id: string })[];
  models: (Bucket & { model: string })[];
  runs: (Bucket & { session_id: string; agent_id: string; started: string })[];
  series: SeriesPoint[];
  from: string | null;
  to: string | null;
  granularity: string | null;
  spanMs: number;
  scanned: number;
}

function fmtWindow(from: string | null, to: string | null): string {
  if (!from || !to) return "";
  const f = new Date(from);
  const t = new Date(to);
  const day = (x: Date) => x.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const p = (n: number) => String(n).padStart(2, "0");
  const hm = (x: Date) => `${p(x.getHours())}:${p(x.getMinutes())}`;
  return f.toDateString() === t.toDateString() ? `${day(f)}, ${hm(f)}–${hm(t)}` : `${day(f)} – ${day(t)}`;
}

function RangeControl({ value, onChange }: { value: RangeKey; onChange: (k: RangeKey) => void }) {
  return (
    <div className="inline-flex h-[26px] items-center rounded-md border border-border bg-surface p-0.5">
      {RANGES.map((r) => {
        const active = r.key === value;
        return (
          <button
            key={r.key}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(r.key)}
            className={cn(
              "ui-press rounded px-2 py-0.5 font-mono text-[11.5px] leading-none tabular-nums outline-none",
              active
                ? "border border-border bg-card text-foreground"
                : "border border-transparent text-muted hover:text-foreground",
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
  const [range, setRange] = useState<RangeKey>("24h");

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/costs?account_id=${encodeURIComponent(ACCOUNT)}`, { cache: "no-store" });
      setData((await res.json()) as CostData);
    } catch {
      /* keep last good */
    }
  }, []);

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(id);
  }, [load]);

  const loading = data === null;
  const t = data?.totals;
  const avg = t && t.calls > 0 ? t.costUsd / t.calls : 0;

  // A range control is only honest when more than one range shows a different
  // view; with all data inside the smallest range, render the window as plain
  // text and omit the control entirely.
  const spanMs = data?.spanMs ?? 0;
  const multiRange = spanMs >= RANGES[0].ms;
  const toMs = data?.to ? Date.parse(data.to) : null;
  const cutoff = multiRange && toMs != null ? toMs - (RANGES.find((r) => r.key === range)?.ms ?? 0) : null;

  const visibleSeries = useMemo(() => {
    const s = data?.series ?? [];
    return cutoff == null ? s : s.filter((p) => Date.parse(p.t) >= cutoff);
  }, [data?.series, cutoff]);

  const chartData: ChartPoint[] = useMemo(
    () =>
      visibleSeries.map((s) => ({
        t: s.t,
        value: s.costUsd,
        meta: [{ label: "calls", value: fmtInt(s.calls) }],
      })),
    [visibleSeries],
  );

  const windowText =
    cutoff != null && data?.to
      ? fmtWindow(new Date(cutoff).toISOString(), data.to)
      : fmtWindow(data?.from ?? null, data?.to ?? null);

  const fmtAxisX = useCallback(
    (iso: string) => {
      const x = new Date(iso);
      const p = (n: number) => String(n).padStart(2, "0");
      return spanMs < 36 * 60 * 60_000
        ? `${p(x.getHours())}:${p(x.getMinutes())}`
        : x.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    },
    [spanMs],
  );

  const agentRows: CostRow[] = (data?.agents ?? []).map((a) => ({
    key: a.agent_id,
    href: `/console/monitor/agents/${encodeURIComponent(a.agent_id)}`,
    label: <span className="truncate font-mono text-[12.5px] text-foreground">{a.agent_id}</span>,
    bucket: a,
  }));
  const modelRows: CostRow[] = (data?.models ?? []).map((m) => ({
    key: m.model,
    label: <span className="truncate font-mono text-[12.5px] text-foreground">{m.model}</span>,
    bucket: m,
  }));
  const runRows: CostRow[] = (data?.runs ?? []).map((r) => ({
    key: r.session_id,
    href: `/console/monitor/agents/${encodeURIComponent(r.agent_id)}`,
    label: (
      <div className="flex min-w-0 flex-col py-1.5">
        <span className="truncate font-mono text-[12.5px] text-foreground">{r.agent_id}</span>
        <span className="truncate font-mono text-[11px] tabular-nums text-faint">
          {r.session_id.slice(0, 8)} · {fmtTime(r.started)}
        </span>
      </div>
    ),
    bucket: r,
  }));
  const runsTitle = (data?.runs.length ?? 0) >= TOP_RUNS ? `Top ${TOP_RUNS} by cost` : "Top runs by cost";

  return (
    <div className="flex h-full flex-col">
      {/* Toolbar — range control + refresh read as one right-side cluster */}
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-surface px-4">
        <span className="text-[13px] font-medium">Costs</span>
        <div className="ml-auto flex items-center gap-2">
          {multiRange && <RangeControl value={range} onChange={setRange} />}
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
          {/* 1 — Metric strip (Total cost = hero, leftmost) */}
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-4">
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
            <SectionHeader
              right={
                windowText ? (
                  <span className="font-mono text-[11px] tabular-nums text-faint">{windowText}</span>
                ) : undefined
              }
            >
              Spend over time
            </SectionHeader>
            <div className="pt-3">
              {loading ? (
                <Skeleton className="h-[176px] w-full" />
              ) : chartData.length >= 2 ? (
                <TrendChart
                  data={chartData}
                  variant="area"
                  formatX={fmtAxisX}
                  formatValue={fmtUsd}
                  ariaLabel="Cost over time"
                />
              ) : (
                <div className="flex h-[176px] items-center justify-center text-center text-[12.5px] text-muted">
                  Not enough time spread to chart a trend yet.
                </div>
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
              empty="No attributable LLM cost yet."
              rows={agentRows}
            />
            <CostTable
              title="By model"
              head="model"
              loading={loading}
              collapseSingle
              empty="No model usage yet."
              rows={modelRows}
            />
          </div>

          {/* 4 — Top runs by cost (the scannable list) */}
          <CostTable title={runsTitle} head="run" loading={loading} empty="No runs with cost yet." rows={runRows} />

          <p className="text-[11.5px] leading-relaxed text-faint">
            Derived at read time from recorded <span className="font-mono">llm_completion</span> token usage at
            provider list prices. Scanned {data ? fmtInt(data.scanned) : "—"} recent events.
          </p>
        </div>
      </div>
    </div>
  );
}

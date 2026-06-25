"use client";

/*
 * COSTS — the console's flagship data page and the template the other data pages
 * inherit. Cost is the story, so the page is built around it:
 *
 *   1. Spend overview (primary)  — the total as the hero figure, supporting
 *      stats beside it, and a restrained static cost-over-time chart answering
 *      "where is spend trending". Raised surface (figure-ground L3).
 *   2. Breakdowns (secondary)    — by agent / by model. Right-sized to the data:
 *      with one/few entries they collapse to compact summary rows, not tables.
 *   3. Top runs (the scannable list) — glyph-anchored rows, an emphasized,
 *      decimal-aligned cost column, and a quiet magnitude meter.
 *
 * Depth is surface tokens + hairlines only (no shadows). Motion is functional
 * only (hover / press / chart crosshair); the chart never animates. All figures
 * are DERIVED from recorded llm_completion usage (lib/cost.ts) — zero overhead
 * on the agent path.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowsClockwise } from "@phosphor-icons/react";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { fmtUsd, fmtTokens } from "@/lib/cost";
import { fmtTime } from "@/lib/event-format";
import { SectionLabel } from "@/components/ui/typography";
import { Skeleton } from "@/components/ui/skeleton";
import { TrendChart, type ChartPoint } from "@/components/console/chart";
import { Breakdown, Glyph, MeterBar, Metric, Panel, PanelHeader } from "@/components/console/primitives";

const POLL_MS = 10000;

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

const fmtInt = (n: number) => n.toLocaleString("en-US");

function fmtWindow(from: string | null, to: string | null): string {
  if (!from || !to) return "";
  const f = new Date(from);
  const t = new Date(to);
  const day = (x: Date) => x.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const hm = (x: Date) => x.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false });
  return f.toDateString() === t.toDateString() ? `${day(f)}, ${hm(f)}–${hm(t)}` : `${day(f)} – ${day(t)}`;
}

export default function CostsPage() {
  const [data, setData] = useState<CostData | null>(null);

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
  const window = fmtWindow(data?.from ?? null, data?.to ?? null);

  const chartData: ChartPoint[] = useMemo(
    () =>
      (data?.series ?? []).map((s) => ({
        t: s.t,
        value: s.costUsd,
        meta: [{ label: "calls", value: fmtInt(s.calls) }],
      })),
    [data?.series],
  );
  const spanMs = data?.spanMs ?? 0;
  const fmtAxisX = useCallback(
    (iso: string) => {
      const x = new Date(iso);
      return spanMs < 36 * 3600 * 1000
        ? x.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false })
        : x.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    },
    [spanMs],
  );

  const runMax = data?.runs?.[0]?.costUsd ?? 0;

  return (
    <div className="flex h-full flex-col">
      {/* Toolbar */}
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-surface px-4">
        <span className="text-[13px] font-medium">Costs</span>
        <button
          onClick={() => void load()}
          aria-label="Refresh"
          className="ui-tap ml-auto grid h-[26px] w-[26px] place-items-center rounded-md border border-border bg-card text-muted outline-none hover:border-border-strong hover:text-foreground"
        >
          <ArrowsClockwise size={14} />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        <div className="mx-auto flex w-full max-w-[1080px] flex-col gap-5 px-6 py-6">
          {/* 1 — Spend overview (primary) */}
          <Panel>
            <div className="flex flex-col gap-6 p-5">
              <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
                {loading ? (
                  <Skeleton className="h-[52px] w-44" />
                ) : (
                  <Metric
                    hero
                    label="Total spend"
                    value={fmtUsd(t!.costUsd)}
                    sub={`${fmtInt(t!.calls)} priced LLM calls${window ? ` · ${window}` : ""}`}
                  />
                )}

                <div className="flex flex-wrap gap-x-8 gap-y-3">
                  <Metric
                    label="Tokens"
                    value={loading ? "—" : fmtTokens(t!.totalTokens)}
                    sub={loading ? undefined : `${fmtTokens(t!.inputTokens)} in · ${fmtTokens(t!.outputTokens)} out`}
                  />
                  <Metric label="LLM calls" value={loading ? "—" : fmtInt(t!.calls)} />
                  <Metric
                    label="Avg / call"
                    value={loading ? "—" : fmtUsd(avg)}
                    sub="mean priced call"
                  />
                </div>
              </div>

              {/* Cost over time — right-sized: a trend needs ≥2 buckets, else say so. */}
              <div className="rounded-lg border border-border bg-background p-3">
                <div className="mb-1 flex items-center justify-between">
                  <SectionLabel>Spend over time</SectionLabel>
                  {data?.granularity && (
                    <span className="font-mono text-[11px] text-faint">{data.granularity}</span>
                  )}
                </div>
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

              <p className="max-w-[640px] text-[11.5px] leading-relaxed text-faint">
                Derived at read time from recorded <span className="font-mono">llm_completion</span> token usage at
                provider list prices, so it covers every captured event and adds zero overhead to the agent path.
                Scanned {data ? fmtInt(data.scanned) : "—"} recent events.
              </p>
            </div>
          </Panel>

          {/* 2 — Breakdowns (secondary): right-sized to the data */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Breakdown
              title="By agent"
              head="agent_id"
              total={t?.costUsd ?? 0}
              empty="No attributable LLM cost yet."
              entries={(data?.agents ?? []).map((a) => ({
                key: a.agent_id,
                name: a.agent_id,
                calls: a.calls,
                totalTokens: a.totalTokens,
                costUsd: a.costUsd,
                href: `/console/monitor/agents/${encodeURIComponent(a.agent_id)}`,
              }))}
            />
            <Breakdown
              title="By model"
              head="model"
              total={t?.costUsd ?? 0}
              showGlyph={false}
              empty="No model usage yet."
              entries={(data?.models ?? []).map((m) => ({
                key: m.model,
                name: m.model,
                calls: m.calls,
                totalTokens: m.totalTokens,
                costUsd: m.costUsd,
              }))}
            />
          </div>

          {/* 3 — Top runs (the scannable list) */}
          <Panel>
            <PanelHeader
              right={
                data && data.runs.length > 0 ? (
                  <span className="font-mono text-[11px] tabular-nums text-faint">
                    {data.runs.length}
                  </span>
                ) : undefined
              }
            >
              Top runs by cost
            </PanelHeader>

            {/* column header */}
            <div className="hidden grid-cols-[minmax(0,1fr)_64px_96px_88px_104px] gap-3 border-b border-border px-4 py-1.5 sm:grid">
              {["run", "calls", "tokens", "share", "cost"].map((h, i) => (
                <span key={h} className={`font-mono text-[11px] text-muted ${i > 0 ? "text-right" : ""}`}>
                  {h}
                </span>
              ))}
            </div>

            {loading ? (
              <div className="divide-y divide-border">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="flex h-12 items-center px-4">
                    <Skeleton className="h-3 w-40" />
                  </div>
                ))}
              </div>
            ) : data!.runs.length === 0 ? (
              <div className="px-4 py-10 text-center text-[13px] text-muted">No runs with cost yet.</div>
            ) : (
              <div className="divide-y divide-border">
                {data!.runs.map((r) => (
                  <a
                    key={r.session_id}
                    href={`/console/monitor/agents/${encodeURIComponent(r.agent_id)}`}
                    className="ui-tap grid grid-cols-[minmax(0,1fr)_104px] items-center gap-3 px-4 py-2.5 outline-none hover:bg-foreground/[0.03] focus-visible:bg-foreground/[0.03] sm:grid-cols-[minmax(0,1fr)_64px_96px_88px_104px]"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Glyph name={r.agent_id} />
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate font-mono text-[12.5px] text-foreground">{r.agent_id}</span>
                        <span className="truncate font-mono text-[11px] tabular-nums text-faint">
                          {r.session_id.slice(0, 8)} · {fmtTime(r.started)}
                        </span>
                      </span>
                    </span>
                    <span className="hidden text-right font-mono text-[12px] tabular-nums text-muted sm:block">
                      {fmtInt(r.calls)}
                    </span>
                    <span className="hidden text-right font-mono text-[12px] tabular-nums text-muted sm:block">
                      {fmtTokens(r.totalTokens)}
                    </span>
                    <span className="hidden items-center sm:flex">
                      <MeterBar value={r.costUsd} max={runMax} />
                    </span>
                    <span className="text-right font-mono text-[12.5px] font-medium tabular-nums text-foreground">
                      {fmtUsd(r.costUsd)}
                    </span>
                  </a>
                ))}
              </div>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}

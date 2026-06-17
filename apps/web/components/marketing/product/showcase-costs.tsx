"use client";

/*
 * COSTS SHOWCASE — a faithful slice of Monitor ▸ Costs
 * (apps/web/app/console/monitor/costs/page.tsx). The same calm metric strip over
 * a dense hairline table, all figures DERIVED from recorded llm_completion usage.
 * On screen every number counts up from zero with an ease-out, then holds. Not
 * interactive.
 */

import { CurrencyDollar } from "@phosphor-icons/react";
import { fmtUsd, fmtTokens } from "@/lib/cost";
import { cn } from "@/lib/utils";
import { ShowcaseFrame, useCountUp, useInViewOnce, useReduce } from "./primitives";

const TOTALS = { costUsd: 38.42, totalTokens: 14_820_000, inputTokens: 9_950_000, outputTokens: 4_870_000, calls: 9128 };

type AgentCost = { agent_id: string; calls: number; tokens: number; costUsd: number };
const BY_AGENT: AgentCost[] = [
  { agent_id: "support-bot", calls: 4210, tokens: 7_120_000, costUsd: 14.9 },
  { agent_id: "billing-agent", calls: 2304, tokens: 3_410_000, costUsd: 11.2 },
  { agent_id: "research-agent", calls: 1620, tokens: 2_870_000, costUsd: 8.6 },
  { agent_id: "ops-agent", calls: 994, tokens: 1_420_000, costUsd: 3.72 },
];

const GRID = "grid grid-cols-[minmax(140px,1fr)_72px_104px_96px]";
const fmtInt = (n: number) => Math.round(n).toLocaleString("en-US");

export function CostsShowcase() {
  const reduce = useReduce();
  const { ref, inView } = useInViewOnce<HTMLDivElement>();
  const p = useCountUp(1, inView, reduce, 1200);
  const avg = TOTALS.calls > 0 ? TOTALS.costUsd / TOTALS.calls : 0;

  return (
    <div ref={ref}>
      <ShowcaseFrame>
        {/* Toolbar */}
        <div className="flex h-11 items-center gap-2 border-b border-border bg-surface px-4">
          <span className="text-[13px] font-medium text-foreground">Costs</span>
        </div>

        <div className="flex flex-col gap-5 bg-background px-5 py-5">
          {/* Metric strip */}
          <div className="overflow-hidden rounded-lg border border-border bg-border">
            <div className="grid grid-cols-2 gap-px sm:grid-cols-4">
              <Stat label="Total cost" value={fmtUsd(TOTALS.costUsd * p)} />
              <Stat
                label="Tokens"
                value={fmtTokens(Math.round(TOTALS.totalTokens * p))}
                sub={`${fmtTokens(Math.round(TOTALS.inputTokens * p))} in · ${fmtTokens(Math.round(TOTALS.outputTokens * p))} out`}
              />
              <Stat label="LLM calls" value={fmtInt(TOTALS.calls * p)} />
              <Stat label="Avg cost / call" value={fmtUsd(avg * p)} />
            </div>
          </div>

          {/* By agent */}
          <section className="overflow-hidden rounded-lg border border-border bg-card">
            <div className="flex items-center border-b border-border bg-surface px-4 py-2.5">
              <span className="text-[11px] font-medium uppercase tracking-[0.04em] text-muted">By agent</span>
            </div>
            <div className={cn(GRID, "h-8 border-b border-border bg-surface")}>
              {["agent_id", "calls", "tokens", "cost"].map((c, i) => (
                <div
                  key={c}
                  className={cn(
                    "flex items-center px-3 font-mono text-[11.5px] font-medium text-muted",
                    i > 0 && "justify-end",
                  )}
                >
                  {c}
                </div>
              ))}
            </div>
            <div className="divide-y divide-border">
              {BY_AGENT.map((a) => (
                <div key={a.agent_id} className={cn(GRID, "h-10")}>
                  <div className="flex min-w-0 items-center px-3">
                    <span className="truncate font-mono text-[12.5px] text-foreground">{a.agent_id}</span>
                  </div>
                  <div className="flex items-center justify-end px-3 font-mono text-[12px] tabular-nums text-muted">
                    {fmtInt(a.calls * p)}
                  </div>
                  <div className="flex items-center justify-end px-3 font-mono text-[12px] tabular-nums text-muted">
                    {fmtTokens(Math.round(a.tokens * p))}
                  </div>
                  <div className="flex items-center justify-end px-3 font-mono text-[12px] tabular-nums text-foreground">
                    {fmtUsd(a.costUsd * p)}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Status bar */}
        <div className="flex h-9 items-center gap-2.5 border-t border-border bg-surface px-3 text-[12px] text-muted">
          <CurrencyDollar size={14} className="text-muted" />
          <span className="font-mono text-[11px] text-faint">derived from llm_completion usage</span>
          <span className="text-border-strong">·</span>
          <span className="tabular-nums">{fmtInt(TOTALS.calls * p)} events scanned</span>
        </div>
      </ShowcaseFrame>
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
  return (
    <div className="flex flex-col gap-2 bg-card px-4 py-3.5">
      <span className="text-[12px] text-muted">{label}</span>
      <span className="text-[22px] font-medium leading-none tabular-nums tracking-[-0.01em] text-foreground">
        {value}
      </span>
      <span className="min-h-[15px] text-[11px] text-faint">{sub}</span>
    </div>
  );
}

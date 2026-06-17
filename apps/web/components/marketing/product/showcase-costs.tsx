"use client";

/*
 * COSTS SHOWCASE — renders the REAL Stat tiles and CostTable from
 * app/console/monitor/costs/cost-table.tsx, the same components the console
 * uses, fed mock cost buckets. Every figure counts up from zero with an ease-out
 * driven by a single shared progress value, then holds. Non-interactive.
 */

import { CurrencyDollar } from "@phosphor-icons/react";
import { fmtUsd, fmtTokens } from "@/lib/cost";
import { CostTable, Stat, fmtInt, type Bucket } from "@/app/console/monitor/costs/cost-table";
import { ShowcaseFrame, useCountUp, useInViewOnce, useReduce } from "./primitives";

const TOTALS = { costUsd: 38.42, totalTokens: 14_820_000, inputTokens: 9_950_000, outputTokens: 4_870_000, calls: 9128 };

type AgentCost = { agent_id: string } & Bucket;
const BY_AGENT: AgentCost[] = [
  { agent_id: "support-bot", calls: 4210, totalTokens: 7_120_000, inputTokens: 4_700_000, outputTokens: 2_420_000, costUsd: 14.9 },
  { agent_id: "billing-agent", calls: 2304, totalTokens: 3_410_000, inputTokens: 2_280_000, outputTokens: 1_130_000, costUsd: 11.2 },
  { agent_id: "research-agent", calls: 1620, totalTokens: 2_870_000, inputTokens: 1_900_000, outputTokens: 970_000, costUsd: 8.6 },
  { agent_id: "ops-agent", calls: 994, totalTokens: 1_420_000, inputTokens: 940_000, outputTokens: 480_000, costUsd: 3.72 },
];

function scale(b: Bucket, p: number): Bucket {
  return {
    calls: Math.round(b.calls * p),
    totalTokens: Math.round(b.totalTokens * p),
    inputTokens: Math.round(b.inputTokens * p),
    outputTokens: Math.round(b.outputTokens * p),
    costUsd: b.costUsd * p,
  };
}

export function CostsShowcase() {
  const reduce = useReduce();
  const { ref, inView } = useInViewOnce<HTMLDivElement>();
  const p = useCountUp(1, inView, reduce, 1200);
  const avg = TOTALS.calls > 0 ? TOTALS.costUsd / TOTALS.calls : 0;

  return (
    <div ref={ref}>
      <ShowcaseFrame>
        <div className="flex h-12 items-center gap-2 border-b border-border bg-surface px-4">
          <span className="text-[13px] font-medium text-foreground">Costs</span>
        </div>

        <div className="flex flex-col gap-5 bg-background px-5 py-5">
          <div className="overflow-hidden rounded-lg border border-border bg-border">
            <div className="grid grid-cols-2 gap-px sm:grid-cols-4">
              <Stat label="Total cost" value={fmtUsd(TOTALS.costUsd * p)} />
              <Stat
                label="Tokens"
                value={fmtTokens(Math.round(TOTALS.totalTokens * p))}
                sub={`${fmtTokens(Math.round(TOTALS.inputTokens * p))} in · ${fmtTokens(Math.round(TOTALS.outputTokens * p))} out`}
              />
              <Stat label="LLM calls" value={fmtInt(Math.round(TOTALS.calls * p))} />
              <Stat label="Avg cost / call" value={fmtUsd(avg * p)} />
            </div>
          </div>

          <CostTable
            title="By agent"
            head="agent_id"
            loading={false}
            empty="No attributable LLM cost yet."
            rows={BY_AGENT.map((a) => ({
              key: a.agent_id,
              label: <span className="truncate font-mono text-[12.5px] text-foreground">{a.agent_id}</span>,
              bucket: scale(a, p),
            }))}
          />
        </div>

        <div className="flex h-9 items-center gap-2.5 border-t border-border bg-surface px-3 text-[12px] text-muted">
          <CurrencyDollar size={14} className="text-muted" />
          <span className="font-mono text-[11px] text-faint">derived from llm_completion usage</span>
          <span className="text-border-strong">·</span>
          <span className="tabular-nums">{fmtInt(Math.round(TOTALS.calls * p))} events scanned</span>
        </div>
      </ShowcaseFrame>
    </div>
  );
}

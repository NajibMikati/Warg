"use client";

/*
 * COSTS SHOWCASE - renders the REAL Stat tiles and CostTable from
 * app/console/monitor/costs/cost-table.tsx, in the SAME composition the console
 * Costs page uses: a metric strip over the By agent, By model, and Top runs
 * tables. Nothing is redrawn or dropped. Every figure counts up from zero with a
 * single shared ease-out, then holds. Non-interactive.
 */

import { CurrencyDollar } from "@phosphor-icons/react";
import { fmtUsd, fmtTokens } from "@/lib/cost";
import { fmtTime } from "@/lib/event-format";
import { CostTable, Stat, fmtInt, type Bucket } from "@/app/console/monitor/costs/cost-table";
import { SHOWCASE_NOW, ShowcaseFrame, ShowcaseScroll, useCountUp, useInViewOnce, useReduce } from "./primitives";

const TOTALS = { costUsd: 38.42, totalTokens: 14_820_000, inputTokens: 9_950_000, outputTokens: 4_870_000, calls: 9128 };

type AgentCost = { agent_id: string } & Bucket;
const BY_AGENT: AgentCost[] = [
  { agent_id: "support-bot", calls: 4210, totalTokens: 7_120_000, inputTokens: 4_700_000, outputTokens: 2_420_000, costUsd: 14.9 },
  { agent_id: "billing-agent", calls: 2304, totalTokens: 3_410_000, inputTokens: 2_280_000, outputTokens: 1_130_000, costUsd: 11.2 },
  { agent_id: "research-agent", calls: 1620, totalTokens: 2_870_000, inputTokens: 1_900_000, outputTokens: 970_000, costUsd: 8.6 },
  { agent_id: "ops-agent", calls: 994, totalTokens: 1_420_000, inputTokens: 940_000, outputTokens: 480_000, costUsd: 3.72 },
];

type ModelCost = { model: string } & Bucket;
const BY_MODEL: ModelCost[] = [
  { model: "gpt-4o", calls: 3980, totalTokens: 6_240_000, inputTokens: 4_120_000, outputTokens: 2_120_000, costUsd: 18.7 },
  { model: "claude-3-5-sonnet", calls: 2110, totalTokens: 4_980_000, inputTokens: 3_310_000, outputTokens: 1_670_000, costUsd: 12.9 },
  { model: "gpt-4o-mini", calls: 2438, totalTokens: 2_710_000, inputTokens: 1_840_000, outputTokens: 870_000, costUsd: 4.42 },
  { model: "claude-3-haiku", calls: 600, totalTokens: 890_000, inputTokens: 680_000, outputTokens: 210_000, costUsd: 2.4 },
];

type RunCost = { session_id: string; agent_id: string; started: string } & Bucket;
function iso(minsAgo: number) {
  return new Date(SHOWCASE_NOW - minsAgo * 60_000).toISOString();
}
const TOP_RUNS: RunCost[] = [
  { session_id: "sess_a91f20c4", agent_id: "research-agent", started: iso(38), calls: 412, totalTokens: 980_000, inputTokens: 640_000, outputTokens: 340_000, costUsd: 3.18 },
  { session_id: "sess_77c1b8e2", agent_id: "support-bot", started: iso(122), calls: 388, totalTokens: 870_000, inputTokens: 580_000, outputTokens: 290_000, costUsd: 2.74 },
  { session_id: "sess_4d2099af", agent_id: "billing-agent", started: iso(240), calls: 256, totalTokens: 610_000, inputTokens: 410_000, outputTokens: 200_000, costUsd: 2.01 },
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

        <ShowcaseScroll minWidth="1040px">
          {/* Same composition as the console Costs page: metric strip, then the
           * By agent / By model tables side by side, then Top runs full width. */}
          <div className="flex flex-col gap-6 bg-background px-6 py-6">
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

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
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
              <CostTable
                title="By model"
                head="model"
                loading={false}
                empty="No model usage yet."
                rows={BY_MODEL.map((m) => ({
                  key: m.model,
                  label: <span className="truncate font-mono text-[12.5px] text-foreground">{m.model}</span>,
                  bucket: scale(m, p),
                }))}
              />
            </div>

            <CostTable
              title="Top runs by cost"
              head="run"
              loading={false}
              empty="No runs with cost yet."
              rows={TOP_RUNS.map((r) => ({
                key: r.session_id,
                label: (
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-mono text-[12px] text-secondary">{r.agent_id}</span>
                    <span className="truncate font-mono text-[11px] text-faint">
                      {r.session_id.slice(0, 8)} · {fmtTime(r.started)}
                    </span>
                  </span>
                ),
                bucket: scale(r, p),
              }))}
            />
          </div>
        </ShowcaseScroll>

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

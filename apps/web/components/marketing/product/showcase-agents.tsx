"use client";

/*
 * AGENTS SHOWCASE — a faithful slice of Monitor ▸ Agents
 * (apps/web/app/console/monitor/agents/agents-list.tsx). The same dense grid
 * (agent_id · last active · events · per-status counts · recomputed verified).
 * On screen it comes alive: event counts count up and each agent's integrity
 * rollup resolves checking → All verified, staggered down the list. Not
 * interactive.
 */

import { CaretRight, ShieldCheck } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { ShowcaseFrame, useCountUp, useInViewOnce, useReduce } from "./primitives";

const GRID =
  "grid grid-cols-[40px_minmax(128px,1.3fr)_minmax(104px,150px)_62px_minmax(150px,1fr)_128px_34px]";
const COLS = ["agent_id", "last_active", "events", "status", "verified", ""];

type Agent = {
  agent_id: string;
  runs: number;
  last_active: string;
  total: number;
  completed: number;
  failed: number;
  blocked: number;
  pending: number;
};

const AGENTS: Agent[] = [
  { agent_id: "billing-agent", runs: 42, last_active: "14:03:11", total: 1284, completed: 1190, failed: 12, blocked: 71, pending: 11 },
  { agent_id: "support-bot", runs: 96, last_active: "14:03:04", total: 2417, completed: 2402, failed: 9, blocked: 0, pending: 6 },
  { agent_id: "ops-agent", runs: 28, last_active: "14:02:58", total: 643, completed: 631, failed: 5, blocked: 7, pending: 0 },
  { agent_id: "data-sync", runs: 51, last_active: "14:02:41", total: 988, completed: 974, failed: 14, blocked: 0, pending: 0 },
  { agent_id: "research-agent", runs: 17, last_active: "14:01:52", total: 312, completed: 309, failed: 3, blocked: 0, pending: 0 },
];

export function AgentsShowcase() {
  const reduce = useReduce();
  const { ref, inView } = useInViewOnce<HTMLDivElement>();
  // One shared 0→1 progress drives every count-up and the staggered verify.
  const progress = useCountUp(1, inView, reduce, 1300);

  return (
    <div ref={ref}>
      <ShowcaseFrame>
        {/* Toolbar */}
        <div className="flex h-11 items-center gap-2 border-b border-border bg-surface px-4">
          <span className="text-[13px] font-medium text-foreground">Agents</span>
          <span className="rounded-full bg-foreground/[0.06] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-muted">
            {AGENTS.length}
          </span>
        </div>

        {/* Table */}
        <div className="relative overflow-hidden bg-background">
          <div className="min-w-[620px]">
            <div className={`${GRID} h-9 bg-surface`}>
              <div className="border-b border-r border-border" />
              {COLS.map((c, i) => (
                <div
                  key={c || `c${i}`}
                  className="flex items-center border-b border-r border-border px-3 last:border-r-0"
                >
                  <span className="truncate font-mono text-[12px] font-medium text-foreground">{c}</span>
                </div>
              ))}
            </div>

            {AGENTS.map((a, i) => {
              // Each row verifies once progress passes its staggered threshold.
              const verified = progress >= Math.min(0.92, 0.3 + i * 0.13);
              const grow = (n: number) => Math.round(n * progress);
              return (
                <div key={a.agent_id} className={`${GRID} h-10`}>
                  <div className="flex items-center justify-center border-b border-r border-border text-[11px] tabular-nums text-faint">
                    {i + 1}
                  </div>
                  <div className="flex items-center gap-2 overflow-hidden border-b border-r border-border px-3">
                    <span className="truncate font-mono text-[12.5px] text-foreground">{a.agent_id}</span>
                    <span className="shrink-0 text-[11px] text-faint">{a.runs} runs</span>
                  </div>
                  <div className="flex items-center overflow-hidden border-b border-r border-border px-3">
                    <span className="truncate font-mono text-[12px] text-faint">{a.last_active}</span>
                  </div>
                  <div className="flex items-center border-b border-r border-border px-3 text-[12.5px] tabular-nums">
                    {grow(a.total).toLocaleString()}
                  </div>
                  <div className="flex items-center gap-2.5 overflow-hidden border-b border-r border-border px-3">
                    <StatusCounts a={a} grow={grow} />
                  </div>
                  <div className="flex items-center border-b border-r border-border px-3">
                    <IntegrityRollup verified={verified} />
                  </div>
                  <div className="flex items-center justify-center border-b border-border">
                    <CaretRight size={16} className="text-muted" />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-background to-transparent lg:hidden" />
        </div>

        {/* Footer */}
        <div className="flex h-9 items-center justify-between border-t border-border bg-surface px-3 text-[12px] text-muted">
          <span className="tabular-nums">{AGENTS.length} agents</span>
          <span className="inline-flex items-center gap-1.5 font-medium text-verified">
            <ShieldCheck size={14} weight="fill" />
            All agents verified
          </span>
        </div>
      </ShowcaseFrame>
    </div>
  );
}

function StatusCounts({ a, grow }: { a: Agent; grow: (n: number) => number }) {
  const items = [
    { key: "completed", n: grow(a.completed), dot: "bg-verified" },
    { key: "failed", n: grow(a.failed), dot: "bg-failed" },
    { key: "blocked", n: grow(a.blocked), dot: "bg-blocked" },
    { key: "pending", n: grow(a.pending), dot: "bg-pending" },
  ].filter((x, idx) => [a.completed, a.failed, a.blocked, a.pending][idx]! > 0);

  return (
    <span className="flex items-center gap-2.5 truncate">
      {items.map((x) => (
        <span key={x.key} className="inline-flex items-center gap-1 text-[12px] text-muted">
          <span className={cn("h-1.5 w-1.5 rounded-full", x.dot)} />
          <span className="tabular-nums text-foreground">{x.n}</span>
          <span className="hidden lg:inline">{x.key}</span>
        </span>
      ))}
    </span>
  );
}

function IntegrityRollup({ verified }: { verified: boolean }) {
  if (!verified) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-1.5 py-0.5 text-[11px] font-medium text-muted">
        <span className="h-1.5 w-1.5 rounded-full bg-pending" />
        checking…
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-verified/30 bg-verified/10 px-1.5 py-0.5 text-[11px] font-semibold text-verified transition-colors duration-300">
      <ShieldCheck size={14} weight="fill" />
      All verified
    </span>
  );
}

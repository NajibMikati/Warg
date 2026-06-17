"use client";

/*
 * AGENTS SHOWCASE — a faithful slice of Monitor ▸ Agents
 * (apps/web/app/console/monitor/agents/agents-list.tsx). agent_id · last active ·
 * events · status mix · recomputed verified. On screen it comes alive: event
 * counts count up, the status mix bar fills, and each agent's integrity rollup
 * resolves checking → All verified, staggered down the list. Not interactive.
 *
 * The status column is a compact segmented mix bar (not four number chips) so the
 * table fits its frame at any width — no hard clipping of the verified column.
 */

import { ShieldCheck } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { ShowcaseFrame, useCountUp, useInViewOnce, useReduce } from "./primitives";

const GRID =
  "grid grid-cols-[36px_minmax(120px,1.4fr)_104px_76px_minmax(108px,1fr)_118px]";
const COLS = ["agent_id", "last_active", "events", "status", "verified"];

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
  // One shared 0→1 progress drives every count-up, the mix bars, and verify.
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
          <div className="min-w-[564px]">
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
                  <div className="flex items-center border-b border-r border-border px-3 font-mono text-[12px] tabular-nums text-secondary">
                    {grow(a.total).toLocaleString()}
                  </div>
                  <div className="flex items-center border-b border-r border-border px-3">
                    <StatusMix a={a} progress={progress} />
                  </div>
                  <div className="flex items-center border-b border-border px-3">
                    <IntegrityRollup verified={verified} />
                  </div>
                </div>
              );
            })}
          </div>
          {/* Right-edge crop hint (safety on very narrow viewports). */}
          <div className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-background to-transparent sm:hidden" />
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

/* Slim segmented bar (completed / blocked / failed / pending) + a faint
 * completed count. Proportions are fixed; the bar fades up with progress. */
function StatusMix({ a, progress }: { a: Agent; progress: number }) {
  const total = a.total || 1;
  const segs = [
    { key: "completed", n: a.completed, c: "bg-verified" },
    { key: "blocked", n: a.blocked, c: "bg-blocked" },
    { key: "failed", n: a.failed, c: "bg-failed" },
    { key: "pending", n: a.pending, c: "bg-pending" },
  ].filter((s) => s.n > 0);

  return (
    <span className="flex w-full items-center gap-2">
      <span className="flex h-1.5 flex-1 overflow-hidden rounded-full bg-foreground/[0.06]">
        {segs.map((s) => (
          <span
            key={s.key}
            className={cn("h-full", s.c)}
            style={{ width: `${(s.n / total) * 100}%`, opacity: progress }}
          />
        ))}
      </span>
      <span className="shrink-0 font-mono text-[11px] tabular-nums text-faint">
        {Math.round((a.completed / total) * progress * 100)}%
      </span>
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

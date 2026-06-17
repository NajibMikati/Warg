"use client";

/*
 * RULES SHOWCASE — the Governance hero. A faithful slice of Governance ▸ Rules
 * (apps/web/app/console/governance/rules/page.tsx): plain-language guardrail
 * sentences, colored verdict badges, the "first match wins" banner, live
 * "fired this week" sparklines, and priority handles. Not interactive — every
 * few seconds a rule catches new traffic: its row flashes and its weekly count
 * ticks up. The sentence grammar matches RuleSentence (rules/shared.tsx).
 */

import { Plus, ArrowsClockwise, DotsSixVertical } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import {
  ShowcaseFrame,
  useInViewOnce,
  useLoopedPhases,
  useReduce,
} from "./primitives";

export type Outcome = "block" | "require_approval" | "alert" | "log" | "allow";

const OUTCOME: Record<Outcome, { label: string; dot: string; cls: string }> = {
  block: { label: "Block", dot: "bg-tampered", cls: "border-tampered/30 bg-tampered/10 text-tampered" },
  require_approval: { label: "Require approval", dot: "bg-pending", cls: "border-pending/30 bg-pending/10 text-pending" },
  alert: { label: "Alert", dot: "bg-accent", cls: "border-accent/30 bg-accent/10 text-accent" },
  log: { label: "Log", dot: "bg-muted", cls: "border-border bg-foreground/[0.05] text-muted" },
  allow: { label: "Allow", dot: "bg-verified", cls: "border-verified/30 bg-verified/10 text-verified" },
};

export function OutcomeBadge({ outcome }: { outcome: Outcome }) {
  const m = OUTCOME[outcome];
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-md border px-1.5 py-0.5 text-[11px] font-medium", m.cls)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", m.dot)} />
      {m.label}
    </span>
  );
}

type Rule = {
  id: string;
  label?: string;
  sentence: React.ReactNode;
  scope: string | null;
  outcome: Outcome;
  spark: number[];
  week: number;
  last: string;
  enabled: boolean;
};

const Mono = ({ children }: { children: React.ReactNode }) => (
  <span className="font-mono text-[12.5px] text-foreground">{children}</span>
);

const RULES: Rule[] = [
  { id: "r1", label: "Large refunds need a human", sentence: <>When <Mono>amount_usd ≥ 1000</Mono> on <Mono>issue_refund</Mono></>, scope: null, outcome: "require_approval", spark: [1, 0, 2, 3, 1, 4, 2], week: 12, last: "4m", enabled: true },
  { id: "r2", label: "Block huge refunds", sentence: <>When <Mono>amount_usd &gt; 4000</Mono> on <Mono>issue_refund</Mono></>, scope: null, outcome: "block", spark: [0, 1, 0, 1, 0, 2, 1], week: 5, last: "18m", enabled: true },
  { id: "r3", label: "Approve irreversible actions", sentence: <>When <Mono>class is irreversible</Mono> on any action</>, scope: null, outcome: "require_approval", spark: [2, 1, 3, 2, 4, 2, 3], week: 9, last: "2m", enabled: true },
  { id: "r4", label: "Hold actions that drift from the goal", sentence: <>When <Mono>intent drift &gt; 0.7</Mono> on any action</>, scope: null, outcome: "require_approval", spark: [0, 0, 1, 0, 2, 1, 1], week: 3, last: "1h", enabled: true },
  { id: "r5", sentence: <>When agent <Mono>finance-agent</Mono> runs <Mono>delete_record</Mono></>, scope: "finance-agent", outcome: "block", spark: [0, 0, 0, 0, 0, 0, 0], week: 0, last: "", enabled: true },
  { id: "r6", sentence: <>When <Mono>send_email</Mono> is called</>, scope: null, outcome: "alert", spark: [3, 2, 4, 3, 2, 3, 4], week: 0, last: "", enabled: false },
];

const GRID = "grid grid-cols-[28px_minmax(0,1fr)_136px_168px_64px]";
const ACTIVE = [0, 2, 3, 1];

export function RulesShowcase({ lift = false }: { lift?: boolean }) {
  const reduce = useReduce();
  const { ref, inView } = useInViewOnce<HTMLDivElement>();
  // Cycle a "rule just caught traffic" highlight across a few rows.
  const phase = useLoopedPhases(inView, [1400, 1700, 1700, 1700], reduce);
  const hot = inView && !reduce ? ACTIVE[phase % ACTIVE.length] : -1;

  const enabledCount = RULES.filter((r) => r.enabled).length;

  return (
    <div ref={ref}>
      <ShowcaseFrame lift={lift}>
        {/* Toolbar */}
        <div className="flex h-11 items-center gap-2 border-b border-border bg-surface px-3">
          <span className="text-[13px] font-medium text-foreground">Rules</span>
          <span className="ml-auto inline-flex h-[26px] items-center gap-1.5 rounded-md bg-accent px-2.5 text-[12px] font-medium text-white">
            <Plus size={13} weight="bold" /> New rule
          </span>
          <span className="grid h-[26px] w-[26px] place-items-center rounded-md border border-border bg-card text-muted">
            <ArrowsClockwise size={14} />
          </span>
        </div>

        {/* Intro banner */}
        <div className="flex items-center gap-2 border-b border-border bg-accent/[0.04] px-4 py-2 text-[12px] text-muted">
          <span className="rounded bg-accent/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-accent">
            Top-down
          </span>
          <span>
            Rules are evaluated top to bottom. <span className="font-medium text-foreground">First match wins.</span> Drag to reorder.
          </span>
        </div>

        {/* Rows */}
        <div className="relative overflow-hidden bg-background">
          <div className="min-w-[760px] divide-y divide-border">
            {RULES.map((r, i) => {
              const isHot = i === hot;
              const week = r.week + (isHot ? 1 : 0);
              return (
                <div
                  key={r.id}
                  className={cn(
                    GRID,
                    "items-center px-1 transition-colors duration-300",
                    isHot && "bg-accent/[0.05]",
                    !r.enabled && "bg-foreground/[0.015]",
                  )}
                >
                  <div className="flex h-14 items-center justify-center text-faint">
                    <DotsSixVertical size={15} />
                  </div>
                  <div className="min-w-0 py-2 pr-3">
                    {r.label && <div className="truncate text-[11px] text-faint">{r.label}</div>}
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[13px] text-foreground">
                      <span className="text-muted">When</span>
                      {r.sentence}
                      <span className="text-muted">→</span>
                      <OutcomeBadge outcome={r.outcome} />
                    </div>
                  </div>
                  <div className="px-2 text-[12px]">
                    {r.scope ? (
                      <span className="font-mono text-muted">{r.scope}</span>
                    ) : (
                      <span className="text-muted">All agents</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2.5 px-2">
                    <Sparkline bars={r.spark} bump={isHot} />
                    <div className="min-w-0">
                      {r.week > 0 || isHot ? (
                        <>
                          <div className="text-[12px] leading-tight">
                            <span className="font-mono font-semibold tabular-nums text-foreground">{week}</span>
                            <span className="text-secondary"> this week</span>
                          </div>
                          <div className="text-[11px] leading-tight text-faint">{isHot ? "just now" : `last ${r.last} ago`}</div>
                        </>
                      ) : (
                        <div className="text-[11.5px] text-faint">no firings yet</div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2 px-2">
                    {!r.enabled && <span className="text-[10px] text-faint">Off</span>}
                    <span className={cn("flex h-[18px] w-[30px] items-center rounded-full p-0.5 transition-colors", r.enabled ? "bg-accent" : "bg-foreground/15")}>
                      <span className={cn("h-[14px] w-[14px] rounded-full bg-white transition-transform", r.enabled && "translate-x-[12px]")} />
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="pointer-events-none absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-background to-transparent" />
        </div>

        {/* Footer */}
        <div className="flex h-9 items-center justify-between border-t border-border bg-surface px-3 text-[12px] text-muted">
          <span className="tabular-nums">{RULES.length} rules · {enabledCount} active</span>
          <span className="font-mono text-[11px] text-faint">public.policies</span>
        </div>
      </ShowcaseFrame>
    </div>
  );
}

function Sparkline({ bars, bump }: { bars: number[]; bump: boolean }) {
  const max = Math.max(...bars, 1);
  return (
    <span className="inline-flex h-5 items-end gap-[2px]">
      {bars.map((b, i) => {
        const isLast = i === bars.length - 1;
        const h = Math.max(2, (b / max) * 20);
        return (
          <span
            key={i}
            className={cn("w-[5px] rounded-[1px] transition-all duration-300", b > 0 ? "bg-accent/70" : "bg-foreground/[0.08]")}
            style={{ height: bump && isLast ? "20px" : `${h}px` }}
          />
        );
      })}
    </span>
  );
}

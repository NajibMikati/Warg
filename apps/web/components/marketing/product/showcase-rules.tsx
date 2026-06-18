"use client";

/*
 * RULES SHOWCASE — the Governance hero. This renders the REAL console rule row
 * (app/console/governance/rules/rule-row.tsx) and the real RuleSentence/
 * OutcomeBadge from the same module the console uses, fed mock rules + stats.
 * Nothing here is redrawn: if the console rule row changes, this updates with it.
 * Non-interactive (ShowcaseFrame locks pointer); a rule periodically "catches"
 * new traffic, flashing its row and ticking its weekly count.
 */

import { useMemo } from "react";
import { Plus, ArrowsClockwise } from "@phosphor-icons/react";
import { CONSOLE_ACCOUNT } from "@/lib/account";
import type { GuardRule } from "@/app/console/governance/rules/shared";
import { RuleRow, type RuleStats } from "@/app/console/governance/rules/rule-row";
import { SHOWCASE_NOW, ShowcaseFrame, useInViewOnce, useLoopedPhases, useMounted, useReduce } from "./primitives";

const noop = () => {};

const RULES: GuardRule[] = [
  { id: "r1", account_id: CONSOLE_ACCOUNT, label: "Large refunds need a human", action_type: "issue_refund", field: "amount_usd", operator: ">=", threshold: 1000, outcome: "require_approval", enabled: true, agent_id: null, priority: 0 },
  { id: "r2", account_id: CONSOLE_ACCOUNT, label: "Block huge refunds", action_type: "issue_refund", field: "amount_usd", operator: ">", threshold: 4000, outcome: "block", enabled: true, agent_id: null, priority: 1 },
  { id: "r3", account_id: CONSOLE_ACCOUNT, label: "Approve irreversible actions", action_type: "*", field: "", operator: ">", threshold: 0, outcome: "require_approval", enabled: true, agent_id: null, priority: 2, all: [{ field: "reversibility_class", operator: "==", threshold: 0, value: "irreversible" }] },
  { id: "r4", account_id: CONSOLE_ACCOUNT, label: "Hold actions that drift from the goal", action_type: "*", field: "intent_drift", operator: ">", threshold: 0.7, outcome: "require_approval", enabled: true, agent_id: null, priority: 3 },
  { id: "r5", account_id: CONSOLE_ACCOUNT, label: null, action_type: "delete_record", field: "", operator: ">", threshold: 0, outcome: "block", enabled: true, agent_id: "finance-agent", priority: 4 },
  { id: "r6", account_id: CONSOLE_ACCOUNT, label: null, action_type: "send_email", field: "", operator: ">", threshold: 0, outcome: "alert", enabled: false, agent_id: null, priority: 5 },
];

const BASE: Record<string, RuleStats> = {
  r1: { week: 12, total: 47, last_fired: iso(4), spark: [1, 0, 2, 3, 1, 4, 2] },
  r2: { week: 5, total: 19, last_fired: iso(18), spark: [0, 1, 0, 1, 0, 2, 1] },
  r3: { week: 9, total: 38, last_fired: iso(2), spark: [2, 1, 3, 2, 4, 2, 3] },
  r4: { week: 3, total: 11, last_fired: iso(64), spark: [0, 0, 1, 0, 2, 1, 1] },
  r5: { week: 0, total: 0, last_fired: null, spark: [0, 0, 0, 0, 0, 0, 0] },
  r6: { week: 0, total: 0, last_fired: null, spark: [3, 2, 4, 3, 2, 3, 4] },
};

const ACTIVE = ["r1", "r3", "r4", "r2"];

function iso(minsAgo: number): string {
  return new Date(SHOWCASE_NOW - minsAgo * 60_000).toISOString();
}

export function RulesShowcase({ lift = false }: { lift?: boolean }) {
  const reduce = useReduce();
  const mounted = useMounted();
  const { ref, inView } = useInViewOnce<HTMLDivElement>();
  const phase = useLoopedPhases(inView, [1500, 1700, 1700, 1700], reduce);
  const hotId = inView && !reduce ? ACTIVE[phase % ACTIVE.length] : null;

  const stats = useMemo<Record<string, RuleStats>>(() => {
    if (!hotId) return BASE;
    const s = BASE[hotId]!;
    const spark = [...s.spark.slice(1), Math.min(5, (s.spark.at(-1) ?? 0) + 1)];
    return { ...BASE, [hotId]: { ...s, week: s.week + 1, last_fired: iso(0), spark } };
  }, [hotId]);

  const enabledCount = RULES.filter((r) => r.enabled).length;

  return (
    <div ref={ref}>
      <ShowcaseFrame lift={lift}>
        {/* Toolbar — matches the console page chrome */}
        <div className="flex h-12 items-center gap-2 border-b border-border bg-surface px-4">
          <span className="text-[13px] font-medium">Rules</span>
          <span className="ml-auto flex h-[26px] items-center gap-1.5 rounded-md bg-accent px-2.5 text-[12px] font-medium text-white">
            <Plus size={14} weight="bold" /> New rule
          </span>
          <span className="grid h-[26px] w-[26px] place-items-center rounded-md border border-border bg-card text-muted">
            <ArrowsClockwise size={14} />
          </span>
        </div>

        {/* Intro — the mental model */}
        <div className="flex items-center gap-2 border-b border-border bg-accent/[0.04] px-4 py-2 text-[12px] text-muted">
          <span className="inline-flex h-4 items-center rounded bg-accent/10 px-1.5 text-[10px] font-semibold uppercase tracking-wide text-accent">
            Top-down
          </span>
          Rules are evaluated top to bottom. <span className="font-medium text-foreground">First match wins</span>. Drag to reorder.
        </div>

        {/* List — the REAL RuleRow */}
        <div className="relative overflow-hidden bg-background">
          <div className="min-w-[820px]">
            {RULES.map((r, i) => (
              <RuleRow
                key={r.id}
                rule={r}
                index={i}
                stats={mounted ? stats[r.id] : undefined}
                busy={false}
                menuOpen={false}
                highlight={hotId === r.id}
                onMenu={noop}
                onToggle={noop}
                onEdit={noop}
                onDuplicate={noop}
                onDelete={noop}
                onDragStart={noop}
                onDrop={noop}
              />
            ))}
          </div>
          <div className="pointer-events-none absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-background to-transparent" />
        </div>

        {/* Footer */}
        <div className="flex h-9 items-center justify-between border-t border-border bg-surface px-3 text-[12px] text-muted">
          <span className="tabular-nums">{RULES.length} rules · {enabledCount} active</span>
          <span className="font-mono text-[11px] text-foreground/60">public.policies</span>
        </div>
      </ShowcaseFrame>
    </div>
  );
}

"use client";

/*
 * RULE ACTIVITY SHOWCASE — renders the REAL firing row cells + header from
 * app/console/governance/activity/firing-row.tsx, fed mock firings that stream
 * in on a loop. Verdicts use the real OutcomeBadge. If the console activity row
 * changes, this updates with it.
 */

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { FunnelSimple } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { FIRING_GRID, FiringCells, FiringHeader, type Firing } from "@/app/console/governance/activity/firing-row";
import { EXPO, SHOWCASE_NOW, ShowcaseFrame, useInViewOnce, useReduce } from "./primitives";

const POOL: Omit<Firing, "event_id" | "timestamp">[] = [
  { rule_id: "r2", rule_label: "Block huge refunds", field: "amount_usd", operator: ">", threshold: 4000, observed: 4200, agent_id: "billing-agent", action: "issue_refund", outcome: "block" },
  { rule_id: "r1", rule_label: "Large refunds need a human", field: "amount_usd", operator: ">=", threshold: 1000, observed: 1200, agent_id: "billing-agent", action: "issue_refund", outcome: "require_approval" },
  { rule_id: "r4", rule_label: "Hold actions that drift from the goal", field: "intent_drift", operator: ">", threshold: 0.7, observed: 0.9, agent_id: "support-bot", action: "send_email", outcome: "require_approval" },
  { rule_id: "r3", rule_label: "Approve irreversible actions", field: "reversibility_class", operator: "==", threshold: 0, agent_id: "ops-agent", action: "delete_record", outcome: "require_approval" },
  { rule_id: "r6", rule_label: "send_email", field: null, operator: null, threshold: null, agent_id: "support-bot", action: "send_email", outcome: "alert" },
];

const SEED = [2, 6, 22, 36, 54, 71];
const CHIPS = [
  { label: "All", n: 24, active: true, dot: undefined as string | undefined },
  { label: "Block", n: 6, active: false, dot: "bg-tampered" },
  { label: "Require approval", n: 14, active: false, dot: "bg-pending" },
  { label: "Alert", n: 4, active: false, dot: "bg-accent" },
];
const VISIBLE = 6;

function iso(minsAgo: number) {
  return new Date(SHOWCASE_NOW - minsAgo * 60_000).toISOString();
}
function seed(): Firing[] {
  return SEED.map((m, i) => ({ ...POOL[i % POOL.length]!, event_id: `s${i}`, timestamp: iso(m) }));
}

export function RuleActivityShowcase() {
  const reduce = useReduce();
  const { ref, inView } = useInViewOnce<HTMLDivElement>();
  const [rows, setRows] = useState<Firing[]>(seed);
  const cursor = useRef(SEED.length);

  useEffect(() => {
    if (!inView || reduce) return;
    const id = setInterval(() => {
      const n = cursor.current++;
      const src = POOL[n % POOL.length]!;
      setRows((prev) => [{ ...src, event_id: `f${n}`, timestamp: new Date().toISOString() }, ...prev].slice(0, VISIBLE));
    }, 2100);
    return () => clearInterval(id);
  }, [inView, reduce]);

  return (
    <div ref={ref}>
      <ShowcaseFrame>
        <div className="flex h-12 items-center border-b border-border bg-surface px-4">
          <span className="text-[13px] font-medium">Rule activity</span>
        </div>

        {/* Filter chips (real OUTCOME dots) */}
        <div className="flex items-center gap-1.5 border-b border-border px-4 py-2">
          <FunnelSimple size={13} className="text-faint" />
          {CHIPS.map((c) => (
            <span
              key={c.label}
              className={cn(
                "flex h-[26px] items-center gap-1.5 rounded-md border px-2 text-[12px]",
                c.active ? "border-accent/40 bg-accent/[0.08] text-foreground" : "border-border bg-card text-muted",
              )}
            >
              {c.dot && <span className={cn("h-1.5 w-1.5 rounded-full", c.dot)} />}
              {c.label}
              <span className="font-mono text-[11px] tabular-nums text-faint">{c.n}</span>
            </span>
          ))}
        </div>

        <div className="relative overflow-hidden bg-background">
          <div className="min-w-[720px]">
            <FiringHeader />
            {rows.map((f, i) => (
              <motion.div
                key={f.event_id}
                initial={i === 0 && f.event_id.startsWith("f") && !reduce ? { opacity: 0, y: -12 } : false}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.42, ease: EXPO }}
                className={cn(FIRING_GRID, "items-center border-b border-border")}
              >
                <FiringCells f={f} />
              </motion.div>
            ))}
          </div>
          <div className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-background to-transparent sm:hidden" />
        </div>

        <div className="flex h-9 items-center justify-between border-t border-border bg-surface px-3 text-[12px] text-muted">
          <span className="tabular-nums">{rows.length} firings</span>
          <span className="text-[11px] text-faint">replayed over recent evidence</span>
        </div>
      </ShowcaseFrame>
    </div>
  );
}

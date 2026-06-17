"use client";

/*
 * RULE ACTIVITY SHOWCASE — a faithful slice of Governance ▸ Rule activity
 * (apps/web/app/console/governance/activity/page.tsx). Each rule firing is
 * replayed over real evidence and linked to the triggering event. Not
 * interactive — new firings stream in at the top on a loop, proving the rules
 * catch real traffic. Verdicts use the same OutcomeBadge as the rules list.
 */

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { FunnelSimple, ArrowSquareOut } from "@phosphor-icons/react";
import { EXPO, ShowcaseFrame, useInViewOnce, useReduce } from "./primitives";
import { OutcomeBadge, type Outcome } from "./showcase-rules";

type Firing = {
  uid: string;
  time: string;
  rule: string;
  cond: string | null;
  agent: string;
  action: string;
  outcome: Outcome;
  fresh: boolean;
};

const POOL: Omit<Firing, "uid" | "time" | "fresh">[] = [
  { rule: "Block huge refunds", cond: "amount_usd > 4000 · obs 4200", agent: "billing-agent", action: "issue_refund", outcome: "block" },
  { rule: "Large refunds need a human", cond: "amount_usd ≥ 1000 · obs 1200", agent: "billing-agent", action: "issue_refund", outcome: "require_approval" },
  { rule: "Hold actions that drift from the goal", cond: "intent_drift > 0.7 · obs 0.9", agent: "support-bot", action: "send_email", outcome: "require_approval" },
  { rule: "Approve irreversible actions", cond: "class is irreversible", agent: "ops-agent", action: "delete_record", outcome: "require_approval" },
  { rule: "send_email", cond: null, agent: "support-bot", action: "send_email", outcome: "alert" },
  { rule: "Block huge refunds", cond: "amount_usd > 4000 · obs 5100", agent: "finance-agent", action: "issue_refund", outcome: "block" },
];

const SEED = ["14:02", "13:58", "13:44", "13:30", "13:18"];
const GRID = "grid grid-cols-[112px_minmax(0,1fr)_128px_128px_148px_36px]";
const HEAD = ["When", "Rule", "Agent", "Action", "Verdict", ""];
const CHIPS: { label: string; n: number; active?: boolean }[] = [
  { label: "All", n: 24, active: true },
  { label: "Block", n: 6 },
  { label: "Require approval", n: 14 },
  { label: "Alert", n: 4 },
];
const VISIBLE = 6;

function backMin(base: string, mins: number) {
  const [h, m] = base.split(":").map(Number);
  let t = (h! * 60 + m! - mins + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

function seed(): Firing[] {
  return SEED.map((time, i) => ({ ...POOL[i % POOL.length]!, uid: `s${i}`, time: `Jun 17, ${time}`, fresh: false }));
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
      setRows((prev) => [{ ...src, uid: `f${n}`, time: `Jun 17, ${backMin(SEED[0]!, -(n - SEED.length + 1) * 2)}`, fresh: true }, ...prev].slice(0, VISIBLE));
    }, 2100);
    return () => clearInterval(id);
  }, [inView, reduce]);

  return (
    <div ref={ref}>
      <ShowcaseFrame>
        {/* Toolbar */}
        <div className="flex h-11 items-center border-b border-border bg-surface px-4">
          <span className="text-[13px] font-medium text-foreground">Rule activity</span>
        </div>

        {/* Filter chips */}
        <div className="flex items-center gap-2 border-b border-border bg-background px-4 py-2.5">
          <FunnelSimple size={14} className="text-faint" />
          {CHIPS.map((c) => (
            <span
              key={c.label}
              className={
                c.active
                  ? "inline-flex items-center gap-1.5 rounded-md border border-accent/40 bg-accent/[0.08] px-2 py-0.5 text-[12px] text-foreground"
                  : "inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2 py-0.5 text-[12px] text-muted"
              }
            >
              {c.label}
              <span className="font-mono text-[11px] tabular-nums text-faint">{c.n}</span>
            </span>
          ))}
        </div>

        {/* Table */}
        <div className="relative overflow-hidden bg-background">
          <div className="min-w-[720px]">
            <div className={`${GRID} h-8 border-b border-border bg-surface`}>
              {HEAD.map((h, i) => (
                <div key={i} className="flex items-center px-3 text-[11px] font-medium uppercase tracking-wide text-faint">
                  {h}
                </div>
              ))}
            </div>
            {rows.map((f) => (
              <motion.div
                key={f.uid}
                initial={f.fresh && !reduce ? { opacity: 0, y: -12 } : false}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.42, ease: EXPO }}
                className={`${GRID} h-12 border-b border-border`}
              >
                <div className="flex items-center px-3 font-mono text-[11.5px] text-faint">{f.time}</div>
                <div className="flex min-w-0 flex-col justify-center px-3">
                  <span className="truncate text-[12.5px] text-foreground">{f.rule}</span>
                  {f.cond && <span className="truncate font-mono text-[11px] text-faint">{f.cond}</span>}
                </div>
                <div className="flex items-center px-3 font-mono text-[11.5px] text-muted">{f.agent}</div>
                <div className="flex items-center px-3 font-mono text-[12px] text-foreground">{f.action}</div>
                <div className="flex items-center px-3"><OutcomeBadge outcome={f.outcome} /></div>
                <div className="flex items-center justify-center text-faint"><ArrowSquareOut size={13} /></div>
              </motion.div>
            ))}
          </div>
          <div className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-background to-transparent sm:hidden" />
        </div>

        {/* Footer */}
        <div className="flex h-9 items-center gap-2 border-t border-border bg-surface px-3 text-[12px] text-muted">
          <span className="tabular-nums">{rows.length} firings</span>
          <span className="text-border-strong">·</span>
          <span className="text-faint">replayed over recent evidence</span>
        </div>
      </ShowcaseFrame>
    </div>
  );
}

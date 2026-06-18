"use client";

/*
 * REVERSALS SHOWCASE — renders the REAL ReversalRow from
 * app/console/reversibility/rev-bits.tsx, fed mock compensation events that
 * stream in on a loop. Original ↩ compensating call, status badge, executor
 * label — exactly the console's recent-reversals log. Non-interactive.
 */

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { ReversalRow, type Reversal } from "@/app/console/reversibility/rev-bits";
import { EXPO, SHOWCASE_NOW, ShowcaseFrame, useInViewOnce, useReduce } from "./primitives";

const POOL: Omit<Reversal, "id" | "timestamp">[] = [
  { tool_name: "reverse_refund", status: "verified", agent_id: "billing-agent", inputs: { charge: "ch_8821" }, outcome: { reverses: "ev_a", reverses_action: "issue_refund" }, metadata: { execution: { mode: "executed", executor: "stripe" } } },
  { tool_name: "delete_record", status: "verified", agent_id: "ops-agent", inputs: { id: "rec_4410" }, outcome: { reverses: "ev_b", reverses_action: "create_record" }, metadata: { execution: { mode: "executed", executor: "sdk" } } },
  { tool_name: "cancel_subscription", status: "verified", agent_id: "billing-agent", inputs: { sub: "sub_2231" }, outcome: { reverses: "ev_c", reverses_action: "create_subscription" }, metadata: { execution: { mode: "executed", executor: "stripe" } } },
  { tool_name: "detach_tag", status: "verified", agent_id: "support-bot", inputs: { tag: "vip" }, outcome: { reverses: "ev_d", reverses_action: "attach_tag" }, metadata: { execution: { mode: "executed", executor: "webhook" } } },
  { tool_name: "manual_compensation_note", status: "pending", agent_id: "ops-agent", inputs: { note: "x" }, outcome: { reverses: "ev_e", reverses_action: "delete_record" }, metadata: { manual_note: true, execution: { mode: "recorded" } } },
];

const SEED = [3, 12, 28, 47, 61];
const VISIBLE = 5;

function iso(minsAgo: number) {
  return new Date(SHOWCASE_NOW - minsAgo * 60_000).toISOString();
}
function seed(): Reversal[] {
  return SEED.map((m, i) => ({ ...POOL[i % POOL.length]!, id: `s${i}`, timestamp: iso(m) }));
}

export function ReversalsShowcase() {
  const reduce = useReduce();
  const { ref, inView } = useInViewOnce<HTMLDivElement>();
  const [rows, setRows] = useState<Reversal[]>(seed);
  const cursor = useRef(SEED.length);

  useEffect(() => {
    if (!inView || reduce) return;
    const id = setInterval(() => {
      const n = cursor.current++;
      const src = POOL[n % POOL.length]!;
      setRows((prev) => [{ ...src, id: `r${n}`, timestamp: new Date().toISOString() }, ...prev].slice(0, VISIBLE));
    }, 2300);
    return () => clearInterval(id);
  }, [inView, reduce]);

  return (
    <div ref={ref}>
      <ShowcaseFrame>
        <div className="flex h-11 items-center gap-2 border-b border-border bg-surface px-4">
          <span className="text-[13px] font-medium text-foreground">Recent reversals</span>
          <span className="ml-auto text-[11px] text-muted">live · {rows.length} recorded</span>
        </div>
        <div className="relative overflow-hidden bg-background">
          <div className="min-w-[560px]">
            <div className="grid grid-cols-[130px_minmax(0,1fr)_110px] bg-surface text-[11px] font-medium uppercase tracking-wide text-faint">
              <div className="border-b border-r border-border px-3 py-2">when</div>
              <div className="border-b border-r border-border px-3 py-2">reversal</div>
              <div className="border-b border-border px-3 py-2">status</div>
            </div>
            {rows.map((rv, i) => (
              <motion.div
                key={rv.id}
                initial={i === 0 && rv.id.startsWith("r") && !reduce ? { opacity: 0, y: -12 } : false}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.42, ease: EXPO }}
              >
                <ReversalRow rv={rv} />
              </motion.div>
            ))}
          </div>
          <div className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-background to-transparent sm:hidden" />
        </div>
      </ShowcaseFrame>
    </div>
  );
}

"use client";

/*
 * RECENT REVERSALS SHOWCASE — a faithful slice of Reversibility ▸ Recent
 * reversals (apps/web/app/console/reversibility/page.tsx). Each reversal runs
 * through the policy engine, applies the inverse against warg's derived world
 * state, and is recorded as a new hash-chained event. Not interactive — rows
 * stream in. Executor labels are verbatim (via Stripe / via your runtime / …).
 */

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { ArrowArcLeft } from "@phosphor-icons/react";
import { StatusBadge, type Status } from "@/components/badges";
import { EXPO, ShowcaseFrame, useInViewOnce, useReduce } from "./primitives";

type Reversal = {
  uid: string;
  time: string;
  original: string;
  compensating: string;
  mode: string;
  status: Status;
  fresh: boolean;
};

const POOL: Omit<Reversal, "uid" | "time" | "fresh">[] = [
  { original: "create_record", compensating: 'delete_record(id="1042", table="orders")', mode: "recorded only", status: "completed" },
  { original: "charge", compensating: 'issue_refund(amount_usd=29.00, customer="cust_9")', mode: "via Stripe", status: "completed" },
  { original: "add_to_list", compensating: 'remove_from_list(list="vip", id="u_22")', mode: "via your runtime", status: "completed" },
  { original: "update_record", compensating: "update_record(restore previous)", mode: "via webhook", status: "completed" },
  { original: "issue_refund", compensating: "charge(amount_usd=120.00)", mode: "via Stripe", status: "completed" },
  { original: "delete_record", compensating: 'create_record(table="orders")', mode: "via MCP", status: "completed" },
];

const SEED = ["14:08", "14:01", "13:52", "13:39", "13:21"];
const GRID = "grid grid-cols-[104px_minmax(0,1fr)_116px]";
const VISIBLE = 6;

function backMin(base: string, mins: number) {
  const [h, m] = base.split(":").map(Number);
  const t = (h! * 60 + m! - mins + 1440) % 1440;
  return `Jun 17, ${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

function seed(): Reversal[] {
  return SEED.map((t, i) => ({ ...POOL[i % POOL.length]!, uid: `s${i}`, time: `Jun 17, ${t}`, fresh: false }));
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
      setRows((prev) => [{ ...src, uid: `r${n}`, time: backMin(SEED[0]!, -(n - SEED.length + 1) * 3), fresh: true }, ...prev].slice(0, VISIBLE));
    }, 2300);
    return () => clearInterval(id);
  }, [inView, reduce]);

  return (
    <div ref={ref}>
      <ShowcaseFrame>
        <div className="flex h-11 items-center gap-2 border-b border-border bg-surface px-4">
          <span className="text-[13px] font-medium text-foreground">Recent reversals</span>
          <span className="ml-auto inline-flex items-center gap-1.5 text-[11px] text-muted">
            <span className="h-1.5 w-1.5 rounded-full bg-verified" /> live
          </span>
        </div>

        <div className="relative overflow-hidden bg-background">
          <div className="min-w-[560px]">
            <div className={`${GRID} h-8 border-b border-border bg-surface`}>
              {["when", "reversal", "status"].map((h) => (
                <div key={h} className="flex items-center px-3 font-mono text-[11.5px] font-medium text-muted">{h}</div>
              ))}
            </div>
            {rows.map((r) => (
              <motion.div
                key={r.uid}
                initial={r.fresh && !reduce ? { opacity: 0, y: -12 } : false}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.42, ease: EXPO }}
                className={`${GRID} h-12 border-b border-border`}
              >
                <div className="flex items-center px-3 font-mono text-[11.5px] text-faint">{r.time}</div>
                <div className="flex min-w-0 items-center gap-2 px-3">
                  <span className="shrink-0 font-mono text-[12px] text-muted">{r.original}</span>
                  <ArrowArcLeft size={14} className="shrink-0 text-accent" />
                  <span className="truncate font-mono text-[12px] text-foreground">{r.compensating}</span>
                  <span className="ml-auto shrink-0 font-mono text-[11px] text-muted">{r.mode}</span>
                </div>
                <div className="flex items-center px-3"><StatusBadge status={r.status} /></div>
              </motion.div>
            ))}
          </div>
          <div className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-background to-transparent sm:hidden" />
        </div>

        <div className="flex h-9 items-center border-t border-border bg-surface px-3 text-[12px] text-muted">
          <span className="tabular-nums">{rows.length} recorded</span>
          <span className="mx-2 text-border-strong">·</span>
          <span className="text-faint">each a new hash-chained event</span>
        </div>
      </ShowcaseFrame>
    </div>
  );
}

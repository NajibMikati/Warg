"use client";

/*
 * ACTIVITY SHOWCASE — the Monitor hero visual.
 *
 * A faithful slice of the console Events table (apps/web/app/console/events-view
 * .tsx): same Studio-grid chrome (row-number gutter, "key / type" column heads),
 * the same StatusBadge + IntegrityBadge primitives, the same fmtTime / fmtUsd /
 * fmtTokens formatters. It is not interactive — it streams new events in at the
 * top on a loop, and each fresh row's integrity badge flips checking → Verified
 * as the chain is (re)computed, exactly like the live console.
 */

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  MagnifyingGlass,
  ArrowsClockwise,
  DownloadSimple,
  ShieldCheck,
} from "@phosphor-icons/react";
import { StatusBadge, IntegrityBadge, type Status } from "@/components/badges";
import { fmtUsd, fmtTokens } from "@/lib/cost";
import { EXPO, ShowcaseFrame, useInViewOnce, useReduce } from "./primitives";

/* Studio-grid columns: gutter · time · agent · action · summary · cost · status
 * · verified. Mostly fixed (like the real console) so headers never truncate;
 * summary flexes. Clips with a right fade on narrow screens (it is a static
 * visual, so cropping reads as "more data"). */
const GRID =
  "grid grid-cols-[40px_148px_132px_132px_minmax(0,1fr)_124px_96px_120px]";

const HEAD: [string, string][] = [
  ["timestamp", "timestamptz"],
  ["agent_id", "text"],
  ["action_type", "text"],
  ["summary", "text"],
  ["cost", "usd"],
  ["status", "text"],
  ["verified", "computed"],
];

type Row = {
  uid: string;
  time: string;
  agent: string;
  action: string;
  summary: string;
  cost: { usd: number; tokens: number } | null;
  status: Status;
  fresh: boolean;
  /** null while "checking…", then resolves true (Verified). */
  valid: boolean | null;
};

/* Realistic event pool, drawn round-robin into the stream. */
const POOL: Omit<Row, "uid" | "time" | "fresh" | "valid">[] = [
  { agent: "billing-agent", action: "tool_call", summary: "issue_refund(order=#4471, amount_usd=120)", cost: null, status: "completed" },
  { agent: "support-bot", action: "llm_completion", summary: "draft reply to ticket t_2291", cost: { usd: 0.0042, tokens: 1840 }, status: "completed" },
  { agent: "ops-agent", action: "tool_call", summary: "update_record(table=orders, id=ord_77c1)", cost: null, status: "completed" },
  { agent: "billing-agent", action: "tool_call", summary: "issue_refund(order=#1188, amount_usd=4200)", cost: null, status: "blocked" },
  { agent: "data-sync", action: "tool_call", summary: "bulk_update(rows=312)", cost: null, status: "completed" },
  { agent: "research-agent", action: "llm_completion", summary: "summarize competitor pricing", cost: { usd: 0.0118, tokens: 5120 }, status: "completed" },
  { agent: "support-bot", action: "tool_call", summary: "send_email(to=c••••@acme.io)", cost: null, status: "completed" },
  { agent: "ops-agent", action: "tool_call", summary: "delete_record(id=rec_8f2a)", cost: null, status: "pending" },
  { agent: "billing-agent", action: "llm_completion", summary: "classify dispute reason", cost: { usd: 0.0036, tokens: 1490 }, status: "completed" },
  { agent: "data-sync", action: "tool_call", summary: "charge(card=•••• 4242, amount_usd=49)", cost: null, status: "failed" },
];

const SEED_TIMES = ["14:03:11", "14:03:04", "14:02:58", "14:02:41", "14:02:29", "14:02:11", "14:01:52", "14:01:33"];

function clockBack(base: string, secsBack: number): string {
  const [h, m, s] = base.split(":").map(Number);
  let t = (h! * 3600 + m! * 60 + s! - secsBack + 86400) % 86400;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(Math.floor(t / 3600))}:${p(Math.floor(t / 60) % 60)}:${p(t % 60)}`;
}

const VISIBLE = 8;

function seedRows(): Row[] {
  return SEED_TIMES.map((time, i) => {
    const src = POOL[i % POOL.length]!;
    return { ...src, uid: `seed-${i}`, time, fresh: false, valid: true };
  });
}

export function ActivityShowcase({ lift = false }: { lift?: boolean }) {
  const reduce = useReduce();
  const { ref, inView } = useInViewOnce<HTMLDivElement>();
  const [rows, setRows] = useState<Row[]>(seedRows);
  const cursor = useRef(SEED_TIMES.length);

  // Stream a new event in at the top every ~1.7s while on screen.
  useEffect(() => {
    if (!inView || reduce) return;
    let resolveTimer: ReturnType<typeof setTimeout>;
    const push = () => {
      const n = cursor.current++;
      const src = POOL[n % POOL.length]!;
      const uid = `s-${n}`;
      const fresh: Row = {
        ...src,
        uid,
        time: clockBack(SEED_TIMES[0]!, -(n - SEED_TIMES.length + 1) * 7),
        fresh: true,
        valid: null, // enters as "checking…"
      };
      setRows((prev) => [fresh, ...prev].slice(0, VISIBLE));
      // Recompute resolves the integrity badge a beat later.
      resolveTimer = setTimeout(() => {
        setRows((prev) => prev.map((r) => (r.uid === uid ? { ...r, valid: true } : r)));
      }, 620);
    };
    const interval = setInterval(push, 1700);
    return () => {
      clearInterval(interval);
      clearTimeout(resolveTimer);
    };
  }, [inView, reduce]);

  return (
    <div ref={ref}>
      <ShowcaseFrame lift={lift}>
        {/* Toolbar */}
        <div className="flex h-11 items-center gap-2 border-b border-border bg-surface px-3">
          <div className="flex h-[26px] items-center rounded-md border border-border bg-card p-0.5">
            <span className="h-full rounded-[4px] bg-accent/[0.1] px-2.5 text-[12px] font-medium leading-[22px] text-accent">
              All events
            </span>
            <span className="px-2.5 text-[12px] leading-[22px] text-muted">By run</span>
          </div>
          <span className="h-4 w-px bg-border" />
          <div className="relative hidden min-w-[180px] max-w-[300px] flex-1 items-center sm:flex">
            <MagnifyingGlass size={13} className="absolute left-2.5 text-muted" />
            <div className="h-[26px] w-full rounded-md border border-border bg-card pl-8 pr-2 text-[12.5px] leading-[24px] text-faint">
              Search agent, action, authority…
            </div>
          </div>
          <span className="ml-auto inline-flex h-[26px] items-center gap-1.5 rounded-md border border-border bg-card px-2.5 text-[12px] text-muted">
            <DownloadSimple size={13} /> Export
          </span>
          <span className="grid h-[26px] w-[26px] place-items-center rounded-md border border-border bg-card text-muted">
            <ArrowsClockwise size={14} />
          </span>
        </div>

        {/* Grid body */}
        <div className="relative overflow-hidden bg-background">
          <div className="min-w-[900px]">
            {/* Column header */}
            <div className={`${GRID} h-9 bg-surface`}>
              <div className="border-b border-r border-border" />
              {HEAD.map(([k, t]) => (
                <div
                  key={k}
                  className="flex items-center gap-1.5 border-b border-r border-border px-3 last:border-r-0"
                >
                  <span className="truncate font-mono text-[12px] font-medium text-foreground">{k}</span>
                  <span className="truncate text-[11px] lowercase text-faint">{t}</span>
                </div>
              ))}
            </div>

            {/* Rows */}
            {rows.map((e, i) => (
              <motion.div
                key={e.uid}
                initial={e.fresh && !reduce ? { opacity: 0, y: -14 } : false}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.42, ease: EXPO }}
                className={`${GRID} h-10`}
              >
                <div className="flex items-center justify-center border-b border-r border-border text-[11px] tabular-nums text-faint">
                  {i + 1}
                </div>
                <div className="flex items-center border-b border-r border-border px-3">
                  <span className="font-mono text-[12px] text-faint">{e.time}</span>
                </div>
                <div className="flex items-center overflow-hidden border-b border-r border-border px-3">
                  <span className="truncate font-mono text-[12px] text-secondary">{e.agent}</span>
                </div>
                <div className="flex items-center overflow-hidden border-b border-r border-border px-3">
                  <span className="truncate font-mono text-[12px] text-secondary">{e.action}</span>
                </div>
                <div className="flex items-center overflow-hidden border-b border-r border-border px-3">
                  <span className="truncate text-[13px] text-muted">{e.summary}</span>
                </div>
                <div className="flex items-center overflow-hidden border-b border-r border-border px-3">
                  {e.cost ? (
                    <span className="flex items-baseline gap-1.5 truncate">
                      <span className="font-mono text-[12px] tabular-nums text-foreground">{fmtUsd(e.cost.usd)}</span>
                      <span className="font-mono text-[11px] tabular-nums text-faint">{fmtTokens(e.cost.tokens)}</span>
                    </span>
                  ) : (
                    <span className="font-mono text-[12px] text-faint">—</span>
                  )}
                </div>
                <div className="flex items-center border-b border-r border-border px-3">
                  <StatusBadge status={e.status} />
                </div>
                <div className="flex items-center border-b border-border px-3">
                  <IntegrityBadge valid={e.valid} />
                </div>
              </motion.div>
            ))}
          </div>
          {/* Right-edge crop hint — the feed bleeds off, reading as "more data". */}
          <div className="pointer-events-none absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-background to-transparent" />
        </div>

        {/* Footer status bar */}
        <div className="flex h-9 items-center justify-between border-t border-border bg-surface px-3 text-[12px] text-muted">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-verified" />
              Live
            </span>
            <span className="text-border-strong">·</span>
            <span className="hidden font-mono text-[11px] text-faint sm:inline">public.events</span>
            <span className="hidden text-border-strong sm:inline">·</span>
            <span className="tabular-nums">4,471 events</span>
          </div>
          <span className="inline-flex items-center gap-1.5 font-medium text-verified">
            <ShieldCheck size={14} weight="fill" />
            All events verified
          </span>
        </div>
      </ShowcaseFrame>
    </div>
  );
}

"use client";

/*
 * ACTIVITY SHOWCASE — the Monitor hero. Renders the REAL events table from
 * app/console/events-table.tsx (EventsHeader + EventCells), the same component
 * the console Events grid uses, fed mock AgentEvents that stream in on a loop.
 * Each fresh row's integrity badge flips checking → Verified, exactly like the
 * live console. Non-interactive.
 */

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { MagnifyingGlass, ArrowsClockwise, DownloadSimple, ShieldCheck } from "@phosphor-icons/react";
import { EVENTS_GRID, EventsHeader, EventCells } from "@/app/console/events-table";
import type { AgentEvent } from "@/app/console/types";
import type { Status } from "@/components/badges";
import { EXPO, SHOWCASE_NOW, ShowcaseFrame, useInViewOnce, useReduce } from "./primitives";

type Spec = {
  agent: string;
  action_type: "tool_call" | "llm_completion";
  tool_name: string | null;
  inputs: Record<string, unknown>;
  reasoning: string | null;
  outcome: Record<string, unknown>;
  status: Status;
};

const POOL: Spec[] = [
  { agent: "billing-agent", action_type: "tool_call", tool_name: "issue_refund", inputs: { order: "#4471", amount_usd: 120 }, reasoning: null, outcome: {}, status: "completed" },
  { agent: "support-bot", action_type: "llm_completion", tool_name: "gpt-4o", inputs: { model: "gpt-4o" }, reasoning: "draft reply to ticket t_2291", outcome: { usage: { input_tokens: 1200, output_tokens: 640 } }, status: "completed" },
  { agent: "ops-agent", action_type: "tool_call", tool_name: "update_record", inputs: { table: "orders", id: "ord_77c1" }, reasoning: null, outcome: {}, status: "completed" },
  { agent: "billing-agent", action_type: "tool_call", tool_name: "issue_refund", inputs: { order: "#1188", amount_usd: 4200 }, reasoning: null, outcome: {}, status: "blocked" },
  { agent: "data-sync", action_type: "tool_call", tool_name: "bulk_update", inputs: { rows: 312 }, reasoning: null, outcome: {}, status: "completed" },
  { agent: "research-agent", action_type: "llm_completion", tool_name: "claude-3-5-sonnet", inputs: { model: "claude-3-5-sonnet" }, reasoning: "summarize competitor pricing", outcome: { usage: { input_tokens: 3800, output_tokens: 1320 } }, status: "completed" },
  { agent: "support-bot", action_type: "tool_call", tool_name: "send_email", inputs: { to: "c••••@acme.io" }, reasoning: null, outcome: {}, status: "completed" },
  { agent: "ops-agent", action_type: "tool_call", tool_name: "delete_record", inputs: { id: "rec_8f2a" }, reasoning: null, outcome: {}, status: "pending" },
  { agent: "billing-agent", action_type: "llm_completion", tool_name: "gpt-4o-mini", inputs: { model: "gpt-4o-mini" }, reasoning: "classify dispute reason", outcome: { usage: { input_tokens: 980, output_tokens: 320 } }, status: "completed" },
  { agent: "data-sync", action_type: "tool_call", tool_name: "charge", inputs: { card: "•••• 4242", amount_usd: 49 }, reasoning: null, outcome: {}, status: "failed" },
];

const VISIBLE = 8;

function makeEvent(spec: Spec, n: number, tsMs: number): AgentEvent {
  return {
    id: `ev_${n}`,
    timestamp: new Date(tsMs).toISOString(),
    agent_id: spec.agent,
    session_id: `sess_${spec.agent}`,
    action_type: spec.action_type,
    tool_name: spec.tool_name,
    inputs: spec.inputs,
    reasoning: spec.reasoning,
    authority: "policy",
    outcome: spec.outcome,
    status: spec.status,
    metadata: {},
    prev_hash: "0".repeat(64),
    hash: "f".repeat(64),
  };
}

type Row = { e: AgentEvent; fresh: boolean; valid: boolean | null };

function seedRows(): Row[] {
  // Seed timestamps are anchored to the fixed SHOWCASE_NOW so the server and the
  // first client render match (no hydration drift). Streamed rows below use the
  // real clock, so they stagger naturally once the demo is running.
  return Array.from({ length: VISIBLE }, (_, i) => ({
    e: makeEvent(POOL[i % POOL.length]!, i, SHOWCASE_NOW - (7 + i * 11) * 1000),
    fresh: false,
    valid: true,
  }));
}

export function ActivityShowcase({ lift = false }: { lift?: boolean }) {
  const reduce = useReduce();
  const { ref, inView } = useInViewOnce<HTMLDivElement>();
  const [rows, setRows] = useState<Row[]>(seedRows);
  const cursor = useRef(VISIBLE);

  useEffect(() => {
    if (!inView || reduce) return;
    let resolveTimer: ReturnType<typeof setTimeout>;
    const push = () => {
      const n = cursor.current++;
      const e = makeEvent(POOL[n % POOL.length]!, n, Date.now());
      setRows((prev) => [{ e, fresh: true, valid: null }, ...prev].slice(0, VISIBLE));
      resolveTimer = setTimeout(() => {
        setRows((prev) => prev.map((r) => (r.e.id === e.id ? { ...r, valid: true } : r)));
      }, 620);
    };
    const interval = setInterval(push, 1800);
    return () => {
      clearInterval(interval);
      clearTimeout(resolveTimer);
    };
  }, [inView, reduce]);

  return (
    <div ref={ref}>
      <ShowcaseFrame lift={lift}>
        {/* Toolbar */}
        <div className="flex h-12 items-center gap-2 border-b border-border bg-surface px-3">
          <div className="flex h-[26px] items-center rounded-md border border-border bg-card p-0.5">
            <span className="h-full rounded-[4px] bg-accent/[0.1] px-2.5 text-[12px] font-medium leading-[22px] text-accent">All events</span>
            <span className="px-2.5 text-[12px] leading-[22px] text-muted">By run</span>
          </div>
          <span className="h-4 w-px bg-border" />
          <div className="relative hidden min-w-[180px] max-w-[300px] flex-1 items-center sm:flex">
            <MagnifyingGlass size={13} className="absolute left-2.5 text-muted" />
            <div className="h-[26px] w-full rounded-md border border-border bg-card pl-8 pr-2 text-[12.5px] leading-[24px] text-faint">Search agent, action, authority…</div>
          </div>
          <span className="ml-auto inline-flex h-[26px] items-center gap-1.5 rounded-md border border-border bg-card px-2.5 text-[12px] text-muted">
            <DownloadSimple size={13} /> Export
          </span>
          <span className="grid h-[26px] w-[26px] place-items-center rounded-md border border-border bg-card text-muted">
            <ArrowsClockwise size={14} />
          </span>
        </div>

        {/* Grid body — the REAL events table */}
        <div className="relative overflow-hidden bg-background">
          <div className="min-w-[1040px]">
            <EventsHeader />
            {rows.map((r, i) => (
              <motion.div
                key={r.e.id}
                initial={r.fresh && !reduce ? { opacity: 0, y: -14 } : false}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.42, ease: EXPO }}
                className={`${EVENTS_GRID} h-10`}
              >
                <EventCells e={r.e} integrity={r.valid} index={i + 1} />
              </motion.div>
            ))}
          </div>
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

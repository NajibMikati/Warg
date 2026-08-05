"use client";

/*
 * ACTIVITY SHOWCASE - the Monitor hero. Renders the REAL events table from
 * app/console/events-table.tsx (EventsHeader + EventCells), the same component
 * the console Events grid uses, fed mock AgentEvents that stream in on a loop.
 * Each fresh row's integrity badge flips checking → Verified, exactly like the
 * live console. Non-interactive.
 */

import { MagnifyingGlass, ArrowsClockwise, DownloadSimple, ShieldCheck } from "@phosphor-icons/react";
import { EVENTS_GRID, EventsHeader, EventCells, eventCell } from "@/app/console/events-table";
import type { AgentEvent } from "@/app/console/types";
import type { Status } from "@/components/badges";
import { SHOWCASE_NOW, ShowcaseFrame, ShowcaseScroll, StreamConveyor, useInViewOnce, useReduce } from "./primitives";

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
const VISIBLE_LANDING = 6;

/* Landing: the SAME console cells (eventCell renderers, same formatters and
 * badges) on a narrower column set, so the table fits a constrained demo frame
 * without cropping the verified column. */
const LANDING_GRID = "grid grid-cols-[32px_150px_130px_minmax(0,1fr)_116px]";
const LANDING_COLS = ["timestamp", "agent_id", "summary", "verified"] as const;

function LandingHeader() {
  return (
    <div className={`${LANDING_GRID} h-9 bg-surface`}>
      <div className="border-b border-r border-border" />
      {LANDING_COLS.map((k) => (
        <div key={k} className="flex items-center border-b border-r border-border px-2.5 last:border-r-0">
          <span className="truncate font-mono text-[12px] font-medium text-foreground">{k}</span>
        </div>
      ))}
    </div>
  );
}

function LandingCells({ e, integrity, index }: { e: AgentEvent; integrity: boolean | null; index: number }) {
  return (
    <>
      <div className="flex items-center justify-center border-b border-r border-border text-[11px] tabular-nums text-faint">
        {index}
      </div>
      {LANDING_COLS.map((k) => (
        <div key={k} className="flex items-center overflow-hidden border-b border-r border-border px-2.5 last:border-r-0">
          {eventCell(e, k, integrity)}
        </div>
      ))}
    </>
  );
}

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

// Seed timestamps are anchored to the fixed SHOWCASE_NOW so the server and the
// first client render match (no hydration drift). Streamed rows use the real
// clock, so they stagger naturally once the demo is running.
const SEED: AgentEvent[] = Array.from({ length: VISIBLE }, (_, i) =>
  makeEvent(POOL[i % POOL.length]!, i, SHOWCASE_NOW - (7 + i * 11) * 1000),
);

export function ActivityShowcase({ lift = false, landing = false }: { lift?: boolean; landing?: boolean }) {
  const reduce = useReduce();
  const { ref, inView } = useInViewOnce<HTMLDivElement>();
  const visible = landing ? VISIBLE_LANDING : VISIBLE;

  return (
    <div ref={ref}>
      <ShowcaseFrame lift={lift} landing={landing}>
        {/* Toolbar */}
        <div className="flex h-11 items-center gap-2 border-b border-border bg-surface px-3">
          <div className="flex h-[26px] items-center rounded-md border border-border bg-card p-0.5">
            <span
              className={
                landing
                  ? "h-full rounded-[4px] bg-foreground/[0.06] px-2.5 text-[12px] font-medium leading-[22px] text-foreground"
                  : "h-full rounded-[4px] bg-accent/[0.1] px-2.5 text-[12px] font-medium leading-[22px] text-accent"
              }
            >
              All events
            </span>
            <span className="px-2.5 text-[12px] leading-[22px] text-muted">By run</span>
          </div>
          {!landing && (
            <>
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
            </>
          )}
        </div>

        {/* Grid body, the REAL events table. Rows stream in via a transform-only
         * conveyor inside a fixed-height clip, so the feed never changes size.
         * Landing uses the same cells on a narrower column set so nothing crops. */}
        {landing ? (
          <div>
            <LandingHeader />
            <StreamConveyor
              seed={SEED.slice(0, visible)}
              produce={(n) => makeEvent(POOL[n % POOL.length]!, n, Date.now())}
              idOf={(e) => e.id}
              visible={visible}
              active={inView && !reduce}
              intervalMs={2400}
              slideMs={520}
              renderRow={(e, { settled, index }) => (
                <div
                  className={`${LANDING_GRID} h-10 transition-[background-color] duration-500 ease-out ${!settled ? "bg-verified/[0.06]" : ""}`}
                >
                  <LandingCells e={e} integrity={settled ? true : null} index={index} />
                </div>
              )}
            />
          </div>
        ) : (
          <ShowcaseScroll minWidth="960px">
            <div>
              <EventsHeader />
              <StreamConveyor
                seed={SEED.slice(0, visible)}
                produce={(n) => makeEvent(POOL[n % POOL.length]!, n, Date.now())}
                idOf={(e) => e.id}
                visible={visible}
                active={inView && !reduce}
                intervalMs={1800}
                slideMs={460}
                renderRow={(e, { settled, index }) => (
                  <div
                    className={`${EVENTS_GRID} h-10 transition-[background-color] duration-500 ease-out ${!settled ? "bg-verified/[0.06]" : ""}`}
                  >
                    <EventCells e={e} integrity={settled ? true : null} index={index} />
                  </div>
                )}
              />
            </div>
          </ShowcaseScroll>
        )}

        {/* Footer status bar */}
        <div className="flex h-9 items-center justify-between border-t border-border bg-surface px-3 text-[12px] text-muted">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-verified" />
              Live
            </span>
            {!landing && (
              <>
                <span className="text-border-strong">·</span>
                <span className="hidden font-mono text-[11px] text-faint sm:inline">public.events</span>
              </>
            )}
            <span className="text-border-strong">·</span>
            <span className="tabular-nums">4,471 events</span>
          </div>
          <span className="inline-flex items-center gap-1.5 font-medium text-verified">
            <ShieldCheck size={14} weight="fill" />
            {landing ? "Verified" : "All events verified"}
          </span>
        </div>
      </ShowcaseFrame>
    </div>
  );
}

"use client";

/*
 * RUNS SHOWCASE — the Monitor "a run is a session" surface. A faithful slice of
 * the console Runs list (app/console/monitor/runs): the same RUNS_GRID columns,
 * JetBrains Mono data, IntegrityBadge, and 40px rows, fed mock RunSummary rows.
 * One run's integrity resolves checking → verified on a loop. Non-interactive.
 */

import { useMemo } from "react";
import { CaretRight, Path, ShieldCheck, ShieldWarning } from "@phosphor-icons/react";
import { IntegrityBadge } from "@/components/badges";
import { fmtTime, fmtDuration } from "@/lib/event-format";
import { fmtUsd } from "@/lib/cost";
import { cn } from "@/lib/utils";
import type { RunStatus, RunSummary } from "@/lib/run";
import { SHOWCASE_NOW, ShowcaseFrame, ShowcaseScroll, useInViewOnce, useLoopedPhases, useReduce } from "./primitives";

const RUNS_GRID =
  "grid grid-cols-[44px_minmax(140px,1.2fr)_172px_84px_88px_92px_84px_96px_132px_104px]";
const COLS = [
  "agent_id",
  "started",
  "duration",
  "actions",
  "approvals",
  "undos",
  "cost",
  "integrity",
  "status",
];

function iso(secsAgo: number) {
  return new Date(SHOWCASE_NOW - secsAgo * 1000).toISOString();
}

/* Mock runs in the exact RunSummary shape. */
const BASE: RunSummary[] = [
  { id: "sess_a91", key: "s:sess_a91", agent_id: "billing-agent", by_session: true, started_at: iso(95), ended_at: iso(7), status: "active", event_count: 24, action_count: 9, approval_count: 1, undo_count: 0, blocked: 0, failed: 0, cost_usd: 0.142, intent: null, integrity: { state: "intact", total: 24 } },
  { id: "sess_77c", key: "s:sess_77c", agent_id: "support-bot", by_session: true, started_at: iso(640), ended_at: iso(120), status: "completed", event_count: 51, action_count: 18, approval_count: 0, undo_count: 0, blocked: 0, failed: 0, cost_usd: 0.318, intent: null, integrity: { state: "intact", total: 51 } },
  { id: "sess_4d2", key: "s:sess_4d2", agent_id: "ops-agent", by_session: true, started_at: iso(1320), ended_at: iso(900), status: "completed", event_count: 12, action_count: 5, approval_count: 1, undo_count: 1, blocked: 0, failed: 0, cost_usd: 0.041, intent: null, integrity: { state: "intact", total: 12 } },
  { id: "sess_18f", key: "s:sess_18f", agent_id: "data-sync", by_session: true, started_at: iso(3600), ended_at: iso(3100), status: "failed", event_count: 8, action_count: 4, approval_count: 0, undo_count: 0, blocked: 0, failed: 1, cost_usd: 0.0, intent: null, integrity: { state: "intact", total: 8 } },
  { id: "sess_2b0", key: "s:sess_2b0", agent_id: "research-agent", by_session: true, started_at: iso(7200), ended_at: iso(6600), status: "completed", event_count: 33, action_count: 7, approval_count: 0, undo_count: 0, blocked: 0, failed: 0, cost_usd: 0.207, intent: null, integrity: { state: "intact", total: 33 } },
];

export function RunsShowcase() {
  const reduce = useReduce();
  const { ref, inView } = useInViewOnce<HTMLDivElement>();
  // Each phase verifies one more run, top to bottom, then loops.
  const phase = useLoopedPhases(inView, [700, 600, 600, 600, 600, 2400], reduce);

  const runs = useMemo<RunSummary[]>(
    () =>
      BASE.map((r, i) => ({
        ...r,
        integrity:
          inView && (reduce || phase > i) ? r.integrity : { state: "verifying" },
      })),
    [phase, inView, reduce],
  );

  return (
    <div ref={ref}>
      <ShowcaseFrame>
        <div className="flex h-12 items-center gap-2 border-b border-border bg-surface px-4">
          <Path size={15} className="text-muted" />
          <span className="text-[13px] font-medium text-foreground">Runs</span>
          <div className="ml-1 flex h-[26px] items-center rounded-md border border-border bg-card p-0.5">
            <span className="h-full rounded-[4px] bg-accent/[0.1] px-2.5 text-[12px] font-medium leading-[22px] text-accent">All</span>
            <span className="px-2.5 text-[12px] leading-[22px] text-muted">Active</span>
            <span className="hidden px-2.5 text-[12px] leading-[22px] text-muted sm:inline">Completed</span>
          </div>
        </div>

        <ShowcaseScroll minWidth="980px">
          <div>
            {/* Header */}
            <div className={cn(RUNS_GRID, "h-9 bg-surface")}>
              <div className="border-b border-r border-border" />
              {COLS.map((c) => (
                <div key={c} className="flex items-center border-b border-r border-border px-3 last:border-r-0">
                  <span className="truncate font-mono text-[12px] font-medium text-foreground">{c}</span>
                </div>
              ))}
            </div>

            {runs.map((run, i) => (
              <div key={run.key} className={cn(RUNS_GRID, "h-10")}>
                <div className="flex items-center justify-center border-b border-r border-border text-[11px] tabular-nums text-muted">
                  {i + 1}
                </div>
                <div className="flex items-center gap-2 overflow-hidden border-b border-r border-border px-3">
                  <span className="truncate font-mono text-[12.5px]">{run.agent_id}</span>
                </div>
                <div className="flex items-center overflow-hidden border-b border-r border-border px-3">
                  <span className="truncate font-mono text-[12px] text-muted">{fmtTime(run.started_at)}</span>
                </div>
                <Num>{fmtDuration(run.started_at, run.ended_at)}</Num>
                <Num>{run.action_count}</Num>
                <Num muted={run.approval_count === 0}>{run.approval_count}</Num>
                <Num muted={run.undo_count === 0}>{run.undo_count}</Num>
                <Num muted={run.cost_usd === 0}>{fmtUsd(run.cost_usd)}</Num>
                <div className="flex items-center border-b border-r border-border px-3">
                  <RunIntegrityCell integrity={run.integrity} />
                </div>
                <div className="flex items-center gap-2 border-b border-border px-3">
                  <RunStatusPill status={run.status} />
                  <CaretRight size={15} className="ml-auto shrink-0 text-muted" />
                </div>
              </div>
            ))}
          </div>
        </ShowcaseScroll>

        <div className="flex h-9 items-center justify-between border-t border-border bg-surface px-3 text-[12px] text-muted">
          <span className="tabular-nums">{runs.length} runs</span>
          <span className="inline-flex items-center gap-1.5 font-medium text-verified">
            <ShieldCheck size={14} weight="fill" />
            Derived from the chain
          </span>
        </div>
      </ShowcaseFrame>
    </div>
  );
}

function Num({ children, muted }: { children: React.ReactNode; muted?: boolean }) {
  return (
    <div
      className={cn(
        "flex items-center border-b border-r border-border px-3 font-mono text-[12px] tabular-nums",
        muted ? "text-faint" : "text-foreground",
      )}
    >
      {children}
    </div>
  );
}

function RunIntegrityCell({ integrity }: { integrity: RunSummary["integrity"] }) {
  if (integrity.state === "tampered") {
    return (
      <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-tampered">
        <ShieldWarning size={13} weight="fill" /> step {integrity.step}
      </span>
    );
  }
  if (integrity.state === "intact") return <IntegrityBadge valid={true} />;
  return <IntegrityBadge valid={null} />;
}

function RunStatusPill({ status }: { status: RunStatus }) {
  const map: Record<RunStatus, { label: string; dot: string; text: string }> = {
    active: { label: "active", dot: "bg-accent", text: "text-accent" },
    completed: { label: "completed", dot: "bg-verified", text: "text-muted" },
    failed: { label: "failed", dot: "bg-failed", text: "text-failed" },
  };
  const m = map[status];
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-[11.5px] font-medium", m.text)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", m.dot)} />
      {m.label}
    </span>
  );
}

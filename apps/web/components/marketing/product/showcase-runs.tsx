"use client";

/*
 * RUNS SHOWCASE - the Monitor "a run is a session" surface. This renders the
 * REAL RunsList from app/console/runs.tsx (the same component, columns, grid and
 * RunRollup the console "By run" view uses), fed mock Run objects. Nothing is
 * redrawn: if the console runs list changes, this changes with it. Non-interactive
 * (ShowcaseFrame locks pointer); on a loop each run's integrity resolves
 * verifying → verified, top to bottom, with no layout shift.
 */

import { useMemo } from "react";
import { Path, ShieldCheck } from "@phosphor-icons/react";
import { RunsList } from "@/app/console/runs";
import type { AgentEvent } from "@/app/console/types";
import type { Run, RunStatus } from "@/lib/run";
import { SHOWCASE_NOW, ShowcaseFrame, useInViewOnce, useLoopedPhases, useReduce } from "./primitives";

const noop = () => {};

type Spec = {
  id: string;
  agent_id: string;
  startedSecAgo: number;
  endedSecAgo: number;
  events: number;
  status: RunStatus;
  blocked: number;
  failed: number;
  cost: number;
};

const SPECS: Spec[] = [
  { id: "sess_a91", agent_id: "billing-agent", startedSecAgo: 95, endedSecAgo: 7, events: 24, status: "active", blocked: 0, failed: 0, cost: 0.142 },
  { id: "sess_77c", agent_id: "support-bot", startedSecAgo: 640, endedSecAgo: 120, events: 51, status: "completed", blocked: 0, failed: 0, cost: 0.318 },
  { id: "sess_b3e", agent_id: "fraud-watch", startedSecAgo: 210, endedSecAgo: 30, events: 19, status: "completed", blocked: 2, failed: 0, cost: 0.118 },
  { id: "sess_4d2", agent_id: "ops-agent", startedSecAgo: 1320, endedSecAgo: 900, events: 12, status: "completed", blocked: 1, failed: 0, cost: 0.041 },
  { id: "sess_9a4", agent_id: "inventory-sync", startedSecAgo: 480, endedSecAgo: 360, events: 27, status: "active", blocked: 0, failed: 0, cost: 0.164 },
  { id: "sess_18f", agent_id: "data-sync", startedSecAgo: 3600, endedSecAgo: 3100, events: 8, status: "failed", blocked: 0, failed: 1, cost: 0.0 },
  { id: "sess_6c1", agent_id: "outreach-agent", startedSecAgo: 5400, endedSecAgo: 5000, events: 15, status: "completed", blocked: 0, failed: 0, cost: 0.092 },
  { id: "sess_2b0", agent_id: "research-agent", startedSecAgo: 7200, endedSecAgo: 6600, events: 33, status: "completed", blocked: 0, failed: 0, cost: 0.207 },
];

function iso(secsAgo: number) {
  return new Date(SHOWCASE_NOW - secsAgo * 1000).toISOString();
}

/* Minimal but real AgentEvents - RunsList iterates run.events to roll integrity
 * up via the integrityOf resolver, so each run needs its own event ids. */
function buildEvent(runId: string, agent: string, k: number, tsMs: number): AgentEvent {
  return {
    id: `${runId}_${k}`,
    timestamp: new Date(tsMs).toISOString(),
    agent_id: agent,
    session_id: runId,
    action_type: k === 0 ? "llm_completion" : "tool_call",
    tool_name: k === 0 ? "gpt-4o" : "issue_refund",
    inputs: {},
    reasoning: null,
    authority: "policy",
    outcome: {},
    status: "completed",
    metadata: {},
    prev_hash: "0".repeat(64),
    hash: "f".repeat(64),
  };
}

function buildRuns(): Run[] {
  return SPECS.map((s) => {
    const events = Array.from({ length: Math.min(s.events, 6) }, (_, k) =>
      buildEvent(s.id, s.agent_id, k, SHOWCASE_NOW - (s.startedSecAgo - k) * 1000),
    );
    return {
      id: s.id,
      key: `s:${s.id}`,
      agent_id: s.agent_id,
      by_session: true,
      events,
      started_at: iso(s.startedSecAgo),
      ended_at: iso(s.endedSecAgo),
      status: s.status,
      event_count: s.events,
      action_count: s.events - 1,
      approval_count: s.blocked,
      undo_count: 0,
      blocked: s.blocked,
      failed: s.failed,
      cost_usd: s.cost,
      intent: null,
      integrity: { state: "intact", total: s.events },
    } satisfies Run;
  });
}

export function RunsShowcase() {
  const reduce = useReduce();
  const { ref, inView } = useInViewOnce<HTMLDivElement>();
  // Each phase verifies one more run, top to bottom, then holds and loops. One
  // phase per row (phase > idx resolves that run) plus a final hold.
  const phase = useLoopedPhases(inView, [700, 500, 500, 500, 500, 500, 500, 500, 2400], reduce);
  const runs = useMemo(buildRuns, []);

  // Map every event id to its run's display index, so integrityOf can resolve a
  // run's events to verified once the clock has reached that row.
  const runIndexOf = useMemo(() => {
    const m = new Map<string, number>();
    runs.forEach((r, i) => r.events.forEach((e) => m.set(e.id, i)));
    return m;
  }, [runs]);

  const integrityOf = (e: AgentEvent): boolean | null => {
    if (!inView) return null;
    if (reduce) return true;
    const idx = runIndexOf.get(e.id) ?? 0;
    return phase > idx ? true : null;
  };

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

        <RunsList runs={runs} integrityOf={integrityOf} loading={false} onOpen={noop} />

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

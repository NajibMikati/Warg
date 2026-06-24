"use client";

/*
 * AGENTS SHOWCASE - renders the REAL agents table from
 * app/console/monitor/agents/agent-table.tsx (AgentsHeader + AgentCells), the
 * same component the console uses, fed mock agent rollups. On a loop the agents'
 * integrity resolves checking → All verified, staggered down the list.
 * Non-interactive.
 */

import { useMemo } from "react";
import { ShieldCheck } from "@phosphor-icons/react";
import { AGENTS_GRID, AgentsHeader, AgentCells, type AgentRow } from "@/app/console/monitor/agents/agent-table";
import { SHOWCASE_NOW, ShowcaseFrame, ShowcaseScroll, useInViewOnce, useLoopedPhases, useReduce } from "./primitives";

function iso(secsAgo: number) {
  return new Date(SHOWCASE_NOW - secsAgo * 1000).toISOString();
}

const BASE: Omit<AgentRow, "integrity">[] = [
  { agent_id: "billing-agent", sessions: 42, last_active: iso(7), total: 1284, completed: 1190, failed: 12, blocked: 71, pending: 11 },
  { agent_id: "support-bot", sessions: 96, last_active: iso(14), total: 2417, completed: 2402, failed: 9, blocked: 0, pending: 6 },
  { agent_id: "ops-agent", sessions: 28, last_active: iso(22), total: 643, completed: 631, failed: 5, blocked: 7, pending: 0 },
  { agent_id: "data-sync", sessions: 51, last_active: iso(40), total: 988, completed: 974, failed: 14, blocked: 0, pending: 0 },
  { agent_id: "fraud-watch", sessions: 33, last_active: iso(58), total: 1456, completed: 1431, failed: 8, blocked: 17, pending: 0 },
  { agent_id: "inventory-sync", sessions: 64, last_active: iso(83), total: 1789, completed: 1777, failed: 12, blocked: 0, pending: 0 },
  { agent_id: "outreach-agent", sessions: 22, last_active: iso(140), total: 408, completed: 401, failed: 4, blocked: 3, pending: 0 },
  { agent_id: "research-agent", sessions: 17, last_active: iso(210), total: 312, completed: 309, failed: 3, blocked: 0, pending: 0 },
];

export function AgentsShowcase() {
  const reduce = useReduce();
  const { ref, inView } = useInViewOnce<HTMLDivElement>();
  // Each phase verifies one more agent, top to bottom, then loops. One phase per
  // row (so phase > i resolves row i) plus a final hold.
  const phase = useLoopedPhases(inView, [600, 460, 460, 460, 460, 460, 460, 460, 2400], reduce);

  const agents = useMemo<AgentRow[]>(
    () =>
      BASE.map((a, i) => ({
        ...a,
        integrity:
          inView && (reduce || phase > i)
            ? { state: "verified", checked: a.total, tampered: 0 }
            : { state: "checking", checked: 0, tampered: 0 },
      })),
    [phase, inView, reduce],
  );

  return (
    <div ref={ref}>
      <ShowcaseFrame>
        <div className="flex h-12 items-center gap-2 border-b border-border bg-surface px-4">
          <span className="text-[13px] font-medium text-foreground">Agents</span>
          <span className="rounded-full bg-foreground/[0.06] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-muted">
            {agents.length}
          </span>
        </div>

        <ShowcaseScroll minWidth="920px">
          <div>
            <AgentsHeader />
            {agents.map((a, i) => (
              <div key={a.agent_id} className={`${AGENTS_GRID} h-10`}>
                <AgentCells a={a} index={i + 1} />
              </div>
            ))}
          </div>
        </ShowcaseScroll>

        <div className="flex h-9 items-center justify-between border-t border-border bg-surface px-3 text-[12px] text-muted">
          <span className="tabular-nums">{agents.length} agents</span>
          <span className="inline-flex items-center gap-1.5 font-medium text-verified">
            <ShieldCheck size={14} weight="fill" />
            All agents verified
          </span>
        </div>
      </ShowcaseFrame>
    </div>
  );
}

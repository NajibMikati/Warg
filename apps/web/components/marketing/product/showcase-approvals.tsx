"use client";

/*
 * APPROVALS SHOWCASE - renders the REAL ApprovalCard + DecidedRow from
 * app/console/monitor/approvals/approval-card.tsx, fed one mock held action.
 * On a loop it moves from the pending queue to the decided strip (approved ·
 * armed for retry), exactly as the console does it. Non-interactive.
 */

import { useMemo } from "react";
import { motion } from "framer-motion";
import { ApprovalCard, type Approval, type Decided } from "@/app/console/monitor/approvals/approval-card";
import { SHOWCASE_NOW, ShowcaseFrame, useInViewOnce, useLoopedPhases, useMounted, useReduce } from "./primitives";

const noop = () => {};

const HELD: Approval = {
  id: "ev_hold_1",
  timestamp: new Date(SHOWCASE_NOW - 3 * 60_000).toISOString(),
  agent_id: "support-bot",
  session_id: "sess_1",
  action_type: "send_bulk_email",
  tool_name: "send_bulk_email",
  authority: "policy",
  reasoning:
    "Sending the weekly digest to the full marketing segment. Over the 1,000-recipient threshold, so it is held for a human decision before it sends.",
  inputs: { template: "weekly_digest", recipients: 2140, segment: "marketing_all" },
  rule: { field: "recipients", operator: ">", threshold: 1000, observed: 2140 },
};

/* pending → (approve glows) → decided strip → loop */
const DELAYS = [2200, 800, 3000];

export function ApprovalsShowcase({ landing = false }: { landing?: boolean }) {
  const reduce = useReduce();
  const mounted = useMounted();
  const { ref, inView } = useInViewOnce<HTMLDivElement>();
  const phase = useLoopedPhases(inView, DELAYS, reduce);
  const approved = phase >= 2;

  const decided = useMemo<Decided>(
    () => ({
      item: HELD,
      decision: "approved",
      grant: { status: "armed", expires_at: new Date(SHOWCASE_NOW + 9 * 60_000).toISOString() },
    }),
    [],
  );

  return (
    <div ref={ref}>
      <ShowcaseFrame landing={landing}>
        <div className="flex h-11 items-center gap-2 border-b border-border bg-surface px-4">
          <span className="text-[13px] font-medium text-foreground">Approvals</span>
          <span
            className={
              approved
                ? "rounded-full bg-verified/15 px-1.5 py-0.5 text-[10px] font-semibold text-verified transition-colors duration-300"
                : "rounded-full bg-blocked/15 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-blocked transition-colors duration-300"
            }
          >
            {approved ? "cleared" : "1 pending"}
          </span>
        </div>

        {!landing && (
          <div className="border-b border-border bg-surface px-4 py-2 text-[12px] leading-snug text-muted">
            Approving records the decision and arms a one-shot retry: when the agent retries the same
            call within 10 minutes, it executes once. warg never re-executes it for you.
          </div>
        )}

        <div className="bg-background px-4 py-4">
          <motion.div
            animate={
              phase === 1 && !reduce
                ? { scale: [1, 1.012, 1], boxShadow: ["0 0 0 rgba(0,0,0,0)", "0 8px 24px rgba(46,158,91,0.12)", "0 0 0 rgba(0,0,0,0)"] }
                : { scale: 1, boxShadow: "0 0 0 rgba(0,0,0,0)" }
            }
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          >
            <ApprovalCard item={HELD} busy={false} onDecide={noop} decided={mounted && approved ? decided : undefined} />
          </motion.div>
        </div>
      </ShowcaseFrame>
    </div>
  );
}

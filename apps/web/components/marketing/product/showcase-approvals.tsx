"use client";

/*
 * APPROVALS SHOWCASE — a faithful slice of Monitor ▸ Approvals
 * (apps/web/app/console/monitor/approvals/page.tsx). One held action loops
 * through the real decision: held → (Approve glows) → approved, then collapses
 * to the decided strip with its retry-grant state ("armed for retry"), exactly
 * as the console reports it. Not interactive — the decision plays itself.
 */

import { motion, AnimatePresence } from "framer-motion";
import { Check, X, Tray } from "@phosphor-icons/react";
import { EXPO, ShowcaseFrame, useInViewOnce, useLoopedPhases, useReduce } from "./primitives";

const HELD = {
  action_type: "tool_call",
  tool: "send_bulk_email",
  agent: "support-bot",
  time: "2026-06-17 14:02:54",
  rule: { field: "recipients", operator: ">", threshold: 1000, observed: 2140 },
  reasoning:
    "Sending the weekly digest to the full marketing segment. Over the 1,000-recipient threshold, so it is held for a human decision before it sends.",
  inputs: { template: "weekly_digest", recipients: 2140, segment: "marketing_all" },
};

/* held → approve glows → approved (hold) → loop */
const DELAYS = [1500, 720, 2600];

export function ApprovalsShowcase() {
  const reduce = useReduce();
  const { ref, inView } = useInViewOnce<HTMLDivElement>();
  const phase = useLoopedPhases(inView, DELAYS, reduce);
  const arming = inView && !reduce && phase === 1;
  const approved = phase >= 2;

  return (
    <div ref={ref}>
      <ShowcaseFrame>
        {/* Toolbar */}
        <div className="flex h-11 items-center gap-2 border-b border-border bg-surface px-4">
          <span className="text-[13px] font-medium text-foreground">Approvals</span>
          <AnimatePresence initial={false}>
            {!approved && (
              <motion.span
                initial={reduce ? false : { opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.9 }}
                transition={{ duration: 0.2, ease: EXPO }}
                className="rounded-full bg-blocked/15 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-blocked"
              >
                1 pending
              </motion.span>
            )}
          </AnimatePresence>
        </div>

        {/* Contract note (verbatim from the console) */}
        <div className="border-b border-border bg-surface px-4 py-2 text-[12px] leading-snug text-muted">
          Approving records the decision and arms a one-shot retry: when the agent retries the same
          call within 10 minutes, it executes once. warg never re-executes it for you.
        </div>

        <div className="bg-background px-4 py-4">
          {/* Decided strip (after approval) */}
          <AnimatePresence initial={false}>
            {approved && (
              <motion.div
                initial={reduce ? { opacity: 0 } : { opacity: 0, y: -6, height: 0 }}
                animate={{ opacity: 1, y: 0, height: "auto" }}
                transition={{ duration: 0.34, ease: EXPO }}
                className="mb-3 overflow-hidden"
              >
                <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-2.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="inline-flex items-center rounded-md bg-foreground/5 px-1.5 py-0.5 font-mono text-[11.5px]">
                      {HELD.action_type}
                    </span>
                    <span className="truncate font-mono text-[12px] text-muted">{HELD.agent}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-[12px] font-medium text-verified">
                      <Check size={13} weight="bold" /> Approved
                    </span>
                    <span className="font-mono text-[11px] text-faint">armed for retry · 10:00</span>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* The held card */}
          <AnimatePresence initial={false} mode="popLayout">
            {!approved && (
              <motion.div
                initial={false}
                exit={reduce ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.985 }}
                transition={{ duration: 0.26, ease: EXPO }}
                className="rounded-lg border border-border bg-card p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center rounded-md bg-foreground/5 px-1.5 py-0.5 font-mono text-[11.5px]">
                        {HELD.tool}
                      </span>
                      <span className="font-mono text-[12px] text-muted">{HELD.agent}</span>
                    </div>
                    <div className="mt-1 font-mono text-[11.5px] text-muted">{HELD.time}</div>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <span className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-3 text-[13px] font-medium text-muted">
                      <X size={16} weight="bold" /> Deny
                    </span>
                    <span
                      className="rounded-md transition-shadow duration-200"
                      style={{ boxShadow: arming ? "0 0 0 3px rgb(var(--verified) / 0.22)" : "none" }}
                    >
                      <span className="inline-flex h-8 items-center gap-1.5 rounded-md bg-verified px-3 text-[13px] font-medium text-white">
                        <Check size={16} weight="bold" /> Approve
                      </span>
                    </span>
                  </div>
                </div>

                {/* Matched rule */}
                <div className="mt-3 flex flex-wrap items-center gap-2 rounded-md border border-blocked/30 bg-blocked/[0.08] px-2.5 py-2">
                  <span className="text-[11px] font-medium uppercase tracking-wide text-blocked">
                    Matched rule
                  </span>
                  <code className="font-mono text-[12px] text-foreground">
                    {HELD.rule.field} {HELD.rule.operator} {HELD.rule.threshold.toLocaleString()}
                  </code>
                  <span className="text-[12px] text-muted">observed {HELD.rule.observed.toLocaleString()}</span>
                </div>

                <p className="mt-3 text-[13px] leading-relaxed text-secondary">{HELD.reasoning}</p>

                <div className="mt-3">
                  <div className="mb-1 text-[11px] font-medium uppercase tracking-wide text-muted">Inputs</div>
                  <pre className="overflow-hidden rounded-md border border-border bg-background p-2.5 font-mono text-[11.5px] leading-relaxed text-secondary">
{JSON.stringify(HELD.inputs, null, 2)}
                  </pre>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Empty-state echo once the queue clears — keeps the frame height calm */}
          {approved && (
            <div className="flex flex-col items-center gap-2 py-6 text-center">
              <span className="grid h-9 w-9 place-items-center rounded-md border border-border text-muted">
                <Tray size={18} />
              </span>
              <p className="text-[13px] font-medium text-foreground">Nothing else awaiting approval</p>
            </div>
          )}
        </div>
      </ShowcaseFrame>
    </div>
  );
}

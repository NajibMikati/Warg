"use client";

/*
 * APPROVALS SHOWCASE — a faithful slice of Monitor ▸ Approvals
 * (apps/web/app/console/monitor/approvals/page.tsx). One held action loops
 * through the real decision in place: held → (Approve glows) → approved. The
 * card stays mounted at a fixed height; only the decision area morphs between
 * the Deny/Approve buttons and the resolved "Approved · armed for retry" state,
 * so the frame never resizes. Not interactive — the decision plays itself.
 */

import { motion, AnimatePresence } from "framer-motion";
import { Check, X } from "@phosphor-icons/react";
import { EXPO, ShowcaseFrame, useInViewOnce, useLoopedPhases, useReduce } from "./primitives";

const HELD = {
  tool: "send_bulk_email",
  agent: "support-bot",
  time: "2026-06-17 14:02:54",
  rule: { field: "recipients", operator: ">", threshold: 1000, observed: 2140 },
  reasoning:
    "Sending the weekly digest to the full marketing segment. Over the 1,000-recipient threshold, so it is held for a human decision before it sends.",
  inputs: { template: "weekly_digest", recipients: 2140, segment: "marketing_all" },
};

/* held → approve glows → approved (hold) → loop */
const DELAYS = [1700, 720, 2800];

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

        {/* Contract note (verbatim from the console) */}
        <div className="border-b border-border bg-surface px-4 py-2 text-[12px] leading-snug text-muted">
          Approving records the decision and arms a one-shot retry: when the agent retries the same
          call within 10 minutes, it executes once. warg never re-executes it for you.
        </div>

        {/* The held card — always mounted, fixed height; only the decision morphs */}
        <div className="bg-background px-4 py-4">
          <div className="rounded-lg border border-border bg-card p-4">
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

              {/* Decision area: morphs in place, fixed 32px tall */}
              <div className="flex h-8 shrink-0 items-center">
                <AnimatePresence initial={false} mode="wait">
                  {approved ? (
                    <motion.span
                      key="approved"
                      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduce ? { opacity: 0 } : { opacity: 0, y: -4 }}
                      transition={{ duration: 0.24, ease: EXPO }}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-verified/40 bg-verified/10 px-3 text-[13px] font-medium text-verified"
                    >
                      <Check size={15} weight="bold" /> Approved · armed for retry
                    </motion.span>
                  ) : (
                    <motion.div
                      key="buttons"
                      initial={false}
                      exit={reduce ? { opacity: 0 } : { opacity: 0, y: -4 }}
                      transition={{ duration: 0.2, ease: EXPO }}
                      className="flex gap-2"
                    >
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
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {/* Matched rule — brightens while warg evaluates */}
            <div
              className="mt-3 flex flex-wrap items-center gap-2 rounded-md border px-2.5 py-2 transition-colors duration-300"
              style={{
                borderColor: arming ? "rgb(var(--blocked) / 0.55)" : "rgb(var(--blocked) / 0.3)",
                backgroundColor: arming ? "rgb(var(--blocked) / 0.14)" : "rgb(var(--blocked) / 0.08)",
              }}
            >
              <span className="text-[11px] font-medium uppercase tracking-wide text-blocked">Matched rule</span>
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
          </div>
        </div>
      </ShowcaseFrame>
    </div>
  );
}

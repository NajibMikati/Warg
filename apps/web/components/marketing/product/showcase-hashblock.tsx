"use client";

/*
 * HASH BLOCK SHOWCASE — a faithful slice of the evidence panel's signature
 * element (apps/web/app/console/evidence-panel.tsx "Hash chain" block): one
 * event's prev → this rendered as connected nodes, the current node colored by
 * the verdict. Not interactive — on a loop it sits Verified, then a field is
 * changed: the node flips to Tampered and the stored vs recomputed fork appears.
 */

import { ShieldWarning, Check } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { ShowcaseFrame, useInViewOnce, useLoopedPhases, useReduce } from "./primitives";

const PREV = "a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6";
const HASH = "e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0";
const RECOMPUTED = "9c2f80a4d7e1b935f0a6c8e24b7d1396";

export function HashBlockShowcase() {
  const reduce = useReduce();
  const { ref, inView } = useInViewOnce<HTMLDivElement>();
  const phase = useLoopedPhases(inView, [2600, 3000], reduce);
  const bad = !reduce && phase === 1;

  return (
    <div ref={ref}>
      <ShowcaseFrame>
        <div className="flex h-11 items-center gap-2 border-b border-border bg-surface px-4">
          <span className="text-[13px] font-medium text-foreground">issue_refund</span>
          <span
            className={cn(
              "ml-auto inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-semibold transition-colors duration-300",
              bad ? "border-tampered/40 bg-tampered/10 text-tampered" : "border-verified/30 bg-verified/10 text-verified",
            )}
          >
            {bad ? <ShieldWarning size={13} weight="fill" /> : <Check size={13} weight="bold" />}
            {bad ? "Tampered" : "Verified"}
          </span>
        </div>

        <div className="bg-background px-4 py-4">
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-faint">Hash chain</div>
          <div className="rounded-lg border border-border bg-card p-3.5">
            {/* previous */}
            <div className="flex gap-3">
              <div className="flex flex-col items-center">
                <span className="mt-1 h-2.5 w-2.5 rounded-full border-2 border-border-strong bg-card" />
                <span className="w-px flex-1 bg-border-strong" />
              </div>
              <div className="pb-3">
                <div className="text-[10px] uppercase tracking-wider text-faint">previous</div>
                <div className="font-mono text-[11.5px] text-foreground">{PREV}</div>
              </div>
            </div>
            {/* this event */}
            <div className="flex gap-3">
              <span className={cn("mt-1 h-2.5 w-2.5 rounded-full border-2 transition-colors duration-300", bad ? "border-tampered bg-tampered" : "border-verified bg-verified")} />
              <div>
                <div className="text-[10px] uppercase tracking-wider text-faint">this event</div>
                <div className="font-mono text-[11.5px] text-foreground">{HASH}</div>
              </div>
            </div>

            {/* tamper fork */}
            <div
              className="grid transition-all duration-300"
              style={{ gridTemplateRows: bad ? "1fr" : "0fr", opacity: bad ? 1 : 0 }}
            >
              <div className="overflow-hidden">
                <div className="mt-3 space-y-1.5 border-t border-border pt-3">
                  <Compare tag="stored" value={HASH} tone="bad" />
                  <Compare tag="recomputed" value={RECOMPUTED} tone="ok" />
                </div>
              </div>
            </div>
          </div>
          <p className="mt-2.5 text-[12px] leading-relaxed text-muted">
            {bad
              ? "A field was changed after it was recorded. The recomputed hash no longer matches the stored one."
              : "The stored hash matches the recomputation and links cleanly to the event before it."}
          </p>
        </div>
      </ShowcaseFrame>
    </div>
  );
}

function Compare({ tag, value, tone }: { tag: string; value: string; tone: "ok" | "bad" }) {
  return (
    <div className="rounded-md border border-border bg-background p-2">
      <div className="text-[10px] uppercase tracking-wider text-muted">{tag}</div>
      <div className={cn("font-mono text-[11.5px]", tone === "bad" ? "text-tampered" : "text-verified")}>{value}</div>
    </div>
  );
}

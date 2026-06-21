"use client";

/*
 * HASH BLOCK SHOWCASE - renders the REAL ChainRow and HashCompare from
 * app/console/chain-bits.tsx, the evidence panel's signature "Hash chain"
 * element. Not interactive - on a loop it sits Verified, then a field is changed:
 * the node flips to Tampered and the recomputed hash forks from the stored one.
 * The stored/recomputed comparison is always rendered (constant height) so the
 * frame never grows or shrinks across the loop.
 */

import { ShieldWarning, Check } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { ChainRow, HashCompare } from "@/app/console/chain-bits";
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
        <div className="flex h-12 items-center gap-2 border-b border-border bg-surface px-4">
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
          <div className="mb-2 text-[11px] font-medium text-faint">Hash chain</div>
          <div className="rounded-lg border border-border bg-background p-3.5">
            <ChainRow tag="previous" value={PREV} kind="prev" />
            <ChainRow tag="this event" value={HASH} kind={bad ? "bad" : "good"} last />
            {/* Stored vs recomputed is always shown (the page's promise: recomputed,
                never trusted), so the block stays one fixed size. Verified, the two
                match; when a field is changed, only the recomputed value forks. */}
            <div className="mt-2 flex flex-col gap-2 border-t border-border pt-3">
              <HashCompare tag="stored" value={HASH} tone={bad ? "bad" : "ok"} />
              <HashCompare tag="recomputed" value={bad ? RECOMPUTED : HASH} tone="ok" />
            </div>
          </div>
          {/* Both captions share one grid cell, so the block is always as tall as
              the longer (tampered) copy and the swap is a pure cross-fade that
              never resizes the frame at any width. */}
          <div className="mt-2.5 grid text-[12px] leading-relaxed text-muted">
            <p className={cn("col-start-1 row-start-1 transition-opacity duration-300", bad ? "opacity-100" : "opacity-0")}>
              A field was changed after it was recorded. The recomputed hash no longer matches the stored one.
            </p>
            <p className={cn("col-start-1 row-start-1 transition-opacity duration-300", bad ? "opacity-0" : "opacity-100")}>
              The stored hash matches the recomputation and links cleanly to the event before it.
            </p>
          </div>
        </div>
      </ShowcaseFrame>
    </div>
  );
}

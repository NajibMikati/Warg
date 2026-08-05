"use client";

/*
 * EVIDENCE PANEL SHOWCASE - the Reversibility hero. A faithful slice of the
 * console record detail (app/console/evidence-panel.tsx + chain-bits.tsx):
 * action identity, dense definition rows, and the signature hash-chain block with
 * ChainRow + HashCompare. Non-interactive; on a loop it sits verified, then a
 * field change forks the recomputed hash.
 */

import { Robot, ShieldWarning, Check } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { StatusBadge } from "@/components/badges";
import { ChainRow, HashCompare } from "@/app/console/chain-bits";
import { ShowcaseFrame, useInViewOnce, useLoopedPhases, useReduce } from "./primitives";

const PREV = "a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6";
const HASH = "e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0";
const RECOMPUTED = "9c2f80a4d7e1b935f0a6c8e24b7d1396";

export function EvidencePanelShowcase({ lift = false, landing = false }: { lift?: boolean; landing?: boolean }) {
  const reduce = useReduce();
  const { ref, inView } = useInViewOnce<HTMLDivElement>();
  const phase = useLoopedPhases(inView, [2800, 3200], reduce);
  const bad = !reduce && phase === 1;

  return (
    <div ref={ref}>
      <ShowcaseFrame lift={lift} landing={landing}>
        <div className="border-b border-border bg-background px-4 py-3.5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="truncate text-[14px] font-medium text-foreground">issue_refund</h3>
              <p className="mt-0.5 flex items-center gap-1.5 text-[12px] text-muted">
                <Robot size={13} className="shrink-0 text-faint" />
                <span className="truncate font-mono">billing-agent</span>
                <span className="text-border-strong">·</span>
                <span className="font-mono tabular-nums">2026-05-18 17:03</span>
              </p>
            </div>
            <StatusBadge status={bad ? "blocked" : "completed"} />
          </div>
        </div>

        <div className="divide-y divide-border bg-background">
          <DefRow label="session" value="sess_billing_1188" />
          <DefRow label="amount_usd" value="4200" />
          <DefRow label="order" value="#1188" />
        </div>

        <div className="border-t border-border bg-background px-4 py-4">
          <div className="mb-2 text-[11px] font-medium text-faint">Hash chain</div>
          <div className="rounded-lg border border-border bg-background p-3.5">
            <ChainRow tag="previous" value={PREV} kind="prev" />
            <ChainRow tag="this event" value={HASH} kind={bad ? "bad" : "good"} last />
            <div className="mt-2 flex flex-col gap-2 border-t border-border pt-3">
              <HashCompare tag="stored" value={HASH} tone={bad ? "bad" : "ok"} />
              <HashCompare tag="recomputed" value={bad ? RECOMPUTED : HASH} tone="ok" />
            </div>
          </div>
          {/* Both verdict strings occupy the SAME grid cell, so the block is
           * always as tall as the longer (tampered) copy - toggling state
           * cross-fades in place and never changes height, at any width. */}
          <div className="mt-2.5 grid text-[12px] leading-relaxed text-muted">
            <p className={cn("col-start-1 row-start-1 transition-opacity duration-300", bad ? "opacity-100" : "opacity-0")}>
              A field was changed after it was recorded. The recomputed hash no longer matches the stored one.
            </p>
            <p className={cn("col-start-1 row-start-1 transition-opacity duration-300", bad ? "opacity-0" : "opacity-100")}>
              The stored hash matches the recomputation and links cleanly to the event before it.
            </p>
          </div>
        </div>

        <div className="flex h-9 items-center justify-between border-t border-border bg-surface px-3 text-[12px] text-muted">
          <span className="font-mono text-[11px] text-faint">evidence record</span>
          <span
            className={cn(
              "inline-flex items-center gap-1 font-medium",
              bad ? "text-tampered" : "text-verified",
            )}
          >
            {bad ? <ShieldWarning size={13} weight="fill" /> : <Check size={13} weight="bold" />}
            {bad ? "Tampered" : "Verified"}
          </span>
        </div>
      </ShowcaseFrame>
    </div>
  );
}

function DefRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-2.5">
      <span className="text-[12px] text-muted">{label}</span>
      <span className="truncate font-mono text-[12px] tabular-nums text-foreground">{value}</span>
    </div>
  );
}

"use client";

/*
 * UNDO CONE SHOWCASE — the Reversibility hero. A faithful slice of the evidence
 * panel's ConfirmReverse (apps/web/app/console/evidence-panel.tsx): undo runs in
 * reverse causal order, each step through its first matching executor, with an
 * honest inverse diff. Not interactive — on a loop the cone resolves step by
 * step (queued → reversed), then the diff settles. Fixed height; no layout shift.
 */

import { Check } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { ReversibilityBadge } from "@/components/badges";
import { ShowcaseFrame, useInViewOnce, useLoopedPhases, useReduce } from "./primitives";

type Step = {
  badge: "compensable" | "reversible";
  preview: string;
  mode: string; // executor label, verbatim
  root?: boolean;
};

// Reverse causal order = undo execution order.
const STEPS: Step[] = [
  { badge: "compensable", preview: 'issue_refund(amount_usd=29.00, customer="cust_9")', mode: "via Stripe" },
  { badge: "reversible", preview: 'delete_record(id="1042", table="orders")', mode: "recorded only", root: true },
];

export function UndoConeShowcase({ lift = false }: { lift?: boolean }) {
  const reduce = useReduce();
  const { ref, inView } = useInViewOnce<HTMLDivElement>();
  // 0 queued · 1 step1 reversed · 2 step2 reversed + diff · hold · loop
  const phase = useLoopedPhases(inView, [1100, 1100, 3400], reduce);
  const doneCount = reduce ? STEPS.length : phase;

  return (
    <div ref={ref}>
      <ShowcaseFrame lift={lift}>
        {/* Header */}
        <div className="border-b border-border bg-surface px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="text-[13px] font-medium text-foreground">Reverse this action</span>
            <span className="ml-auto inline-flex items-center gap-1.5 rounded-md border border-accent/30 bg-accent/10 px-1.5 py-0.5 text-[11px] font-medium text-accent">
              create_record
            </span>
          </div>
          <p className="mt-1 text-[12px] leading-snug text-muted">
            Undo computes the causal cone and reverses it in order, stopping at any pivot. Each inverse runs through the first matching executor.
          </p>
        </div>

        {/* Undo order */}
        <div className="bg-background px-4 py-4">
          <div className="mb-2 text-[11px] font-medium uppercase tracking-wide text-faint">Undo order</div>
          <div className="overflow-hidden rounded-lg border border-border">
            {STEPS.map((s, i) => {
              const done = i < doneCount;
              return (
                <div
                  key={i}
                  className={cn(
                    "flex items-center gap-2.5 border-b border-border px-3 py-2.5 last:border-b-0 transition-colors duration-300",
                    s.root && "bg-accent/[0.05]",
                  )}
                >
                  <span
                    className={cn(
                      "grid h-4 w-4 shrink-0 place-items-center rounded-full border transition-colors duration-300",
                      done ? "border-verified bg-verified text-white" : "border-border-strong bg-card text-transparent",
                    )}
                  >
                    <Check size={11} weight="bold" />
                  </span>
                  <span className="font-mono text-[10px] tabular-nums text-faint">{i + 1}</span>
                  <ReversibilityBadge kind={s.badge} />
                  <code className="truncate font-mono text-[12px] text-foreground">{s.preview}</code>
                  <span className="ml-auto flex shrink-0 items-center gap-2">
                    {s.root && <span className="rounded bg-accent/10 px-1 text-[9px] font-semibold uppercase tracking-wide text-accent">target</span>}
                    <span className="font-mono text-[11px] text-muted">{s.mode}</span>
                  </span>
                </div>
              );
            })}
          </div>

          {/* Inverse diff */}
          <div className="mt-3 overflow-hidden rounded-lg border border-border bg-card font-mono text-[11.5px]">
            <div className="flex items-center gap-2 border-b border-border px-3 py-1.5 text-tampered">
              <span className="w-3 text-center">−</span>
              <span className="line-through decoration-tampered/40">create_record(table=&quot;orders&quot;, id=&quot;1042&quot;)</span>
            </div>
            <div
              className="flex items-center gap-2 px-3 py-1.5 text-verified transition-opacity duration-500"
              style={{ opacity: doneCount >= STEPS.length ? 1 : 0.35 }}
            >
              <span className="w-3 text-center">+</span>
              <span>delete_record(id=&quot;1042&quot;, table=&quot;orders&quot;)</span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex h-11 items-center gap-2 border-t border-border bg-surface px-4">
          <span className="inline-flex items-center gap-1.5 text-[12px] text-verified">
            <Check size={14} weight="bold" /> Fully reversible
          </span>
          <span className="ml-auto inline-flex h-8 items-center rounded-md bg-accent px-3 text-[13px] font-medium text-white">
            Confirm reversal
          </span>
        </div>
      </ShowcaseFrame>
    </div>
  );
}

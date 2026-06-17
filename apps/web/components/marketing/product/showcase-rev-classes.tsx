"use client";

/*
 * REVERSIBILITY CLASSES SHOWCASE — a faithful slice of the Reversibility page
 * (apps/web/app/console/reversibility/page.tsx): the reversibility ratio + the
 * "action space by class" grid (I/R/K/X taxonomy + pivot). Not interactive — the
 * ratio and per-class counts count up on a loop. Uses the real ReversibilityBadge.
 */

import { ArrowBendUpLeft } from "@phosphor-icons/react";
import { ReversibilityBadge, type Reversibility } from "@/components/badges";
import { ShowcaseFrame, useCountUp, useInViewOnce, useReduce } from "./primitives";

type Klass = {
  kind: Reversibility;
  count: number;
  copy: string;
  actions: { name: string; inverse?: string }[];
};

const CLASSES: Klass[] = [
  { kind: "idempotent", count: 3, copy: "Read-only. Nothing to undo.", actions: [{ name: "search" }, { name: "get_record" }] },
  { kind: "reversible", count: 4, copy: "Has an exact inverse (create ↔ delete).", actions: [{ name: "create_record", inverse: "delete_record" }, { name: "update_record", inverse: "update_record" }] },
  { kind: "compensable", count: 2, copy: "Undo runs a forward compensating action.", actions: [{ name: "issue_refund", inverse: "charge" }, { name: "charge", inverse: "issue_refund" }] },
  { kind: "pivot", count: 1, copy: "Point of no return. Already committed.", actions: [{ name: "place_order" }] },
  { kind: "irreversible", count: 2, copy: "Cannot be undone. No automatic inverse.", actions: [{ name: "send_email" }, { name: "settle_payment" }] },
];

export function RevClassesShowcase() {
  const reduce = useReduce();
  const { ref, inView } = useInViewOnce<HTMLDivElement>();
  const p = useCountUp(1, inView, reduce, 1200);
  const grow = (n: number) => Math.round(n * p);
  const ratio = Math.round(((3 + 4) / 12) * p * 100);

  return (
    <div ref={ref}>
      <ShowcaseFrame>
        <div className="flex h-11 items-center border-b border-border bg-surface px-4">
          <span className="text-[13px] font-medium text-foreground">Reversibility</span>
        </div>

        {/* Ratio strip */}
        <div className="grid grid-cols-2 gap-px border-b border-border bg-border">
          <div className="flex flex-col gap-1 bg-card px-4 py-3">
            <span className="text-[12px] text-muted">Reversibility ratio</span>
            <span className="text-[22px] font-medium leading-none tabular-nums text-foreground">
              {ratio}% <span className="text-[13px] text-faint">reversible</span>
            </span>
          </div>
          <div className="flex flex-col gap-1 bg-card px-4 py-3">
            <span className="text-[12px] text-muted">Execution coverage</span>
            <span className="text-[22px] font-medium leading-none tabular-nums text-foreground">
              {Math.round(0.5 * p * 100)}% <span className="text-[13px] text-faint">wired</span>
            </span>
          </div>
        </div>

        {/* Class grid */}
        <div className="bg-background px-4 py-4">
          <div className="mb-3 text-[11px] font-medium uppercase tracking-wide text-faint">Action space by class</div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {CLASSES.map((c) => (
              <div key={c.kind} className="rounded-lg border border-border bg-card p-3">
                <div className="flex items-center justify-between">
                  <ReversibilityBadge kind={c.kind} />
                  <span className="font-mono text-[15px] tabular-nums text-foreground">{grow(c.count)}</span>
                </div>
                <p className="mt-2 text-[12px] leading-snug text-muted">{c.copy}</p>
                <div className="mt-2.5 space-y-1">
                  {c.actions.map((a) => (
                    <div key={a.name} className="flex items-center gap-1.5 font-mono text-[11px] text-secondary">
                      <span>{a.name}</span>
                      {a.inverse && (
                        <>
                          <ArrowBendUpLeft size={12} className="text-faint" />
                          <span className="text-muted">{a.inverse}</span>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </ShowcaseFrame>
    </div>
  );
}

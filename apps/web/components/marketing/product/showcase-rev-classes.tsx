"use client";

/*
 * REV CLASSES SHOWCASE — renders the REAL ClassCard + ReversibilityRatioCard +
 * ExecutionCoverage from app/console/reversibility/rev-bits.tsx, fed mock
 * classified rules. The I/R/K/X taxonomy + reversible share, exactly as the
 * console computes them. Non-interactive.
 */

import { useMemo } from "react";
import {
  ClassCard,
  ExecutionCoverage,
  ReversibilityRatioCard,
  ORDER,
  FREE,
  type Rule,
} from "@/app/console/reversibility/rev-bits";
import { ShowcaseFrame, useInViewOnce } from "./primitives";

const RULES: Rule[] = [
  { action_type: "get_customer", classification: "idempotent", inverse_action: null, note: null },
  { action_type: "list_invoices", classification: "idempotent", inverse_action: null, note: null },
  { action_type: "create_record", classification: "reversible", inverse_action: "delete_record", note: null, execution_mode: "sdk" },
  { action_type: "attach_tag", classification: "reversible", inverse_action: "detach_tag", note: null, execution_mode: "webhook" },
  { action_type: "issue_refund", classification: "compensable", inverse_action: "reverse_refund", note: null, execution_mode: "stripe" },
  { action_type: "create_subscription", classification: "compensable", inverse_action: "cancel_subscription", note: null, execution_mode: "stripe" },
  { action_type: "send_email", classification: "compensable", inverse_action: "send_correction", note: null, execution_mode: null },
  { action_type: "charge", classification: "pivot", inverse_action: null, note: null },
  { action_type: "place_order", classification: "irreversible", inverse_action: null, note: null },
];

export function RevClassesShowcase() {
  const { ref, inView } = useInViewOnce<HTMLDivElement>();

  const grouped = useMemo(() => {
    const g: Record<string, Rule[]> = { idempotent: [], reversible: [], compensable: [], pivot: [], irreversible: [] };
    for (const r of RULES) g[r.classification]?.push(r);
    return g;
  }, []);
  const rho = RULES.filter((r) => FREE.includes(r.classification)).length / RULES.length;

  return (
    <div ref={ref}>
      <ShowcaseFrame>
        <div className="flex h-11 items-center border-b border-border bg-surface px-4">
          <span className="text-[13px] font-medium text-foreground">Reversibility</span>
        </div>
        <div className="bg-background px-4 py-4">
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <ReversibilityRatioCard rho={inView ? rho : 0} />
            <ExecutionCoverage rules={inView ? RULES : []} />
          </div>
          <h2 className="mb-2 mt-5 text-[11px] font-semibold uppercase tracking-wider text-faint">Action space by class</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {ORDER.map((c) => (
              <ClassCard key={c} c={c} count={grouped[c]!.length} rules={grouped[c]!} />
            ))}
          </div>
        </div>
      </ShowcaseFrame>
    </div>
  );
}

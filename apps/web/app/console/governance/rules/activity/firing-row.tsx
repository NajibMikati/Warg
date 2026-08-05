"use client";

/*
 * Firing row. One row of the Governance ▸ Rule activity log. Extracted so the
 * console log and the marketing product page render the SAME cells. The console
 * wraps these cells in a <Link> to the triggering event; the marketing surface
 * renders them in a plain (non-interactive) row.
 */

import { ArrowSquareOut } from "@phosphor-icons/react";
import { OutcomeBadge, OP_GLYPH, type Outcome, type Operator } from "../shared";

export interface Firing {
  event_id: string;
  rule_id: string;
  rule_label: string;
  agent_id: string;
  action: string;
  outcome: Outcome;
  field: string | null;
  operator: Operator | null;
  threshold: number | null;
  observed?: number;
  timestamp: string;
}

export const FIRING_GRID = "grid grid-cols-[120px_minmax(0,1fr)_150px_150px_140px_40px]";

export function FiringHeader() {
  return (
    <div className={`${FIRING_GRID} border-b border-border bg-surface text-[11px] font-medium uppercase tracking-wide text-faint`}>
      <div className="px-4 py-2.5">When</div>
      <div className="px-2 py-2.5">Rule</div>
      <div className="px-2 py-2.5">Agent</div>
      <div className="px-2 py-2.5">Action</div>
      <div className="px-2 py-2.5">Verdict</div>
      <div className="px-2 py-2.5" />
    </div>
  );
}

/** The six cells of a firing row (no wrapper), shared by console + marketing. */
export function FiringCells({ f }: { f: Firing }) {
  return (
    <>
      <div className="px-4 py-2.5 text-[11.5px] tabular-nums text-muted">{fmtFiring(f.timestamp)}</div>
      <div className="min-w-0 px-2 py-2.5">
        <div className="truncate text-[12.5px] text-foreground">{f.rule_label}</div>
        {f.field && (
          <div className="truncate font-mono text-[11px] text-faint">
            {f.field} {f.operator ? OP_GLYPH[f.operator] : ""} {f.threshold}
            {f.observed !== undefined ? ` · obs ${f.observed}` : ""}
          </div>
        )}
      </div>
      {/* Agent names and timestamps are normal text; only the action TOKEN is code. */}
      <div className="truncate px-2 py-2.5 text-[11.5px] text-muted">{f.agent_id}</div>
      <div className="truncate px-2 py-2.5 font-mono text-[12px] text-foreground">{f.action}</div>
      <div className="px-2 py-2.5">
        <OutcomeBadge outcome={f.outcome} />
      </div>
      <div className="flex justify-center px-2 py-2.5 text-faint opacity-0 transition-opacity group-hover:opacity-100">
        <ArrowSquareOut size={14} />
      </div>
    </>
  );
}

export function fmtFiring(ts: string): string {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return ts;
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

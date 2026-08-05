"use client";

/*
 * RULE ACTIVITY rail. The firing detail panel, the same third tier as the
 * Runs / Reversals rails. Selecting a firing opens the fuller picture behind the
 * log row: the rule that fired, the exact condition it matched and the value it
 * saw, the agent and action, the verdict, and a deep-link to the triggering event.
 *
 * Idle (nothing selected): a quiet activity summary (count, verdict breakdown, span)
 * plus "Select a firing to inspect it."
 */

import { ArrowSquareOut } from "@phosphor-icons/react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { OUTCOME_META, OUTCOME_ORDER, OP_GLYPH, OutcomeBadge, type Outcome } from "../shared";
import { fmtFiring, type Firing } from "./firing-row";

export interface ActivitySummary {
  count: number;
  counts: Record<string, number>;
  span: string;
  /** The rule with the most firings — which guardrail is doing the work. */
  topRule: { label: string; count: number } | null;
}

/* The selected-firing detail panel. */
export function FiringRail({ f }: { f: Firing }) {
  return (
    <RailFrame title="Rule firing">
      {/* Header: the rule that fired and its verdict. */}
      <div className="flex flex-col gap-2.5 px-4 py-3.5">
        <span className="text-[13px] font-medium text-foreground [overflow-wrap:anywhere]">
          {f.rule_label}
        </span>
        <OutcomeBadge outcome={f.outcome} />
      </div>

      {/* The exact condition it matched, and the value it saw. */}
      {f.field && (
        <div className="border-t border-border px-4 py-3.5">
          <div className="mb-1.5 text-[12px] text-muted">Matched condition</div>
          <div className="font-mono text-[12.5px] text-foreground [overflow-wrap:anywhere]">
            {f.field} {f.operator ? OP_GLYPH[f.operator] : ""} {f.threshold}
          </div>
          {f.observed !== undefined && (
            <div className="mt-1.5 text-[12px] text-muted">
              observed <span className="font-mono text-foreground">{f.observed}</span>
            </div>
          )}
        </div>
      )}

      {/* Quiet facts. */}
      <dl className="flex flex-col gap-2.5 border-t border-border px-4 py-3.5">
        <Fact label="Agent" value={f.agent_id} valueClassName="font-mono text-[12px]" />
        <Fact label="Action" value={f.action} valueClassName="font-mono text-[12px]" />
        <Fact label="When" value={fmtFiring(f.timestamp)} />
      </dl>

      {/* The evidence trail. */}
      <div className="mt-auto border-t border-border px-4 py-3.5">
        <Link
          href={`/console/monitor/events?event=${encodeURIComponent(f.event_id)}`}
          className="inline-flex w-fit items-center gap-1 text-[12.5px] text-accent underline-offset-2 hover:underline"
        >
          Open triggering event <ArrowSquareOut size={12} />
        </Link>
      </div>
    </RailFrame>
  );
}

/* The idle activity summary. */
export function ActivityIdleRail({ summary }: { summary: ActivitySummary }) {
  const fired = OUTCOME_ORDER.filter((o) => (summary.counts[o] ?? 0) > 0);
  return (
    <RailFrame title="Rule activity">
      <div className="flex flex-col gap-6 p-4">
        <p className="text-[13px] text-secondary">
          {summary.count === 0
            ? "No rule firings yet."
            : `${summary.count} firing${summary.count === 1 ? "" : "s"} caught.`}
        </p>

        {fired.length > 0 && (
          <dl className="flex flex-col gap-2.5">
            {fired.map((o) => (
              <div key={o} className="flex items-baseline justify-between gap-3">
                <dt className="flex items-center gap-1.5 text-[12.5px] text-muted">
                  <span className={cn("h-1.5 w-1.5 rounded-full", OUTCOME_META[o].dot)} />
                  {OUTCOME_META[o].label}
                </dt>
                <dd className="text-[13px] tabular-nums text-foreground">{summary.counts[o]}</dd>
              </div>
            ))}
            <Fact label="Span" value={summary.span} />
          </dl>
        )}

        {/* Which guardrail does the work — a single fact, not a chart. */}
        {summary.topRule && summary.count > summary.topRule.count && (
          <p className="text-[12.5px] leading-relaxed text-secondary">
            <span className="font-medium text-foreground">{summary.topRule.label}</span> caught{" "}
            {summary.topRule.count} of {summary.count} — your busiest rule.
          </p>
        )}

        <p className="text-[12px] leading-relaxed text-muted">Select a firing to inspect it.</p>
      </div>
    </RailFrame>
  );
}

/* Shared rail chrome (mirrors the Reversals / Checkpoints rails). */

function RailFrame({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-full flex-col">
      <div className="flex h-12 shrink-0 items-center border-b border-border px-4 text-[13px] font-medium">
        {title}
      </div>
      {children}
    </div>
  );
}

function Fact({
  label,
  value,
  valueClassName,
}: {
  label: string;
  value: string;
  valueClassName?: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="shrink-0 text-[12.5px] text-muted">{label}</dt>
      <dd className={cn("min-w-0 truncate text-[13px] text-foreground", valueClassName)}>{value}</dd>
    </div>
  );
}

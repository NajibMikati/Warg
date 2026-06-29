"use client";

/*
 * GOVERNANCE → RULE ACTIVITY — page thesis (read-only log on the page ground).
 *   JOB:      prove the rules work — see every time a guardrail CAUGHT a real event.
 *   ANSWER:   a filterable log; each row is the rule that fired + the condition it
 *             matched, with the agent, action, verdict, and time.
 *   NEXT:     open the triggering event's evidence (the whole row is the link).
 *   SUPPRESS: the matcher mechanics down to one quiet footer line — these are
 *             replayed over real evidence with the gateway's own matcher.
 *
 * Recomposed to the signed-off Linear template: flowing ListRows on the page ground
 * (no column grid, no per-row dividers), edge-anchored props, a quiet Segmented
 * verdict filter. The shared firing cells (firing-row.tsx) are left untouched for
 * the marketing product page; the console builds its rows from primitives.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowSquareOut, ArrowsClockwise } from "@phosphor-icons/react";
import { Skeleton } from "@/components/ui/skeleton";
import { Segmented } from "@/components/console/segmented";
import { ListProps, ListRow, ListView, Prop } from "@/components/console/list";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";
import { OUTCOME_META, OUTCOME_ORDER, OP_GLYPH, OutcomeBadge, type Outcome } from "../rules/shared";
import { fmtFiring, type Firing } from "./firing-row";

export default function ActivityPage() {
  const [firings, setFirings] = useState<Firing[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Outcome | "all">("all");

  const load = useCallback(() => {
    fetch(`/api/governance/activity?account_id=${ACCOUNT}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setFirings((d.firings ?? []) as Firing[]))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 12000);
    return () => clearInterval(t);
  }, [load]);

  const shown = useMemo(
    () => (filter === "all" ? firings : firings.filter((f) => f.outcome === filter)),
    [firings, filter],
  );

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const f of firings) c[f.outcome] = (c[f.outcome] ?? 0) + 1;
    return c;
  }, [firings]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-8">
        <span className="text-[13px] font-medium">Rule activity</span>
        {!loading && firings.length > 0 && (
          <span className="text-[12px] tabular-nums text-muted">{firings.length} caught</span>
        )}
        <button
          onClick={load}
          aria-label="Refresh"
          className="ml-auto grid h-7 w-7 place-items-center rounded-md text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.04] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          <ArrowsClockwise size={14} />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
        <div className="w-full max-w-[1040px] px-8 py-7">
          {/* Outcome view filter — quiet Segmented (inset wash), not loud filled chips.
              Only outcomes that have actually fired appear, so an empty log never reads
              as a row of zero-count template chips. Client-side view filter only. */}
          {firings.length > 0 && (
            <div className="mb-3 px-1">
              <Segmented<Outcome | "all">
                value={filter}
                onChange={setFilter}
                ariaLabel="Filter by verdict"
                options={[
                  {
                    value: "all",
                    label: (
                      <span className="inline-flex items-center gap-1.5">
                        All <span className="tabular-nums text-faint">{firings.length}</span>
                      </span>
                    ),
                  },
                  ...OUTCOME_ORDER.filter((o) => (counts[o] ?? 0) > 0).map((o) => ({
                    value: o,
                    label: (
                      <span className="inline-flex items-center gap-1.5">
                        <span className={cn("h-1.5 w-1.5 rounded-full", OUTCOME_META[o].dot)} />
                        {OUTCOME_META[o].label}
                        <span className="tabular-nums text-faint">{counts[o] ?? 0}</span>
                      </span>
                    ),
                  })),
                ]}
              />
            </div>
          )}

          {loading ? (
            <div className="flex flex-col gap-2.5 px-2 py-1">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-6 w-full" />
              ))}
            </div>
          ) : shown.length === 0 ? (
            <p className="px-2 py-16 max-w-2xl text-[13px] leading-relaxed text-muted">
              No rule firings yet. When a rule matches real traffic it shows up here, linked to the
              triggering event.
            </p>
          ) : (
            <ListView>
              {shown.map((f, i) => (
                <ListRow
                  key={`${f.rule_id}-${f.event_id}-${i}`}
                  href={`/console/monitor/events?event=${encodeURIComponent(f.event_id)}`}
                  className="group"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate text-[13px] text-foreground">{f.rule_label}</span>
                    {f.field && (
                      <span className="truncate font-mono text-[11.5px] text-faint">
                        {f.field} {f.operator ? OP_GLYPH[f.operator] : ""} {f.threshold}
                        {f.observed !== undefined ? ` · obs ${f.observed}` : ""}
                      </span>
                    )}
                  </div>
                  <ListProps>
                    <Prop mono priority="md" className="text-muted">
                      {f.agent_id}
                    </Prop>
                    <Prop mono priority="md" className="text-foreground">
                      {f.action}
                    </Prop>
                    <OutcomeBadge outcome={f.outcome} />
                    <Prop className="tabular-nums text-faint">{fmtFiring(f.timestamp)}</Prop>
                    <ArrowSquareOut
                      size={13}
                      className="text-faint opacity-0 transition-opacity group-hover:opacity-100"
                    />
                  </ListProps>
                </ListRow>
              ))}
            </ListView>
          )}
        </div>
      </div>

      <div className="flex h-9 shrink-0 items-center justify-between border-t border-border px-8 text-[12px] text-muted">
        <span className="tabular-nums">{shown.length} firing{shown.length === 1 ? "" : "s"}</span>
        <span className="text-[11px] text-faint">replayed over recent evidence</span>
      </div>
    </div>
  );
}

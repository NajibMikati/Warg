"use client";

/*
 * GOVERNANCE → ACTIVITY — proof the rules work.
 *
 * A filterable log of every time a guardrail rule CAUGHT a real event: when, the
 * rule, the agent + action, the verdict, and a link to the triggering event's
 * evidence. Recent events are replayed through the authored rules with the SAME
 * matcher the gateway uses — honest analytics over real evidence, not a sim.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowsClockwise, ArrowSquareOut, FunnelSimple } from "@phosphor-icons/react";
import { Skeleton } from "@/components/ui/skeleton";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";
import { OUTCOME_META, OUTCOME_ORDER, OutcomeBadge, OP_GLYPH, type Outcome, type Operator } from "../rules/shared";

interface Firing {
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
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-surface px-4">
        <span className="text-[13px] font-medium">Rule activity</span>
        <button
          onClick={load}
          aria-label="Refresh"
          className="ml-auto grid h-[26px] w-[26px] place-items-center rounded-md border border-border bg-card text-muted outline-none transition-colors hover:border-border-strong hover:text-foreground"
        >
          <ArrowsClockwise size={14} />
        </button>
      </div>

      {/* Outcome filter chips. Only show outcomes that have actually fired, so an
          empty log never reads as a row of zero-count template chips. */}
      {firings.length > 0 && (
        <div className="flex shrink-0 items-center gap-1.5 border-b border-border px-4 py-2">
          <FunnelSimple size={13} className="text-faint" />
          <Chip label="All" count={firings.length} active={filter === "all"} onClick={() => setFilter("all")} />
          {OUTCOME_ORDER.filter((o) => (counts[o] ?? 0) > 0).map((o) => (
            <Chip
              key={o}
              label={OUTCOME_META[o].label}
              count={counts[o] ?? 0}
              dot={OUTCOME_META[o].dot}
              active={filter === o}
              onClick={() => setFilter(o)}
            />
          ))}
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-auto">
        <div className="grid grid-cols-[120px_minmax(0,1fr)_150px_150px_140px_40px] border-b border-border bg-surface text-[11px] font-medium uppercase tracking-wide text-faint">
          <div className="px-4 py-2.5">When</div>
          <div className="px-2 py-2.5">Rule</div>
          <div className="px-2 py-2.5">Agent</div>
          <div className="px-2 py-2.5">Action</div>
          <div className="px-2 py-2.5">Verdict</div>
          <div className="px-2 py-2.5" />
        </div>

        {loading ? (
          <div className="flex flex-col">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="border-b border-border px-4 py-3">
                <Skeleton className="h-4 w-full" />
              </div>
            ))}
          </div>
        ) : shown.length === 0 ? (
          <div className="px-4 py-16 text-center text-[13px] text-muted">
            No rule firings yet. When a rule matches real traffic it shows up here, linked to the
            triggering event.
          </div>
        ) : (
          shown.map((f, i) => (
            <Link
              key={`${f.rule_id}-${f.event_id}-${i}`}
              href={`/console/monitor/events?event=${encodeURIComponent(f.event_id)}`}
              className="group grid grid-cols-[120px_minmax(0,1fr)_150px_150px_140px_40px] items-center border-b border-border transition-colors hover:bg-foreground/[0.03]"
            >
              <div className="px-4 py-2.5 font-mono text-[11.5px] tabular-nums text-muted">{fmt(f.timestamp)}</div>
              <div className="min-w-0 px-2 py-2.5">
                <div className="truncate text-[12.5px] text-foreground">{f.rule_label}</div>
                {f.field && (
                  <div className="truncate font-mono text-[11px] text-faint">
                    {f.field} {f.operator ? OP_GLYPH[f.operator] : ""} {f.threshold}
                    {f.observed !== undefined ? ` · obs ${f.observed}` : ""}
                  </div>
                )}
              </div>
              <div className="truncate px-2 py-2.5 font-mono text-[11.5px] text-muted">{f.agent_id}</div>
              <div className="truncate px-2 py-2.5 font-mono text-[12px] text-foreground">{f.action}</div>
              <div className="px-2 py-2.5">
                <OutcomeBadge outcome={f.outcome} />
              </div>
              <div className="flex justify-center px-2 py-2.5 text-faint opacity-0 transition-opacity group-hover:opacity-100">
                <ArrowSquareOut size={14} />
              </div>
            </Link>
          ))
        )}
      </div>

      <div className="flex h-9 shrink-0 items-center justify-between border-t border-border bg-surface px-3 text-[12px] text-muted">
        <span className="tabular-nums">{shown.length} firing{shown.length === 1 ? "" : "s"}</span>
        <span className="text-[11px] text-faint">replayed over recent evidence</span>
      </div>
    </div>
  );
}

function Chip({
  label,
  count,
  active,
  dot,
  onClick,
}: {
  label: string;
  count: number;
  active: boolean;
  dot?: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "flex h-[26px] items-center gap-1.5 rounded-md border px-2 text-[12px] outline-none transition-colors",
        active
          ? "border-accent/40 bg-accent/[0.08] text-foreground"
          : "border-border bg-card text-muted hover:border-border-strong hover:text-foreground",
      )}
    >
      {dot && <span className={cn("h-1.5 w-1.5 rounded-full", dot)} />}
      {label}
      <span className="font-mono text-[11px] tabular-nums text-faint">{count}</span>
    </button>
  );
}

function fmt(ts: string): string {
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

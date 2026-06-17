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
import { ArrowsClockwise, FunnelSimple } from "@phosphor-icons/react";
import { Skeleton } from "@/components/ui/skeleton";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";
import { OUTCOME_META, OUTCOME_ORDER, type Outcome } from "../rules/shared";
import { FIRING_GRID, FiringCells, FiringHeader, type Firing } from "./firing-row";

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
        <FiringHeader />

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
              className={cn(FIRING_GRID, "group items-center border-b border-border transition-colors hover:bg-foreground/[0.03]")}
            >
              <FiringCells f={f} />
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

"use client";

/*
 * MONITOR ▸ RUNS — the run-level list.
 *
 * A run is a first-class, queryable OBSERVE entity: one agent execution, derived
 * from the event chain (never stored). This page reads /api/runs (which derives
 * runs via lib/run) and lists them — agent, goal, when, duration, steps, cost,
 * integrity, status — each row linking to its own run page.
 *
 * Composed in the console list & row grammar (components/console/list): a row is
 * a flexing identity (agent_id + goal) plus firm property chips (status,
 * integrity, started, cost, steps, held/undos), not a column grid. Whole row is
 * the link target; the wash is the only affordance. See DESIGN.md.
 */

import { useCallback, useEffect, useState } from "react";
import { ArrowsClockwise, Path, ShieldCheck, ShieldWarning } from "@phosphor-icons/react";
import { ListIdentity, ListProps, ListRow, ListView, Prop } from "@/components/console/list";
import { Skeleton } from "@/components/ui/skeleton";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { fmtDuration } from "@/lib/event-format";
import { fmtUsd } from "@/lib/cost";
import { cn } from "@/lib/utils";
import Link from "next/link";
import type { RunStatus, RunSummary } from "@/lib/run";

const STATUS_FILTERS: { value: "" | RunStatus; label: string }[] = [
  { value: "", label: "All" },
  { value: "active", label: "Active" },
  { value: "completed", label: "Completed" },
  { value: "failed", label: "Failed" },
];

/** Compact relative age: "just now" / "5m" / "3h" / "2 days". */
function relTime(iso: string): string {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.round(h / 24);
  return `${d} day${d === 1 ? "" : "s"}`;
}

export default function RunsPage() {
  const [status, setStatus] = useState<"" | RunStatus>("");
  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const load = useCallback(
    async (cursor?: string) => {
      const p = new URLSearchParams({ account_id: ACCOUNT, limit: "25" });
      if (status) p.set("status", status);
      if (cursor) p.set("cursor", cursor);
      const res = await fetch(`/api/runs?${p.toString()}`, { cache: "no-store" });
      const data = (await res.json()) as { runs?: RunSummary[]; nextCursor?: string | null };
      return { runs: data.runs ?? [], nextCursor: data.nextCursor ?? null };
    },
    [status],
  );

  useEffect(() => {
    let alive = true;
    setLoading(true);
    load()
      .then((d) => {
        if (!alive) return;
        setRuns(d.runs);
        setNextCursor(d.nextCursor);
      })
      .catch(() => {})
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [load]);

  const loadMore = async () => {
    if (!nextCursor) return;
    setLoadingMore(true);
    try {
      const d = await load(nextCursor);
      setRuns((prev) => [...prev, ...d.runs]);
      setNextCursor(d.nextCursor);
    } finally {
      setLoadingMore(false);
    }
  };

  const refresh = () => {
    setLoading(true);
    load()
      .then((d) => {
        setRuns(d.runs);
        setNextCursor(d.nextCursor);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-surface px-4">
        <Path size={15} className="text-muted" />
        <span className="text-[13px] font-medium">Runs</span>
        <span className="h-4 w-px bg-border" />
        <div className="flex h-[26px] items-center rounded-md border border-border bg-card p-0.5">
          {STATUS_FILTERS.map((o) => (
            <button
              key={o.value || "all"}
              type="button"
              onClick={() => setStatus(o.value)}
              aria-pressed={status === o.value}
              className={cn(
                "h-full rounded-[4px] px-2.5 text-[12px] outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-accent/50",
                status === o.value
                  ? "bg-accent/[0.1] font-medium text-accent"
                  : "text-muted [@media(hover:hover)and(pointer:fine)]:hover:text-foreground",
              )}
            >
              {o.label}
            </button>
          ))}
        </div>
        <button
          onClick={refresh}
          aria-label="Refresh"
          className="ml-auto grid h-[26px] w-[26px] place-items-center rounded-md border border-border bg-card text-muted outline-none transition-colors duration-150 hover:border-border-strong hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          <ArrowsClockwise size={14} />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        <div className="mx-auto w-full max-w-[1100px] p-4">
          {loading && runs.length === 0 ? (
            <ListView>
              {Array.from({ length: 10 }).map((_, i) => (
                <div key={i} className="flex min-h-11 items-center gap-3 px-4 py-3">
                  <Skeleton className="h-3.5 w-40" />
                  <Skeleton className="ml-auto hidden h-3.5 w-16 lg:block" />
                  <Skeleton className="hidden h-3.5 w-20 lg:block" />
                </div>
              ))}
            </ListView>
          ) : runs.length === 0 ? (
            <EmptyState />
          ) : (
            <ListView>
              {runs.map((run) => (
                <ListRow
                  key={run.key}
                  href={`/console/monitor/runs/${encodeURIComponent(run.id)}`}
                >
                  <ListIdentity>
                    <span className="truncate font-mono text-[12.5px] text-foreground">
                      {run.agent_id}
                    </span>
                    {!run.by_session && (
                      <span className="shrink-0 rounded bg-foreground/[0.06] px-1 py-px text-[9px] uppercase text-muted">
                        grouped
                      </span>
                    )}
                    {run.intent && (
                      <span className="truncate text-[12.5px] text-muted">{run.intent}</span>
                    )}
                  </ListIdentity>
                  <ListProps>
                    <RunStatusPill status={run.status} />
                    <RunIntegrityProp integrity={run.integrity} />
                    <Prop mono priority="md" className="text-muted">
                      {relTime(run.started_at)}
                    </Prop>
                    <Prop mono priority="lg" className="text-muted">
                      {fmtDuration(run.started_at, run.ended_at)}
                    </Prop>
                    <Prop mono priority="lg" className="text-muted">
                      {run.action_count} step{run.action_count === 1 ? "" : "s"}
                    </Prop>
                    {run.approval_count > 0 && (
                      <Prop mono priority="lg" className="text-foreground">
                        {run.approval_count} held
                      </Prop>
                    )}
                    {run.undo_count > 0 && (
                      <Prop mono priority="lg" className="text-foreground">
                        {run.undo_count} undo{run.undo_count === 1 ? "" : "s"}
                      </Prop>
                    )}
                    <Prop mono priority="md" className={run.cost_usd === 0 ? "text-faint" : "text-foreground"}>
                      {fmtUsd(run.cost_usd)}
                    </Prop>
                  </ListProps>
                </ListRow>
              ))}
            </ListView>
          )}
        </div>
      </div>

      <div className="flex h-9 shrink-0 items-center justify-between border-t border-border bg-surface px-3 text-[12px] text-muted">
        <span className="tabular-nums">
          {runs.length} run{runs.length === 1 ? "" : "s"}
          {nextCursor ? "+" : ""}
        </span>
        {nextCursor && (
          <button
            type="button"
            onClick={() => void loadMore()}
            disabled={loadingMore}
            className="inline-flex h-[26px] items-center gap-1.5 rounded-md border border-border bg-card px-2.5 text-[12px] text-muted outline-none transition-colors duration-150 hover:border-border-strong hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50"
          >
            {loadingMore ? "Loading…" : "Load more"}
          </button>
        )}
      </div>
    </div>
  );
}

/** Integrity as a property chip: silent when clean (the quiet is what makes a
 *  tampered row pop), loud red "step N" when the chain broke. */
function RunIntegrityProp({ integrity }: { integrity: RunSummary["integrity"] }) {
  if (integrity.state !== "tampered") return null;
  return (
    <Prop className="font-medium text-tampered">
      <ShieldWarning size={13} weight="fill" /> step {integrity.step}
    </Prop>
  );
}

function RunStatusPill({ status }: { status: RunStatus }) {
  const map: Record<RunStatus, { label: string; dot: string; text: string }> = {
    active: { label: "active", dot: "bg-accent", text: "text-accent" },
    completed: { label: "completed", dot: "bg-verified", text: "text-muted" },
    failed: { label: "failed", dot: "bg-failed", text: "text-failed" },
  };
  const m = map[status];
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-[11.5px] font-medium", m.text)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", m.dot)} />
      {m.label}
    </span>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-20 text-center">
      <span className="grid h-9 w-9 place-items-center rounded-md border border-border text-faint">
        <Path size={16} />
      </span>
      <p className="text-[14px] font-medium">No runs yet</p>
      <p className="max-w-sm text-[13px] text-muted">
        Group an agent&apos;s actions with a stable{" "}
        <code className="font-mono text-foreground">session_id</code> and each execution shows up
        here as a run.
      </p>
      <Link
        href="/console/monitor/events"
        className="inline-flex items-center gap-1.5 rounded text-[12.5px] text-accent outline-none hover:underline focus-visible:ring-2 focus-visible:ring-accent/50"
      >
        <ShieldCheck size={14} /> View the event feed
      </Link>
    </div>
  );
}

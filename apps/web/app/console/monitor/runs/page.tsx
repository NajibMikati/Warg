"use client";

/*
 * MONITOR ▸ RUNS — the run-level list.
 *
 * A run is a first-class, queryable OBSERVE entity: one agent execution, derived
 * from the event chain (never stored). This page reads /api/runs (which derives
 * runs via lib/run) and lists them — agent, when, duration, the action/approval/
 * undo counts, cost, integrity, and status — each row linking to its own run
 * page. Activity stays the flat feed; this is the forest.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowsClockwise, CaretRight, Path, ShieldCheck, ShieldWarning } from "@phosphor-icons/react";
import { IntegrityBadge } from "@/components/badges";
import { SkeletonRows } from "@/components/ui/skeleton";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { fmtTime, fmtDuration } from "@/lib/event-format";
import { fmtUsd } from "@/lib/cost";
import { cn } from "@/lib/utils";
import type { RunStatus, RunSummary } from "@/lib/run";

const RUNS_GRID =
  "grid grid-cols-[44px_minmax(140px,1.2fr)_172px_84px_88px_92px_84px_96px_132px_104px]";
const COLS = [
  "agent_id",
  "started",
  "duration",
  "actions",
  "approvals",
  "undos",
  "cost",
  "integrity",
  "status",
];

const STATUS_FILTERS: { value: "" | RunStatus; label: string }[] = [
  { value: "", label: "All" },
  { value: "active", label: "Active" },
  { value: "completed", label: "Completed" },
  { value: "failed", label: "Failed" },
];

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
        <div className="min-w-[980px]">
          <div className={cn(RUNS_GRID, "h-9 bg-surface")}>
            <div className="border-b border-r border-border" />
            {COLS.map((c) => (
              <div
                key={c}
                className="flex items-center border-b border-r border-border px-3 last:border-r-0"
              >
                <span className="truncate font-mono text-[12px] font-medium text-foreground">{c}</span>
              </div>
            ))}
          </div>

          {loading && runs.length === 0 ? (
            <SkeletonRows grid={RUNS_GRID} cols={COLS.length + 1} rows={10} />
          ) : runs.length === 0 ? (
            <EmptyState />
          ) : (
            runs.map((run, i) => (
              <Link
                key={run.key}
                href={`/console/monitor/runs/${encodeURIComponent(run.id)}`}
                className={cn(
                  RUNS_GRID,
                  "h-10 outline-none transition-colors duration-100",
                  "[@media(hover:hover)and(pointer:fine)]:hover:bg-foreground/[0.03] focus-visible:bg-foreground/[0.04]",
                )}
              >
                <div className="flex items-center justify-center border-b border-r border-border text-[11px] tabular-nums text-muted">
                  {i + 1}
                </div>
                <div className="flex items-center gap-2 overflow-hidden border-b border-r border-border px-3">
                  <span className="truncate font-mono text-[12.5px]">{run.agent_id}</span>
                  {!run.by_session && (
                    <span className="shrink-0 rounded bg-foreground/[0.06] px-1 py-px text-[9px] uppercase text-muted">
                      grouped
                    </span>
                  )}
                </div>
                <div className="flex items-center overflow-hidden border-b border-r border-border px-3">
                  <span className="truncate font-mono text-[12px] text-muted">{fmtTime(run.started_at)}</span>
                </div>
                <Num>{fmtDuration(run.started_at, run.ended_at)}</Num>
                <Num>{run.action_count}</Num>
                <Num muted={run.approval_count === 0}>{run.approval_count}</Num>
                <Num muted={run.undo_count === 0}>{run.undo_count}</Num>
                <Num muted={run.cost_usd === 0}>{fmtUsd(run.cost_usd)}</Num>
                <div className="flex items-center border-b border-r border-border px-3">
                  <RunIntegrityCell integrity={run.integrity} />
                </div>
                <div className="flex items-center gap-2 border-b border-border px-3">
                  <RunStatusPill status={run.status} />
                  <CaretRight size={15} className="ml-auto shrink-0 text-muted" />
                </div>
              </Link>
            ))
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

function Num({ children, muted }: { children: React.ReactNode; muted?: boolean }) {
  return (
    <div
      className={cn(
        "flex items-center border-b border-r border-border px-3 font-mono text-[12px] tabular-nums",
        muted ? "text-faint" : "text-foreground",
      )}
    >
      {children}
    </div>
  );
}

function RunIntegrityCell({ integrity }: { integrity: RunSummary["integrity"] }) {
  if (integrity.state === "tampered") {
    return (
      <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-tampered">
        <ShieldWarning size={13} weight="fill" /> step {integrity.step}
      </span>
    );
  }
  if (integrity.state === "intact") {
    return <IntegrityBadge valid={true} />;
  }
  return <IntegrityBadge valid={null} />;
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

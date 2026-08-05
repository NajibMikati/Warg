"use client";

/*
 * RUNS — page thesis (Linear "List + rail" archetype; this dictates the layout).
 *   JOB:      verify agent runs are intact, and spot the ones that were tampered with.
 *   ANSWER:   which runs are clean vs broken — and WHERE a broken one broke (the break step).
 *   NEXT:     open a run → inspect its event timeline / hash chain in the rail.
 *   SUPPRESS: cost + duration + status metadata (present but quiet), filters, machine detail until selected.
 *
 * Integrity is the loudest signal and the only rationed color (DESIGN §2): the
 * leading StatusGlyph carries clean-vs-broken pre-attentively, and a tampered run
 * adds ONE red property — "broke at step N" — naming where the chain broke. A page
 * of clean runs is calm green checks + grey; a tampered run jumps out without being
 * read. Everything else (steps · duration · cost) is quiet grey Inter + tabular-nums.
 *
 * Composition: the console list & row grammar (components/console/list) — flowing
 * rows on the page ground, no boxed grid / index / chevron; the whole-row wash is the
 * affordance. Newest-first, DAY-GROUPED under sticky "Today · 12" bands and
 * virtualized (GroupedVirtuoso — the Activity register); cursor pages load via
 * endReached, so pagination is invisible. Selecting a row opens the run detail
 * (header + integrity line + event timeline) in the frame's locked 280px rail;
 * the full /[id] page remains the deep dive (Graph / Replay / Reverse / Evidence).
 *
 * Layout (Linear law): list width is content-driven — Runs carries more columns than
 * Approvals, so it caps wider (~1200px) where its row content naturally ends, docked
 * left; the 280px rail is fixed right; only the whitespace between them flexes.
 */

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GroupedVirtuoso, type GroupedVirtuosoHandle } from "react-virtuoso";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowsClockwise, Path, ShieldWarning } from "@phosphor-icons/react";
import { AgentSelect } from "@/components/console/agent-select";
import { Segmented } from "@/components/console/segmented";
import { StatusGlyph } from "@/components/console/status-glyph";
import { ListIdentity, ListProps, ListRow, Prop } from "@/components/console/list";
import { ConsoleRail, useConsoleRail } from "@/components/console/rail";
import { Skeleton } from "@/components/ui/skeleton";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { fmtDuration } from "@/lib/event-format";
import { fmtUsd } from "@/lib/cost";
import { cn } from "@/lib/utils";
import type { RunSummary } from "@/lib/run";
import { RunRail, RunsIdleRail, integrityGlyph, type RunsSummary } from "./run-rail";

const VIEWS = [
  { value: "all", label: "All" },
  { value: "tampered", label: "Tampered" },
] as const;
type View = (typeof VIEWS)[number]["value"];

/** Stable DOM id for a run row (so a returning selection can scroll into view). */
function rowDomId(runId: string): string {
  return `run-row-${runId}`;
}

/** The row's human identity — what the run was ABOUT, the thing that VARIES.
 *  Leads with the declared session goal; falls back to a derived shape (the LIST
 *  summary has no events, so no action_type — never an empty identity though). */
function runLabel(run: RunSummary): string {
  const intent = run.intent?.trim();
  if (intent) return intent;
  if (run.action_count > 0) return `${run.action_count}-step run`;
  return `${run.event_count}-event run`;
}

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

/** Clock time for a row — the DAY lives in the group header (the Linear
 *  grouped-list register, same as Activity). */
function clockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

/** Calendar-day label for the sticky group band. */
function dayLabel(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diffDays = Math.round((startOf(now) - startOf(d)) / 86_400_000);
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}),
  });
}

// useSearchParams (the sticky-selection ?run=<id> state) needs a Suspense
// boundary so the route can prerender without a CSR bailout (Next 14).
export default function RunsPage() {
  return (
    <Suspense fallback={<div className="flex h-full flex-col" />}>
      <RunsView />
    </Suspense>
  );
}

function RunsView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  // URL is the source of truth for selection, so it survives the drill-in to
  // /runs/[id] and the BACK trip home (in-memory state would be wiped by the
  // route change — that was the bug). Master-detail: sticky until changed.
  const selectedId = searchParams.get("run");

  const [view, setView] = useState<View>("all");
  const [agent, setAgent] = useState("");
  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  // The frame's rail slot — open the <1024px drawer through a ref so the row
  // select handler stays referentially stable (the rail payload is memoized).
  const { openRail } = useConsoleRail();
  const openRef = useRef(openRail);
  openRef.current = openRail;

  const load = useCallback(
    async (cursor?: string) => {
      const p = new URLSearchParams({ account_id: ACCOUNT, limit: "25" });
      if (agent) p.set("agent_id", agent);
      if (cursor) p.set("cursor", cursor);
      const res = await fetch(`/api/runs?${p.toString()}`, { cache: "no-store" });
      const data = (await res.json()) as { runs?: RunSummary[]; nextCursor?: string | null };
      return { runs: data.runs ?? [], nextCursor: data.nextCursor ?? null };
    },
    [agent],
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

  // "Tampered" filters the loaded runs on their already-computed integrity (the
  // summary carries it). Honest — integrity is real data, not a fabricated range;
  // scoped to loaded pages until the backend can filter by integrity server-side.
  const shown = useMemo(
    () => (view === "tampered" ? runs.filter((r) => r.integrity.state === "tampered") : runs),
    [runs, view],
  );

  // Day groups (the Linear grouped-list register, same as Activity): runs arrive
  // newest-first, so one linear scan yields ordered contiguous groups.
  const dayGroups = useMemo(() => {
    const groups: { label: string; count: number }[] = [];
    let last = "";
    for (const r of shown) {
      const label = dayLabel(r.started_at);
      if (label !== last) {
        groups.push({ label, count: 1 });
        last = label;
      } else {
        groups[groups.length - 1].count += 1;
      }
    }
    return groups;
  }, [shown]);

  // Run-set facts for the idle rail summary, over the full loaded set (so "N
  // tampered" stays meaningful even while the Tampered view is active).
  const summary = useMemo<RunsSummary | null>(() => {
    if (runs.length === 0) return null;
    const tampered = runs.filter((r) => r.integrity.state === "tampered").length;
    const agentSet = new Set(runs.map((r) => r.agent_id));
    const oldest = Math.min(...runs.map((r) => new Date(r.started_at).getTime()));
    return {
      count: runs.length,
      tampered,
      agents: agentSet.size,
      // Say the agent ONCE here when it's constant (so the rows don't have to).
      agentName: agentSet.size === 1 ? [...agentSet][0] : null,
      oldestAge: Number.isFinite(oldest) ? relTime(new Date(oldest).toISOString()) : null,
    };
  }, [runs]);

  // Agent is a row-level signal ONLY when it varies; with one agent it's a global
  // fact (stated once in the idle rail), so it leaves the rows entirely.
  const multiAgent = useMemo(() => new Set(runs.map((r) => r.agent_id)).size > 1, [runs]);

  const select = useCallback(
    (id: string) => {
      if (id !== selectedId) {
        router.replace(`${pathname}?run=${encodeURIComponent(id)}`, { scroll: false });
      }
      openRef.current();
    },
    [router, pathname, selectedId],
  );

  // On return from the deep dive (?run=<id> in the URL), land the user back on the
  // run they were inspecting — scroll it into view once the list has resolved.
  // Virtualized rows may not be in the DOM, so fall back to Virtuoso's index.
  const virtuosoRef = useRef<GroupedVirtuosoHandle>(null);
  // Virtuoso needs the real scroll element (state, not ref: it must re-render
  // once the element exists on first mount).
  const [scrollParent, setScrollParent] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!selectedId || loading) return;
    const el = document.getElementById(rowDomId(selectedId));
    if (el) {
      el.scrollIntoView({ block: "nearest" });
      return;
    }
    const idx = shown.findIndex((r) => r.id === selectedId);
    if (idx >= 0) virtuosoRef.current?.scrollToIndex({ index: idx, align: "center" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, loading, runs]);

  // The rail payload — memoized so the registered node is referentially stable
  // across the context-driven re-renders (a fresh node each time would loop).
  const railInner = useMemo(() => {
    if (selectedId) return <RunRail runId={selectedId} />;
    if (summary) return <RunsIdleRail summary={summary} />;
    return null;
  }, [selectedId, summary]);

  return (
    <div className="flex h-full flex-col">
      {/* Toolbar — on the canvas (no fill), one hairline under it. Title at the
          column's left edge; the triage view + agent filter are tertiary (quiet). */}
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-8">
        <span className="text-[13px] font-medium">Runs</span>
        {runs.length > 0 && (
          <span className="text-[12px] tabular-nums text-muted">
            {runs.length}
            {nextCursor ? "+" : ""} run{runs.length === 1 ? "" : "s"}
          </span>
        )}
        <div className="ml-auto flex items-center gap-2">
          <Segmented<View> value={view} onChange={setView} options={[...VIEWS]} ariaLabel="Filter runs" />
          <AgentSelect value={agent} onChange={setAgent} />
          <button
            onClick={refresh}
            aria-label="Refresh"
            className="grid h-7 w-7 place-items-center rounded-md text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.04] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
          >
            <ArrowsClockwise size={14} />
          </button>
        </div>
      </div>

      {/* The run list (LIST archetype). Rows are real aligned columns: the integrity
          glyph leads, identity (agent + goal) flexes, and the right cluster holds the
          one loud property (the break chip) ahead of the quiet steps · duration · cost.
          Content-driven width (~1200px), left-docked; the 280px rail is fixed right; the
          whitespace between flexes with the viewport (the only variable element). */}
      <div ref={setScrollParent} className="min-h-0 flex-1 overflow-auto">
        <div className="w-full px-8 py-6">
          {loading && runs.length === 0 ? (
            <div className="flex flex-col gap-2.5 px-2">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="h-6 w-full" />
              ))}
            </div>
          ) : shown.length === 0 ? (
            <EmptyState view={view} agent={agent} hasRuns={runs.length > 0} />
          ) : (
            /* Virtualized + day-grouped (react-virtuoso GroupedVirtuoso — the
               same register as Activity): sticky "Today · 12" bands carry WHEN,
               rows carry clock time. endReached replaces the "Load more" button:
               the cursor page loads as the list bottom approaches — pagination
               the user never has to think about. */
            scrollParent && (
              <GroupedVirtuoso
                ref={virtuosoRef}
                groupCounts={dayGroups.map((g) => g.count)}
                customScrollParent={scrollParent}
                computeItemKey={(i) => shown[i]?.key ?? i}
                endReached={() => {
                  if (nextCursor && !loadingMore) void loadMore();
                }}
                groupContent={(gi) => (
                  <div className="flex items-baseline gap-2 bg-background pb-1.5 pt-3 first:pt-0">
                    <span className="text-[12px] font-medium text-foreground">
                      {dayGroups[gi].label}
                    </span>
                    <span className="text-[11.5px] tabular-nums text-faint">
                      {dayGroups[gi].count}
                    </span>
                  </div>
                )}
                components={{
                  Footer: () =>
                    nextCursor ? (
                      <div className="px-2 py-2.5 text-[12px] text-faint">
                        {loadingMore ? "Loading more runs…" : "Scroll for more"}
                      </div>
                    ) : null,
                }}
                itemContent={(i) => {
                  const run = shown[i];
                  if (!run) return null;
                  const isActive = run.id === selectedId;
                  const integrity = run.integrity;
                  return (
                  <ListRow
                    id={rowDomId(run.id)}
                    onClick={() => select(run.id)}
                    selected={isActive}
                    ariaCurrent={isActive}
                  >
                    <ListIdentity className="gap-2.5">
                      <StatusGlyph state={integrityGlyph(run.integrity)} dense />
                      {/* IDENTITY leads with what the run was ABOUT (intent), the
                          differentiator. Agent is a global fact in the single-agent
                          demo (stated once in the idle rail) — it returns here as a
                          quiet secondary only when more than one agent is present. */}
                      <span className="min-w-0 flex-1 truncate text-[13px] text-foreground">
                        {runLabel(run)}
                      </span>
                      {multiAgent && (
                        <span className="shrink-0 truncate text-[12px] text-faint">
                          {run.agent_id}
                        </span>
                      )}
                    </ListIdentity>
                    <ListProps>
                      {/* PRIMARY property — the one loud chip: where the chain broke. */}
                      {integrity.state === "tampered" && (
                        <Prop className="font-medium text-tampered">
                          <ShieldWarning size={13} weight="fill" /> broke at step {integrity.step}
                        </Prop>
                      )}
                      {/* Quiet metadata (Inter + tabular-nums; never mono — not code).
                          Zero values are OMITTED, not printed: "2-event run · 0 steps ·
                          0ms" reads broken; a model-only run simply has no step count,
                          and a same-instant run has no duration worth stating. */}
                      {run.action_count > 0 && (
                        <Prop priority="md" className="tabular-nums text-muted">
                          {run.action_count} step{run.action_count === 1 ? "" : "s"}
                        </Prop>
                      )}
                      {new Date(run.ended_at).getTime() > new Date(run.started_at).getTime() && (
                        <Prop priority="lg" className="tabular-nums text-muted">
                          {fmtDuration(run.started_at, run.ended_at)}
                        </Prop>
                      )}
                      <Prop
                        priority="lg"
                        className={cn("tabular-nums", run.cost_usd === 0 ? "text-faint" : "text-muted")}
                      >
                        {fmtUsd(run.cost_usd)}
                      </Prop>
                      {run.approval_count > 0 && (
                        <Prop priority="lg" className="tabular-nums text-muted">
                          {run.approval_count} held
                        </Prop>
                      )}
                      {run.undo_count > 0 && (
                        <Prop priority="lg" className="tabular-nums text-muted">
                          {run.undo_count} undo{run.undo_count === 1 ? "" : "s"}
                        </Prop>
                      )}
                      {run.status !== "completed" && (
                        <Prop priority="md" className="text-muted">
                          {run.status}
                        </Prop>
                      )}
                      <Prop className="tabular-nums text-faint">{clockTime(run.started_at)}</Prop>
                    </ListProps>
                  </ListRow>
                  );
                }}
              />
            )
          )}
        </div>
      </div>

      {/* Hand the run detail / idle summary to the frame's rail slot. */}
      <ConsoleRail>{railInner}</ConsoleRail>
    </div>
  );
}

/** Authored empty state — quiet text on the page ground, naming what would be here. */
function EmptyState({ view, agent, hasRuns }: { view: View; agent: string; hasRuns: boolean }) {
  if (view === "tampered" && hasRuns) {
    return (
      <div className="px-2 py-12">
        <p className="flex items-center gap-2 text-[14px] font-medium text-foreground">
          <StatusGlyph state="verified" dense tooltip={false} />
          No tampered runs
        </p>
        <p className="mt-1 max-w-md text-[13px] text-muted">
          Every loaded run&apos;s hash chain verifies intact. A run that was altered would surface
          here with the step where its chain broke.
        </p>
      </div>
    );
  }
  return (
    <div className="px-2 py-12">
      <p className="flex items-center gap-2 text-[14px] font-medium text-foreground">
        <Path size={16} className="text-faint" />
        {agent ? "No runs for this agent" : "No runs yet"}
      </p>
      <p className="mt-1 max-w-md text-[13px] text-muted">
        Group an agent&apos;s actions with a stable{" "}
        <code className="font-mono text-foreground">session_id</code> and each execution shows up
        here as a run — a verifiable, hash-chained record.
      </p>
    </div>
  );
}

"use client";

/*
 * EVENTS VIEW — the Studio "Table Editor" grid for events, reused in two places:
 *   • /console/monitor/events        → all of the account's agents.
 *   • /console/monitor/agents/[id]   → locked to one agent (fixedAgentId).
 *
 * SEARCH + FILTERING
 * ------------------
 * Everything is scoped BY ACCOUNT first. Above the table sit a debounced search
 * box and a row of filter controls (Agent / Action type / Status multi-selects,
 * Integrity + Time-range pills). Filters combine AND across categories, OR
 * within one. All of it is SERVER-SIDE against Supabase (search via ilike OR,
 * multi-select via IN, time via a timestamp lower-bound) and paginated, so it
 * scales past tens of thousands of rows. State is mirrored into the URL query
 * string, so a filtered view is shareable and survives refresh.
 *
 * The one exception is Integrity: it is a RECOMPUTED verdict (from /api/verify),
 * not a stored column, so it can't be a Supabase predicate. It is applied as a
 * refinement over the already-verified current page (and reported as such).
 *
 * Integrity is recomputed via /api/verify (never trusted). Live feed uses
 * Supabase Realtime when configured, with a slow poll as fallback.
 */

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { computeHash } from "@accountability/core/integrity";
import {
  MagnifyingGlass,
  X,
  ArrowsClockwise,
  ShieldCheck,
  ShieldWarning,
  CaretLeft,
  CaretRight,
  DownloadSimple,
  Robot,
  Tag,
  CircleDashed,
} from "@phosphor-icons/react";
import { StatusBadge, IntegrityBadge, type Status } from "@/components/badges";
import { SkeletonRows } from "@/components/ui/skeleton";
import { MultiSelect, type Option } from "@/components/multi-select";
import { EvidencePanel } from "./evidence-panel";
import { ExportSheet } from "./export-sheet";
import { RunsList, RunTimeline, RunBackButton, buildRuns, type Run } from "./runs";
import { fmtTime, summarize, captureDoor } from "@/lib/event-format";
import { eventCost, fmtUsd, fmtTokens } from "@/lib/cost";
import { getBrowserSupabase } from "@/lib/supabase-browser";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";
import type { AgentEvent } from "./types";

interface VerifyResult {
  valid: boolean;
  brokenAt: number | null;
  byId: Record<string, { valid: boolean; reason?: string }>;
}

const POLL_MS = 5000;
const PAGE_SIZE = 50;
const SEARCH_DEBOUNCE_MS = 300;

// Grid template: row-number gutter + data columns.
const GRID =
  "grid grid-cols-[48px_170px_150px_150px_minmax(240px,1fr)_130px_120px_130px]";
const COLUMNS: { key: string; type: string }[] = [
  { key: "timestamp", type: "timestamptz" },
  { key: "agent_id", type: "text" },
  { key: "action_type", type: "text" },
  { key: "summary", type: "text" },
  { key: "cost", type: "usd" },
  { key: "status", type: "text" },
  { key: "verified", type: "computed" },
];

const STATUS_OPTIONS: Option[] = [
  { value: "completed", label: "Completed" },
  { value: "blocked", label: "Blocked" },
  { value: "pending", label: "Pending" },
  { value: "failed", label: "Failed" },
];

type Integrity = "" | "verified" | "tampered";
type Range = "all" | "1h" | "24h" | "7d";

const RANGE_MS: Record<Exclude<Range, "all">, number> = {
  "1h": 60 * 60_000,
  "24h": 24 * 60 * 60_000,
  "7d": 7 * 24 * 60 * 60_000,
};
const RANGE_OPTIONS: { value: Range; label: string }[] = [
  { value: "all", label: "All time" },
  { value: "1h", label: "Last hour" },
  { value: "24h", label: "24h" },
  { value: "7d", label: "7d" },
];
const INTEGRITY_OPTIONS: { value: Integrity; label: string }[] = [
  { value: "", label: "Any" },
  { value: "verified", label: "Verified" },
  { value: "tampered", label: "Tampered" },
];

const parseList = (s: string | null): string[] =>
  s ? s.split(",").map((x) => x.trim()).filter(Boolean) : [];

/* The exported view wraps the implementation in Suspense because it reads the
 * URL via useSearchParams (a Suspense-requiring hook in the App Router). */
export function EventsView({ fixedAgentId }: { fixedAgentId?: string }) {
  return (
    <Suspense fallback={<div className="h-full bg-background" />}>
      <EventsViewInner fixedAgentId={fixedAgentId} />
    </Suspense>
  );
}

function EventsViewInner({ fixedAgentId }: { fixedAgentId?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const initial = (key: string) => sp?.get(key) ?? null;

  // ── Filter state (initialised from the URL so views are shareable). ─────────
  const [searchInput, setSearchInput] = useState(() => initial("q") ?? "");
  const [q, setQ] = useState(() => initial("q") ?? "");
  const [agents, setAgents] = useState<string[]>(() => parseList(initial("agent")));
  const [actionTypes, setActionTypes] = useState<string[]>(() => parseList(initial("type")));
  const [statuses, setStatuses] = useState<string[]>(() => parseList(initial("status")));
  const [integrity, setIntegrity] = useState<Integrity>(
    () => (initial("integrity") as Integrity) || "",
  );
  const [range, setRange] = useState<Range>(() => (initial("range") as Range) || "all");
  const [page, setPage] = useState(() => {
    const p = Number.parseInt(initial("page") ?? "0", 10);
    return Number.isNaN(p) || p < 0 ? 0 : p;
  });

  // ── Data state. ─────────────────────────────────────────────────────────────
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [total, setTotal] = useState(0);
  const [grandTotal, setGrandTotal] = useState<number | null>(null);
  const [facetAgents, setFacetAgents] = useState<string[]>([]);
  const [facetTypes, setFacetTypes] = useState<string[]>([]);
  const [verify, setVerify] = useState<Record<string, VerifyResult>>({});
  const [selectedId, setSelectedId] = useState<string | null>(() => sp?.get("event") ?? null);
  const [sessionFilter, setSessionFilter] = useState<string | null>(() => initial("session"));
  // Events seen across pages + fetched session siblings, so the panel can open
  // a sibling that is not on the current page.
  const [cache, setCache] = useState<Record<string, AgentEvent>>({});
  const [loading, setLoading] = useState(true);

  const [viewMode, setViewMode] = useState<"events" | "runs">("events");
  const [openRunKey, setOpenRunKey] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const offset = page * PAGE_SIZE;

  // Debounce the search box → q (which drives the query + URL).
  useEffect(() => {
    const id = setTimeout(() => setQ(searchInput.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [searchInput]);

  // Any filter change returns to the first page.
  useEffect(() => {
    setPage(0);
  }, [q, agents, actionTypes, statuses, integrity, range, sessionFilter]);

  // Mirror filter state into the URL (replace, so we don't spam history).
  useEffect(() => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (!fixedAgentId && agents.length) p.set("agent", agents.join(","));
    if (actionTypes.length) p.set("type", actionTypes.join(","));
    if (statuses.length) p.set("status", statuses.join(","));
    if (integrity) p.set("integrity", integrity);
    if (range !== "all") p.set("range", range);
    if (sessionFilter) p.set("session", sessionFilter);
    if (page > 0) p.set("page", String(page));
    const qs = p.toString();
    const base = pathname ?? "";
    router.replace(qs ? `${base}?${qs}` : base, { scroll: false });
  }, [q, agents, actionTypes, statuses, integrity, range, sessionFilter, page, fixedAgentId, pathname, router]);

  // Distinct agents + action types for the dropdowns.
  useEffect(() => {
    fetch(`/api/events/facets?account_id=${encodeURIComponent(ACCOUNT)}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { agents?: string[]; actionTypes?: string[] }) => {
        setFacetAgents(d.agents ?? []);
        setFacetTypes(d.actionTypes ?? []);
      })
      .catch(() => {});
  }, []);

  // Grand total (account scope only) so the count reads "N of M".
  const baseQuery = useMemo(() => {
    const p = new URLSearchParams();
    p.set("account_id", ACCOUNT);
    if (fixedAgentId) p.set("agent_id", fixedAgentId);
    return p.toString();
  }, [fixedAgentId]);

  useEffect(() => {
    fetch(`/api/events?${baseQuery}&limit=1&offset=0`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setGrandTotal(d.total ?? 0))
      .catch(() => {});
  }, [baseQuery]);

  const fromIso = range === "all" ? undefined : new Date(Date.now() - RANGE_MS[range]).toISOString();

  const buildQuery = useCallback(() => {
    const p = new URLSearchParams();
    p.set("account_id", ACCOUNT);
    if (fixedAgentId) p.set("agent_id", fixedAgentId);
    else for (const a of agents) p.append("agent_id", a);
    for (const t of actionTypes) p.append("action_type", t);
    for (const s of statuses) p.append("status", s);
    if (q) p.set("q", q);
    if (sessionFilter) p.set("session_id", sessionFilter);
    if (fromIso) p.set("from", fromIso);
    p.set("limit", String(PAGE_SIZE));
    p.set("offset", String(offset));
    return p.toString();
  }, [fixedAgentId, agents, actionTypes, statuses, q, sessionFilter, fromIso, offset]);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/events?${buildQuery()}`, { cache: "no-store" });
      const data = await res.json();
      const evts: AgentEvent[] = data.events ?? [];
      setEvents(evts);
      setTotal(data.total ?? evts.length);
      if (evts.length)
        setCache((c) => {
          const next = { ...c };
          for (const ev of evts) next[ev.id] = ev;
          return next;
        });

      const sessions = Array.from(new Set(evts.map((e) => e.session_id)));
      const results = await Promise.all(
        sessions.map(async (sid) => {
          const r = await fetch(`/api/verify?session_id=${encodeURIComponent(sid)}`, {
            cache: "no-store",
          });
          return [sid, (await r.json()) as VerifyResult] as const;
        }),
      );
      const map: Record<string, VerifyResult> = {};
      for (const [sid, r] of results) map[sid] = r;
      setVerify(map);
    } catch {
      /* keep last good state */
    } finally {
      setLoading(false);
    }
  }, [buildQuery]);

  useEffect(() => {
    setLoading(true);
    void load();
  }, [load]);

  useEffect(() => {
    const id = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(id);
  }, [load]);

  useEffect(() => {
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    const channel = supabase
      .channel("events-feed")
      .on("postgres_changes", { event: "*", schema: "public", table: "events" }, () => void load())
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [load]);

  const integrityOf = useCallback(
    (e: AgentEvent): boolean | null => verify[e.session_id]?.byId[e.id]?.valid ?? null,
    [verify],
  );

  // Integrity refinement over the already-verified page (client-side; see header).
  const displayEvents = useMemo(() => {
    if (!integrity) return events;
    return events.filter((e) => {
      const v = integrityOf(e);
      return integrity === "verified" ? v === true : v === false;
    });
  }, [events, integrity, integrityOf]);

  const selected = useMemo(
    () => (selectedId ? events.find((e) => e.id === selectedId) ?? cache[selectedId] ?? null : null),
    [events, cache, selectedId],
  );

  // Stable so the panel's sibling-fetch effect does not loop.
  const cacheSiblings = useCallback((evs: AgentEvent[]) => {
    if (!evs.length) return;
    setCache((c) => {
      const next = { ...c };
      for (const ev of evs) next[ev.id] = ev;
      return next;
    });
  }, []);

  const runs = useMemo(() => buildRuns(displayEvents), [displayEvents]);
  const openRun = useMemo<Run | null>(
    () => runs.find((r) => r.key === openRunKey) ?? null,
    [runs, openRunKey],
  );

  const integrityRollup = useMemo(() => {
    let verified = 0;
    let tampered = 0;
    let checked = 0;
    for (const e of events) {
      const v = integrityOf(e);
      if (v === null) continue;
      checked += 1;
      if (v) verified += 1;
      else tampered += 1;
    }
    return { verified, tampered, checked };
  }, [events, integrityOf]);

  const cell = (e: AgentEvent, key: string) => {
    switch (key) {
      case "timestamp":
        return <span className="font-mono text-[12px] text-faint">{fmtTime(e.timestamp)}</span>;
      case "agent_id":
        return <span className="truncate font-mono text-[12px] text-secondary">{e.agent_id}</span>;
      case "action_type":
        return (
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate font-mono text-[12px] text-secondary">{e.action_type}</span>
            {/* Capture path: which door recorded this (gateway / mcp / sdk). */}
            <span className="shrink-0 font-mono text-[11px] text-faint">{captureDoor(e)}</span>
          </span>
        );
      case "summary":
        return (
          <span title={summarize(e)} className="truncate text-[13px] text-muted">
            {summarize(e)}
          </span>
        );
      case "cost": {
        const c = eventCost(e);
        if (!c) return <span className="font-mono text-[12px] text-faint">·</span>;
        return (
          <span className="flex items-baseline gap-1.5 truncate" title={`${c.totalTokens} tokens`}>
            <span className="font-mono text-[12px] tabular-nums text-foreground">
              {fmtUsd(c.costUsd)}
            </span>
            <span className="font-mono text-[11px] tabular-nums text-faint">
              {fmtTokens(c.totalTokens)}
            </span>
          </span>
        );
      }
      case "status":
        return <StatusBadge status={e.status} />;
      case "verified":
        return <IntegrityBadge valid={integrityOf(e)} />;
      default:
        return null;
    }
  };

  // Active-filter bookkeeping.
  const filterChips = useMemo(() => {
    const chips: { key: string; label: string; clear: () => void }[] = [];
    if (q) chips.push({ key: "q", label: `“${q}”`, clear: () => setSearchInput("") });
    if (!fixedAgentId)
      for (const a of agents)
        chips.push({
          key: `agent:${a}`,
          label: `agent: ${a}`,
          clear: () => setAgents((xs) => xs.filter((x) => x !== a)),
        });
    for (const t of actionTypes)
      chips.push({
        key: `type:${t}`,
        label: `type: ${t}`,
        clear: () => setActionTypes((xs) => xs.filter((x) => x !== t)),
      });
    for (const s of statuses)
      chips.push({
        key: `status:${s}`,
        label: `status: ${s}`,
        clear: () => setStatuses((xs) => xs.filter((x) => x !== s)),
      });
    if (integrity)
      chips.push({ key: "integrity", label: integrity, clear: () => setIntegrity("") });
    if (sessionFilter)
      chips.push({
        key: "session",
        label: `run: ${sessionFilter}`,
        clear: () => setSessionFilter(null),
      });
    if (range !== "all") {
      const r = RANGE_OPTIONS.find((o) => o.value === range)?.label ?? range;
      chips.push({ key: "range", label: `time: ${r}`, clear: () => setRange("all") });
    }
    return chips;
  }, [q, agents, actionTypes, statuses, integrity, range, sessionFilter, fixedAgentId]);

  const anyFilter = filterChips.length > 0;

  const clearAll = () => {
    setSearchInput("");
    setQ("");
    setAgents([]);
    setActionTypes([]);
    setStatuses([]);
    setIntegrity("");
    setRange("all");
    setSessionFilter(null);
  };

  const pageStart = total === 0 ? 0 : offset + 1;
  const pageEnd = Math.min(offset + events.length, total);
  const hasPrev = page > 0;
  const hasNext = offset + PAGE_SIZE < total;

  const showToolbarFilters = !openRun;

  return (
    <div className="flex h-full flex-col">
      {/* Toolbar — breadcrumb / view toggle + search + refresh */}
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-surface px-4">
        {fixedAgentId && !openRun && (
          <>
            <Link
              href="/console/monitor/agents"
              className="flex h-[26px] items-center gap-1 rounded-md border border-border bg-card pl-1.5 pr-2.5 text-[12px] text-muted outline-none transition-colors duration-150 hover:border-border-strong hover:text-foreground focus-visible:border-accent"
            >
              <CaretLeft size={14} weight="bold" />
              Agents
            </Link>
            <span className="text-border-strong">/</span>
            <span className="truncate font-mono text-[12.5px]">{fixedAgentId}</span>
            <span className="h-4 w-px bg-border" />
          </>
        )}

        {openRun ? (
          <>
            <RunBackButton label="Runs" onClick={() => setOpenRunKey(null)} />
            <span className="truncate font-mono text-[12.5px]">{openRun.agentId}</span>
            <span className="text-[12px] text-muted">
              · {openRun.events.length} event{openRun.events.length === 1 ? "" : "s"}
            </span>
          </>
        ) : (
          <>
            <ViewToggle value={viewMode} onChange={setViewMode} />
            <span className="h-4 w-px bg-border" />
            <SearchBox value={searchInput} onChange={setSearchInput} />
          </>
        )}

        <button
          onClick={() => setExporting(true)}
          className="ml-auto inline-flex h-[26px] items-center gap-1.5 rounded-md border border-border bg-card px-2.5 text-[12px] text-muted outline-none transition-colors duration-150 hover:border-border-strong hover:text-foreground"
        >
          <DownloadSimple size={13} />
          Export
        </button>
        <button
          onClick={() => void load()}
          aria-label="Refresh"
          className="grid h-[26px] w-[26px] place-items-center rounded-md border border-border bg-card text-muted outline-none transition-colors duration-150 hover:border-border-strong hover:text-foreground"
        >
          <ArrowsClockwise size={14} />
        </button>
      </div>

      {exporting && <ExportSheet agents={facetAgents} onClose={() => setExporting(false)} />}

      {/* Filter controls row */}
      {showToolbarFilters && (
        <div className="flex min-h-11 shrink-0 flex-wrap items-center gap-2 border-b border-border bg-surface px-4 py-2">
          {!fixedAgentId && (
            <MultiSelect
              label="Agent"
              icon={<Robot size={14} />}
              options={facetAgents.map((a) => ({ value: a, label: a }))}
              selected={agents}
              onChange={setAgents}
              searchable
              mono
              emptyText="No agents yet"
            />
          )}
          <MultiSelect
            label="Action type"
            icon={<Tag size={14} />}
            options={facetTypes.map((t) => ({ value: t, label: t }))}
            selected={actionTypes}
            onChange={setActionTypes}
            searchable
            mono
            emptyText="No action types yet"
          />
          <MultiSelect
            label="Status"
            icon={<CircleDashed size={14} />}
            options={STATUS_OPTIONS}
            selected={statuses}
            onChange={setStatuses}
            width="w-44"
          />
          <span className="hidden h-5 w-px bg-border sm:block" />
          <SegPills
            label="Integrity"
            value={integrity}
            options={INTEGRITY_OPTIONS}
            onChange={(v) => setIntegrity(v as Integrity)}
          />
          <SegPills
            label="Time"
            value={range}
            options={RANGE_OPTIONS}
            onChange={(v) => setRange(v as Range)}
          />
        </div>
      )}

      {/* Active filter pills */}
      {showToolbarFilters && anyFilter && (
        <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-border bg-background px-4 py-2">
          <span className="mr-0.5 text-[11px] uppercase tracking-wide text-faint">Filters</span>
          {filterChips.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={c.clear}
              className="group inline-flex items-center gap-1 rounded-md border border-accent/30 bg-accent/[0.07] py-0.5 pl-2 pr-1 text-[11.5px] text-accent outline-none transition-colors duration-150 hover:border-accent/50 focus-visible:ring-2 focus-visible:ring-accent/50"
            >
              <span className="max-w-[220px] truncate">{c.label}</span>
              <X size={12} weight="bold" className="opacity-70 group-hover:opacity-100" />
            </button>
          ))}
          <button
            type="button"
            onClick={clearAll}
            className="ml-1 text-[11.5px] text-muted underline-offset-2 outline-none transition-colors hover:text-foreground hover:underline"
          >
            Clear all
          </button>
        </div>
      )}

      {viewMode === "runs" && openRun ? (
        <RunTimeline
          run={openRun}
          integrityOf={integrityOf}
          selectedId={selectedId}
          onSelectEvent={setSelectedId}
          onReversed={() => void load()}
        />
      ) : viewMode === "runs" ? (
        <RunsList
          runs={runs}
          integrityOf={integrityOf}
          loading={loading}
          onOpen={(r) => setOpenRunKey(r.key)}
        />
      ) : (
        /* Events grid */
        <div className="min-h-0 flex-1 overflow-auto">
          <div className="min-w-[1040px]">
            <div className={cn(GRID, "h-9 bg-surface")}>
              <div className="border-b border-r border-border" />
              {COLUMNS.map((c) => (
                <div
                  key={c.key}
                  className="flex items-center gap-1.5 border-b border-r border-border px-3 last:border-r-0"
                >
                  <span className="truncate font-mono text-[12px] font-medium text-foreground">
                    {c.key}
                  </span>
                  <span className="truncate text-[11px] lowercase text-faint">{c.type}</span>
                </div>
              ))}
            </div>

            {loading && events.length === 0 ? (
              <SkeletonRows grid={GRID} cols={COLUMNS.length} rows={10} />
            ) : displayEvents.length === 0 ? (
              <EmptyState scoped={anyFilter} />
            ) : (
              displayEvents.map((e, i) => (
                <div
                  key={e.id}
                  onClick={() => setSelectedId(e.id)}
                  className={cn(
                    GRID,
                    "h-10 cursor-pointer transition-colors duration-100",
                    e.id === selectedId
                      ? "bg-accent/[0.07]"
                      : "[@media(hover:hover)and(pointer:fine)]:hover:bg-foreground/[0.03]",
                  )}
                >
                  <div className="flex items-center justify-center border-b border-r border-border text-[11px] tabular-nums text-faint">
                    {offset + i + 1}
                  </div>
                  {COLUMNS.map((c) => (
                    <div
                      key={c.key}
                      className="flex items-center overflow-hidden border-b border-r border-border px-3 last:border-r-0"
                    >
                      {cell(e, c.key)}
                    </div>
                  ))}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Footer / status bar */}
      <div className="flex h-9 shrink-0 items-center justify-between border-t border-border bg-surface px-3 text-[12px] text-muted">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-verified" />
            Live
          </span>
          <span className="text-border-strong">·</span>
          <span className="font-mono text-[11px] text-faint">public.events</span>
          <span className="text-border-strong">·</span>
          <span className="tabular-nums">
            {anyFilter && grandTotal !== null
              ? `showing ${total} of ${grandTotal} events`
              : `${total} event${total === 1 ? "" : "s"}`}
          </span>
          {integrity && (
            <>
              <span className="text-border-strong">·</span>
              <span className="tabular-nums text-faint">
                {displayEvents.length} {integrity} on page
              </span>
            </>
          )}
          {(hasPrev || hasNext) && (
            <span className="ml-1 flex items-center gap-1.5">
              <span className="tabular-nums text-faint">
                {pageStart}–{pageEnd}
              </span>
              <PageBtn
                disabled={!hasPrev}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                label="Previous page"
              >
                <CaretLeft size={14} weight="bold" />
              </PageBtn>
              <PageBtn disabled={!hasNext} onClick={() => setPage((p) => p + 1)} label="Next page">
                <CaretRight size={14} weight="bold" />
              </PageBtn>
            </span>
          )}
        </div>

        {integrityRollup.checked === 0 ? (
          <span className="inline-flex items-center gap-1.5 text-muted">
            <ShieldCheck size={14} />
            Verifying…
          </span>
        ) : integrityRollup.tampered === 0 ? (
          <span className="inline-flex items-center gap-1.5 font-medium text-verified">
            <ShieldCheck size={14} weight="fill" />
            All {integrityRollup.checked} events verified
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-md bg-tampered/10 px-2 py-1 font-medium text-tampered">
            <ShieldWarning size={14} weight="fill" />
            {integrityRollup.tampered} of {integrityRollup.checked} tampered
          </span>
        )}
      </div>

      <EvidencePanel
        event={selected}
        valid={selected ? integrityOf(selected) : null}
        reason={selected ? verify[selected.session_id]?.byId[selected.id]?.reason : undefined}
        onClose={() => setSelectedId(null)}
        computeHash={computeHash}
        onReversed={() => void load()}
        onSelectEvent={setSelectedId}
        onViewRun={(sid) => {
          setViewMode("events");
          setSessionFilter(sid);
          setSelectedId(null);
        }}
        onViewAgent={(aid) => {
          if (!fixedAgentId) setAgents([aid]);
          setSessionFilter(null);
          setSelectedId(null);
        }}
        onOpenRule={(ruleId) =>
          router.push(`/console/governance/rules?rule=${encodeURIComponent(ruleId)}`)
        }
        onSiblingsLoaded={cacheSiblings}
      />
    </div>
  );
}

/* Free-text search box — debounced upstream; clears with the inline ✕. */
function SearchBox({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="relative flex min-w-[180px] max-w-[340px] flex-1 items-center">
      <MagnifyingGlass
        size={14}
        className="pointer-events-none absolute left-2.5 text-muted"
      />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search agent, action, authority, reasoning…"
        className="h-[26px] w-full rounded-md border border-border bg-card pl-8 pr-7 text-[12.5px] text-foreground outline-none transition-colors duration-150 placeholder:text-muted hover:border-border-strong focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/50"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Clear search"
          className="absolute right-1.5 grid h-4 w-4 place-items-center rounded text-muted outline-none transition-colors hover:text-foreground"
        >
          <X size={13} />
        </button>
      )}
    </div>
  );
}

function PageBtn({
  children,
  onClick,
  disabled,
  label,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="grid h-[22px] w-[22px] place-items-center rounded border border-border bg-card text-muted outline-none transition-colors duration-150 hover:border-border-strong hover:text-foreground focus-visible:border-accent disabled:opacity-40 disabled:hover:border-border"
    >
      {children}
    </button>
  );
}

/* Single-select pill group (used for Integrity + Time range). The active pill
 * carries the one indigo accent; the rest stay calm and grey. */
function SegPills<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="text-[11px] uppercase tracking-wide text-faint">{label}</span>
      <div className="flex h-[26px] items-center rounded-md border border-border bg-card p-0.5">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            aria-pressed={value === o.value}
            className={cn(
              "h-full rounded-[4px] px-2 text-[12px] outline-none transition-colors duration-150",
              value === o.value
                ? "bg-accent/[0.1] font-medium text-accent"
                : "text-muted [@media(hover:hover)and(pointer:fine)]:hover:text-foreground",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/* Segmented control: flat list of all events vs. grouped by agent run. */
function ViewToggle({
  value,
  onChange,
}: {
  value: "events" | "runs";
  onChange: (v: "events" | "runs") => void;
}) {
  const opts: [typeof value, string][] = [
    ["events", "All events"],
    ["runs", "By run"],
  ];
  return (
    <div className="flex h-[26px] items-center rounded-md border border-border bg-card p-0.5">
      {opts.map(([v, label]) => (
        <button
          key={v}
          type="button"
          onClick={() => onChange(v)}
          className={cn(
            "h-full rounded-[4px] px-2.5 text-[12px] outline-none transition-colors duration-150",
            value === v
              ? "bg-accent/[0.1] font-medium text-accent"
              : "text-muted [@media(hover:hover)and(pointer:fine)]:hover:text-foreground",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function EmptyState({ scoped }: { scoped: boolean }) {
  if (scoped) {
    return (
      <div className="flex flex-col items-center gap-3 px-4 py-20 text-center">
        <span className="grid h-9 w-9 place-items-center rounded-md border border-border text-faint">
          <MagnifyingGlass size={16} />
        </span>
        <p className="text-[14px] font-medium">No events match these filters</p>
        <p className="max-w-sm text-[13px] text-muted">
          Try a broader search, a different agent, status, or time range.
        </p>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-20 text-center">
      <span className="grid h-9 w-9 place-items-center rounded-md border border-border text-faint">
        <Robot size={16} />
      </span>
      <p className="text-[14px] font-medium">Waiting for your first event</p>
      <p className="max-w-sm text-[13px] text-muted">
        Point an agent at this endpoint with{" "}
        <code className="font-mono text-foreground">track(agent, {"{ endpoint }"})</code> and rows
        will stream in here.
      </p>
    </div>
  );
}

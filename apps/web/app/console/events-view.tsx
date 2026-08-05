"use client";

/*
 * ACTIVITY — page thesis (Linear "List + rail" archetype).
 *   JOB:      see the stream of everything that happened.
 *   ANSWER:   what occurred, when, and by whom/what.
 *   NEXT:     inspect an event (its detail opens in the rail; "Open run →" for the
 *             full forensic deep-dive — reverse/undo/evidence live on the run page).
 *   SUPPRESS: machine detail until an event is selected; filters stay tertiary.
 *
 * Reused in two places: /console/monitor/events (all of the account's agents) and
 * the agent-scoped events view (fixedAgentId). Composed from the console list/row
 * grammar (components/console/list) — flowing rows on the page ground, no boxed
 * grid, no index, no chevron, the whole-row wash is the affordance. Integrity is
 * the one rationed color (DESIGN §2): the leading StatusGlyph carries clean-vs-
 * broken; a tampered event adds the one red property. Status (blocked/failed) is a
 * quiet grey prop, never a filled pill. There is no "by run" view here — runs are
 * their own first-class page; an event links to its run via "Open run →".
 *
 * FILTERS (server-side except Integrity): a debounced search box (debounce lives
 * INSIDE the box so a keystroke never re-renders the list), the Integrity
 * Any/Verified/Tampered Segmented (the core triage, the ONLY client-side filter —
 * a recomputed /api/verify verdict, not a DB column), one Time control, and a
 * single "Filter" menu folding Agent / Action type / Status (all real server
 * filters). State is mirrored into the URL (shareable, survives refresh) and
 * paginated. Live via Supabase Realtime with a slow poll fallback. Selection is
 * sticky via ?event=<id>.
 */

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GroupedVirtuoso, type GroupedVirtuosoHandle } from "react-virtuoso";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  MagnifyingGlass,
  X,
  ArrowsClockwise,
  CaretLeft,
  CaretRight,
  DownloadSimple,
  Funnel,
  Robot,
  ShieldCheck,
  ShieldWarning,
} from "@phosphor-icons/react";
import { Skeleton } from "@/components/ui/skeleton";
import { Segmented } from "@/components/console/segmented";
import { MenuGroup, MenuItem, MenuPopover, MenuSeparator } from "@/components/console/menu";
import { StatusGlyph } from "@/components/console/status-glyph";
import { ListIdentity, ListProps, ListRow, Prop } from "@/components/console/list";
import { Tag } from "@/components/console/tag";
import { ConsoleRail, useConsoleRail } from "@/components/console/rail";
import { useListNav } from "@/components/console/use-list-nav";
import { ExportSheet } from "./export-sheet";
import {
  ActivityRail,
  ActivityIdleRail,
  actorLabel,
  eventGlyph,
  type ActivitySummary,
} from "./monitor/events/activity-rail";
import { getBrowserSupabase } from "@/lib/supabase-browser";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { summarize } from "@/lib/event-format";
import { eventCost, fmtUsd } from "@/lib/cost";
import { cn } from "@/lib/utils";
import type { AgentEvent } from "./types";

interface VerifyResult {
  valid: boolean;
  brokenAt: number | null;
  byId: Record<string, { valid: boolean; reason?: string }>;
}

const POLL_MS = 5000;
// 200 per page: Virtuoso only mounts the visible rows, so the page can carry a
// real scanning window (4x the old 50) with a LIGHTER dom than before.
const PAGE_SIZE = 200;
const SEARCH_DEBOUNCE_MS = 250;

const STATUS_OPTIONS = [
  { value: "completed", label: "Completed" },
  { value: "blocked", label: "Blocked" },
  { value: "pending", label: "Pending" },
  { value: "failed", label: "Failed" },
] as const;

type Integrity = "" | "verified" | "tampered";
type Range = "all" | "1h" | "24h" | "7d";

const RANGE_MS: Record<Exclude<Range, "all">, number> = {
  "1h": 60 * 60_000,
  "24h": 24 * 60 * 60_000,
  "7d": 7 * 24 * 60 * 60_000,
};
const RANGE_OPTIONS: { value: Range; label: string }[] = [
  { value: "all", label: "All time" },
  { value: "1h", label: "1h" },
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

/* ── QUEUES (the inbox pane) ─────────────────────────────────────────────────
 * The Conduit-inbox register: a narrow left pane of named queues with counts
 * and status dots. A queue is a PRESET over the same filter state (status /
 * integrity), so clicking one composes with search, time, and the rail. */
type QueueKey = "all" | "pending" | "blocked" | "failed" | "completed" | "tampered";

const QUEUES: { key: QueueKey; label: string; dot?: string }[] = [
  { key: "all", label: "All events" },
  { key: "pending", label: "Needs review", dot: "bg-pending" },
  { key: "blocked", label: "Blocked", dot: "bg-blocked" },
  { key: "failed", label: "Failed", dot: "bg-failed" },
  { key: "completed", label: "Completed", dot: "bg-verified" },
  { key: "tampered", label: "Tampered", dot: "bg-tampered" },
];

const QUEUE_COUNT_KEYS = ["pending", "blocked", "failed"] as const;

/** Stable DOM id for an event row (so a returning selection can scroll into view). */
function rowDomId(eventId: string): string {
  return `event-row-${eventId}`;
}

/** Clock time for a row — the DAY lives in the group header, so the row only
 *  needs the time-of-day ("14:32"). */
function clockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

/** Calendar-day label for the sticky group band: Today / Yesterday / "Jun 16"
 *  (year appended only when it isn't this year). */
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
  // `q` is the COMMITTED search term; the box debounces locally so keystrokes
  // don't re-render this (heavy) component.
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
  // Selection is sticky in the URL (?event=<id>) so it survives back-navigation.
  const selectedId = sp?.get("event") ?? null;
  const [sessionFilter, setSessionFilter] = useState<string | null>(() => initial("session"));
  // Events seen across pages, so the rail can keep showing a selection that has
  // since paged off the current page.
  const [cache, setCache] = useState<Record<string, AgentEvent>>({});
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  // Per-queue standing counts for the inbox pane (account-wide, independent of
  // the current filters — a queue count answers "how much is IN that queue").
  const [queueCounts, setQueueCounts] = useState<Partial<Record<QueueKey, number>>>({});

  const offset = page * PAGE_SIZE;

  // The frame's rail slot — open the <1024px drawer through a ref so the row
  // select handler stays referentially stable (the rail payload is memoized).
  const { openRail } = useConsoleRail();
  const openRef = useRef(openRail);
  openRef.current = openRail;

  // Any filter change returns to the first page.
  useEffect(() => {
    setPage(0);
  }, [q, agents, actionTypes, statuses, integrity, range, sessionFilter]);

  // Mirror filter state + selection into the URL (replace, so we don't spam history).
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
    if (selectedId) p.set("event", selectedId);
    const qs = p.toString();
    const base = pathname ?? "";
    router.replace(qs ? `${base}?${qs}` : base, { scroll: false });
  }, [q, agents, actionTypes, statuses, integrity, range, sessionFilter, page, selectedId, fixedAgentId, pathname, router]);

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

  // Day groups for the stream (the Linear grouped-list register: a sticky
  // "Today · 12" band per calendar day). Events arrive newest-first, so one
  // linear scan yields ordered contiguous groups.
  const dayGroups = useMemo(() => {
    const groups: { label: string; count: number }[] = [];
    let last = "";
    for (const e of displayEvents) {
      const label = dayLabel(e.timestamp);
      if (label !== last) {
        groups.push({ label, count: 1 });
        last = label;
      } else {
        groups[groups.length - 1].count += 1;
      }
    }
    return groups;
  }, [displayEvents]);

  const selected = useMemo(
    () => (selectedId ? events.find((e) => e.id === selectedId) ?? cache[selectedId] ?? null : null),
    [events, cache, selectedId],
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

  // Active-filter bookkeeping.
  const filterChips = useMemo(() => {
    const chips: { key: string; label: string; clear: () => void }[] = [];
    if (q) chips.push({ key: "q", label: `“${q}”`, clear: () => setQ("") });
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
    // A single status / a bare tampered filter IS a queue — the pane already
    // shows it highlighted, so a chip would say the same thing twice.
    const statusIsQueue = !fixedAgentId && statuses.length === 1 && integrity === "";
    if (!statusIsQueue)
      for (const s of statuses)
        chips.push({
          key: `status:${s}`,
          label: `status: ${s}`,
          clear: () => setStatuses((xs) => xs.filter((x) => x !== s)),
        });
    const integrityIsQueue = !fixedAgentId && integrity === "tampered" && statuses.length === 0;
    if (integrity && !integrityIsQueue)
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
    setQ("");
    setAgents([]);
    setActionTypes([]);
    setStatuses([]);
    setIntegrity("");
    setRange("all");
    setSessionFilter(null);
  };

  const select = useCallback(
    (id: string) => {
      if (id !== selectedId) {
        const p = new URLSearchParams(sp?.toString() ?? "");
        p.set("event", id);
        router.replace(`${pathname}?${p.toString()}`, { scroll: false });
      }
      openRef.current();
    },
    [router, pathname, sp, selectedId],
  );

  // Keyboard triage (the Linear inbox gesture, same as Run detail): ↓/j next
  // event, ↑/k previous, Esc clears — the console-wide shared gesture.
  useListNav({
    ids: useMemo(() => displayEvents.map((x) => x.id), [displayEvents]),
    selectedId,
    onSelect: select,
    onClear: useCallback(() => {
      const p = new URLSearchParams(sp?.toString() ?? "");
      p.delete("event");
      router.replace(`${pathname}${p.toString() ? `?${p.toString()}` : ""}`, { scroll: false });
    }, [sp, router, pathname]),
  });

  // On return from a deep-dive (?event=<id> in the URL), scroll the selected row
  // back into view once the list has resolved. Virtualized rows may not be in
  // the DOM, so ask Virtuoso for the index instead of the document.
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
    const idx = displayEvents.findIndex((e) => e.id === selectedId);
    if (idx >= 0) virtuosoRef.current?.scrollToIndex({ index: idx, align: "center" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, loading, events]);

  const pageStart = total === 0 ? 0 : offset + 1;
  const pageEnd = Math.min(offset + events.length, total);
  const hasPrev = page > 0;
  const hasNext = offset + PAGE_SIZE < total;

  // The idle rail's activity summary (the Approvals/Runs idle-rail pattern).
  const activitySummary = useMemo<ActivitySummary>(
    () => ({
      shown: total,
      total: grandTotal,
      checked: integrityRollup.checked,
      tampered: integrityRollup.tampered,
      agents: fixedAgentId ? 1 : facetAgents.length,
      rangeLabel: RANGE_OPTIONS.find((o) => o.value === range)?.label ?? "All time",
    }),
    [total, grandTotal, integrityRollup, fixedAgentId, facetAgents.length, range],
  );

  // The rail payload — memoized so the registered node is referentially stable.
  const railInner = useMemo(() => {
    if (selected)
      return (
        <ActivityRail
          event={selected}
          valid={integrityOf(selected)}
          reason={verify[selected.session_id]?.byId[selected.id]?.reason}
        />
      );
    return <ActivityIdleRail summary={activitySummary} />;
  }, [selected, integrityOf, verify, activitySummary]);

  const filterCount = agents.length + actionTypes.length + statuses.length;

  // ── Queue pane wiring ────────────────────────────────────────────────────
  // Which queue the current filter state IS (so external links like
  // ?status=blocked light the right queue too). Mixed states light nothing.
  const activeQueue = useMemo<QueueKey | null>(() => {
    if (integrity === "tampered" && statuses.length === 0) return "tampered";
    if (integrity !== "") return null;
    if (statuses.length === 0) return "all";
    if (statuses.length === 1) return statuses[0] as QueueKey;
    return null;
  }, [integrity, statuses]);

  const selectQueue = useCallback((key: QueueKey) => {
    if (key === "all") {
      setStatuses([]);
      setIntegrity("");
    } else if (key === "tampered") {
      setStatuses([]);
      setIntegrity("tampered");
    } else {
      setStatuses([key]);
      setIntegrity("");
    }
  }, []);

  // Standing counts: one limit=1 fetch per status queue (the API returns the
  // filtered total without shipping rows). Slow poll alongside the stream.
  useEffect(() => {
    if (fixedAgentId) return;
    let alive = true;
    const loadCounts = async () => {
      try {
        const results = await Promise.all(
          QUEUE_COUNT_KEYS.map((s) =>
            fetch(
              `/api/events?account_id=${encodeURIComponent(ACCOUNT)}&status=${s}&limit=1`,
              { cache: "no-store" },
            ).then((r) => r.json()),
          ),
        );
        if (!alive) return;
        setQueueCounts((prev) => {
          const next = { ...prev };
          QUEUE_COUNT_KEYS.forEach((s, i) => {
            next[s] = results[i].total ?? 0;
          });
          return next;
        });
      } catch {
        /* keep last good */
      }
    };
    void loadCounts();
    const id = setInterval(() => void loadCounts(), POLL_MS * 2);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [fixedAgentId]);

  return (
    <div className="flex h-full">
      {/* ── QUEUES pane — the inbox column (hidden when agent-scoped). ────── */}
      {!fixedAgentId && (
        <nav
          aria-label="Event queues"
          className="hidden w-[190px] shrink-0 flex-col overflow-y-auto border-r border-border py-3 lg:flex"
        >
          <span className="px-4 pb-2 text-[11px] font-medium uppercase tracking-wide text-faint">
            Queues
          </span>
          <div className="flex flex-col gap-px px-2">
            {QUEUES.map((qd) => {
              const active = activeQueue === qd.key;
              const count =
                qd.key === "all"
                  ? grandTotal
                  : qd.key === "tampered"
                    ? integrityRollup.tampered || null
                    : queueCounts[qd.key] ?? null;
              return (
                <button
                  key={qd.key}
                  type="button"
                  onClick={() => selectQueue(qd.key)}
                  aria-current={active || undefined}
                  className={cn(
                    "ui-tap flex h-8 items-center gap-2 rounded-md px-2 text-left text-[12.5px] outline-none focus-visible:ring-2 focus-visible:ring-accent/50",
                    active
                      ? "bg-foreground/[0.05] font-medium text-foreground"
                      : "text-muted hover:bg-foreground/[0.03] hover:text-foreground",
                  )}
                >
                  {qd.dot ? (
                    <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", qd.dot)} />
                  ) : (
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full border border-border-strong" />
                  )}
                  <span className="min-w-0 flex-1 truncate">{qd.label}</span>
                  {count !== null && count !== undefined && count > 0 && (
                    <span className="shrink-0 text-[11px] tabular-nums text-faint">
                      {count.toLocaleString("en-US")}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      )}

      <div className="flex h-full min-w-0 flex-1 flex-col">
      {/* Toolbar — on the canvas (no fill), one hairline under it. */}
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-8">
        {fixedAgentId ? (
          <>
            <Link
              href="/console/monitor/agents"
              className="flex h-7 items-center gap-1 rounded-md px-1.5 text-[12px] text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.04] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
            >
              <CaretLeft size={14} weight="bold" />
              Agents
            </Link>
            <span className="text-border-strong">/</span>
            <span className="truncate text-[13px] font-medium">{fixedAgentId}</span>
          </>
        ) : (
          <span className="text-[13px] font-medium">Activity</span>
        )}
        {!loading && (
          <span className="text-[12px] tabular-nums text-muted">
            {anyFilter && grandTotal !== null
              ? `${total} of ${grandTotal}`
              : `${total} event${total === 1 ? "" : "s"}`}
          </span>
        )}
        <div className="ml-auto flex items-center gap-2">
          <SearchBox value={q} onChange={setQ} />
          <button
            onClick={() => setExporting(true)}
            className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[12px] text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.04] hover:text-foreground"
          >
            <DownloadSimple size={13} />
            Export
          </button>
          <button
            onClick={() => void load()}
            aria-label="Refresh"
            className="grid h-7 w-7 place-items-center rounded-md text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.04] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
          >
            <ArrowsClockwise size={14} />
          </button>
        </div>
      </div>

      {exporting && (
        <ExportSheet
          agents={facetAgents}
          context="events"
          defaultAgents={agents}
          onClose={() => setExporting(false)}
        />
      )}

      {/* Filter row — tertiary, quiet on the canvas. Integrity triage moved to
          the QUEUES pane (one home per concern); the agent-scoped view keeps
          the segmented since it has no pane. Agent/Action/Status fold into one
          Filter menu. */}
      <div className="flex min-h-11 shrink-0 flex-wrap items-center gap-3 border-b border-border px-8 py-2">
        {fixedAgentId && (
          <LabeledControl label="Integrity">
            <Segmented<Integrity>
              value={integrity}
              onChange={setIntegrity}
              options={INTEGRITY_OPTIONS}
              ariaLabel="Filter by integrity"
            />
          </LabeledControl>
        )}
        <LabeledControl label="Time">
          <Segmented<Range>
            value={range}
            onChange={setRange}
            options={RANGE_OPTIONS}
            ariaLabel="Filter by time"
          />
        </LabeledControl>
        <FilterMenu
          showAgent={!fixedAgentId}
          facetAgents={facetAgents}
          facetTypes={facetTypes}
          agents={agents}
          setAgents={setAgents}
          actionTypes={actionTypes}
          setActionTypes={setActionTypes}
          statuses={statuses}
          setStatuses={setStatuses}
          count={filterCount}
        />
      </div>

      {/* Active filter pills */}
      {anyFilter && (
        <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-border px-8 py-2">
          <span className="mr-0.5 text-[12px] text-faint">Filters</span>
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

      {/* The event stream (LIST archetype). Flowing rows on the page ground: the
          integrity glyph leads, the plain-English action flexes, and the quiet
          metadata cluster (actor · type · cost · age) pins right. Content-driven
          width, left-docked; the 280px rail is fixed right. */}
      <div ref={setScrollParent} className="min-h-0 flex-1 overflow-auto">
        <div className="w-full px-8 py-6">
          {loading && events.length === 0 ? (
            <div className="flex flex-col gap-2.5 px-2">
              {Array.from({ length: 10 }).map((_, i) => (
                <Skeleton key={i} className="h-6 w-full" />
              ))}
            </div>
          ) : displayEvents.length === 0 ? (
            <EmptyState scoped={anyFilter} />
          ) : (
            /* Virtualized (react-virtuoso): only the visible rows exist in the
               DOM, so a 200-event page scrolls at 60fps with a lighter tree
               than the old 50. customScrollParent keeps ONE scrollbar — the
               page's own. GROUPED by calendar day (Linear's grouped list):
               each day gets a sticky header band with its count, so "when"
               reads from the structure instead of every row's timestamp. */
            scrollParent && (
              <GroupedVirtuoso
                ref={virtuosoRef}
                groupCounts={dayGroups.map((g) => g.count)}
                customScrollParent={scrollParent}
                computeItemKey={(i) => displayEvents[i]?.id ?? i}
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
                itemContent={(i) => {
                  const e = displayEvents[i];
                  if (!e) return null;
                  const valid = integrityOf(e);
                  const isActive = e.id === selectedId;
                  const cost = eventCost(e);
                  return (
                  <ListRow
                    id={rowDomId(e.id)}
                    onClick={() => select(e.id)}
                    selected={isActive}
                    ariaCurrent={isActive}
                  >
                    <ListIdentity className="gap-2.5">
                      <StatusGlyph state={eventGlyph(valid)} dense />
                      <span className="min-w-0 flex-1 truncate text-[13px] text-foreground">
                        {summarize(e)}
                      </span>
                    </ListIdentity>
                    <ListProps>
                      {/* PRIMARY property — the one loud chip: integrity broke here. */}
                      {valid === false && (
                        <Prop className="font-medium text-tampered">
                          <ShieldWarning size={13} weight="fill" /> tampered
                        </Prop>
                      )}
                      {!fixedAgentId && (
                        <Prop priority="md" className="text-muted">
                          {actorLabel(e.agent_id)}
                        </Prop>
                      )}
                      {/* Category identity — the hue-coded tag (one per row) lets the
                          eye GROUP rows by action without reading them; the hue is
                          deterministic so tool_call is the same color on every page. */}
                      <Prop priority="lg">
                        <Tag mono>{e.action_type}</Tag>
                      </Prop>
                      {cost && (
                        <Prop priority="lg" className="tabular-nums text-muted">
                          {fmtUsd(cost.costUsd)}
                        </Prop>
                      )}
                      {e.status !== "completed" && (
                        <Prop priority="md" className="text-muted">
                          {e.status}
                        </Prop>
                      )}
                      <Prop className="tabular-nums text-faint">{clockTime(e.timestamp)}</Prop>
                    </ListProps>
                  </ListRow>
                  );
                }}
              />
            )
          )}
        </div>
      </div>

      {/* Footer / status bar — quiet on the canvas; the tampered roll-up is the one
          loud signal. Pagination + count live here (a live system doesn't announce
          it's live — current data is the proof). */}
      <div className="flex h-9 shrink-0 items-center justify-between border-t border-border px-4 text-[12px] text-muted">
        <div className="flex items-center gap-2.5">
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
          <span className="inline-flex items-center gap-1.5 font-medium text-tampered">
            <ShieldWarning size={14} weight="fill" />
            {integrityRollup.tampered} of {integrityRollup.checked} failed verification
          </span>
        )}
      </div>

        {/* Hand the event detail / idle summary to the frame's rail slot. */}
        <ConsoleRail>{railInner}</ConsoleRail>
      </div>
    </div>
  );
}

/* A small label beside a Segmented control (Integrity / Time). Quiet sentence
 * case — the all-caps tracked micro-label is the stamped look DESIGN §3 bans. */
function LabeledControl({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-[12px] text-faint">{label}</span>
      {children}
    </div>
  );
}

/* The single "Filter" pill → Menu, folding the three server-side category filters
 * (Agent / Action type / Status) into one searchable, grouped, multi-select menu. */
function FilterMenu({
  showAgent,
  facetAgents,
  facetTypes,
  agents,
  setAgents,
  actionTypes,
  setActionTypes,
  statuses,
  setStatuses,
  count,
}: {
  showAgent: boolean;
  facetAgents: string[];
  facetTypes: string[];
  agents: string[];
  setAgents: (next: string[]) => void;
  actionTypes: string[];
  setActionTypes: (next: string[]) => void;
  statuses: string[];
  setStatuses: (next: string[]) => void;
  count: number;
}) {
  const toggle = (arr: string[], set: (n: string[]) => void, v: string) =>
    set(arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  return (
    <MenuPopover
      placeholder="Filter agent, action, status…"
      trigger={
        <button
          type="button"
          className={cn(
            "flex h-7 items-center gap-1.5 rounded-md border bg-card pl-2 pr-1.5 text-[12px] outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-accent/50",
            count > 0
              ? "border-accent/40 bg-accent/[0.06] text-accent"
              : "border-border text-muted hover:border-border-strong hover:text-foreground",
          )}
        >
          <Funnel size={13} weight={count > 0 ? "fill" : "regular"} />
          Filter
          {count > 0 && (
            <span className="grid h-[15px] min-w-[15px] place-items-center rounded bg-accent/15 px-1 text-[10px] font-medium tabular-nums text-accent">
              {count}
            </span>
          )}
        </button>
      }
    >
      {showAgent && facetAgents.length > 0 && (
        <MenuGroup heading="Agent">
          {facetAgents.map((a) => (
            <MenuItem
              key={a}
              label={a}
              onSelect={() => toggle(agents, setAgents, a)}
              trailing={{ kind: "check", selected: agents.includes(a) }}
            />
          ))}
        </MenuGroup>
      )}
      {facetTypes.length > 0 && (
        <>
          <MenuSeparator />
          <MenuGroup heading="Action type">
            {facetTypes.map((t) => (
              <MenuItem
                key={t}
                label={t}
                onSelect={() => toggle(actionTypes, setActionTypes, t)}
                trailing={{ kind: "check", selected: actionTypes.includes(t) }}
              />
            ))}
          </MenuGroup>
        </>
      )}
      <MenuSeparator />
      <MenuGroup heading="Status">
        {STATUS_OPTIONS.map((o) => (
          <MenuItem
            key={o.value}
            label={o.label}
            value={o.value}
            onSelect={() => toggle(statuses, setStatuses, o.value)}
            trailing={{ kind: "check", selected: statuses.includes(o.value) }}
          />
        ))}
      </MenuGroup>
    </MenuPopover>
  );
}

/* Free-text search box — debounce lives HERE so a keystroke re-renders only this
 * box, not the event list. Commits the trimmed value upstream after a pause. */
function SearchBox({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [text, setText] = useState(value);

  // External resets (a cleared chip / Clear all) flow back into the local input.
  useEffect(() => {
    setText(value);
  }, [value]);

  // Debounced commit — only fires when the trimmed text actually differs.
  useEffect(() => {
    const t = text.trim();
    if (t === value) return;
    const id = setTimeout(() => onChange(t), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [text, value, onChange]);

  return (
    <div className="relative flex min-w-[180px] max-w-[300px] flex-1 items-center">
      <MagnifyingGlass size={14} className="pointer-events-none absolute left-2.5 text-muted" />
      <input
        type="text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Search agent, action, reasoning…"
        className="h-7 w-full rounded-md border border-border bg-card pl-8 pr-7 text-[12.5px] text-foreground outline-none transition-colors duration-150 placeholder:text-muted hover:border-border-strong focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/50"
      />
      {text && (
        <button
          type="button"
          onClick={() => setText("")}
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
      className="grid h-[22px] w-[22px] place-items-center rounded text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.04] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-40 disabled:hover:bg-transparent"
    >
      {children}
    </button>
  );
}

function EmptyState({ scoped }: { scoped: boolean }) {
  if (scoped) {
    return (
      <div className="px-2 py-12">
        <p className="flex items-center gap-2 text-[14px] font-medium text-foreground">
          <MagnifyingGlass size={16} className="text-faint" />
          No events match these filters
        </p>
        <p className="mt-1 max-w-md text-[13px] text-muted">
          Try a broader search, a different agent, status, or time range.
        </p>
      </div>
    );
  }
  return (
    <div className="px-2 py-12">
      <p className="flex items-center gap-2 text-[14px] font-medium text-foreground">
        <Robot size={16} className="text-faint" />
        Waiting for your first event
      </p>
      <p className="mt-1 max-w-md text-[13px] text-muted">
        Point an agent at this endpoint with{" "}
        <code className="font-mono text-foreground">track(agent, {"{ endpoint }"})</code> and rows
        will stream in here.
      </p>
    </div>
  );
}

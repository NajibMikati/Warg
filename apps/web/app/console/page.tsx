"use client";

/*
 * EVENTS — the live evidence feed as a dense data grid (TanStack Table drives
 * the model; rows are rendered as CSS-grid divs, NOT a <table>, because
 * transforms on <tr> elements are not reliably painted in production builds,
 * which left rows blank). Integrity is recomputed (not trusted): each visible
 * session's chain is re-verified via /api/verify, and on tamper the panel shows
 * STORED vs RECOMPUTED hash.
 *
 * Live feed: Supabase Realtime (postgres_changes on the events table) triggers
 * an immediate refresh when configured; a slow poll remains as a fallback so
 * the feed is live even without Realtime. Data wiring is otherwise unchanged.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  type ColumnDef,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { computeHash } from "@accountability/core/integrity";
import { StatusBadge, IntegrityBadge, type Status } from "@/components/badges";
import { EvidencePanel } from "./evidence-panel";
import { getBrowserSupabase } from "@/lib/supabase-browser";
import { cn } from "@/lib/utils";

export interface AgentEvent {
  id: string;
  timestamp: string;
  agent_id: string;
  session_id: string;
  action_type: string;
  tool_name: string | null;
  inputs: Record<string, unknown>;
  reasoning: string | null;
  authority: string;
  outcome: Record<string, unknown>;
  status: Status;
  metadata: Record<string, unknown>;
  prev_hash: string | null;
  hash: string | null;
}

interface VerifyResult {
  valid: boolean;
  brokenAt: number | null;
  byId: Record<string, { valid: boolean; reason?: string }>;
}

const POLL_MS = 5000;
const ACCOUNT = "default";
const GRID = "grid grid-cols-[96px_150px_150px_minmax(0,1fr)_124px_124px] items-center";
const STATUS_FILTERS: { value: "" | Status; label: string }[] = [
  { value: "", label: "All" },
  { value: "completed", label: "Completed" },
  { value: "failed", label: "Failed" },
  { value: "blocked", label: "Blocked" },
  { value: "pending", label: "Pending" },
];

export default function EventsPage() {
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [verify, setVerify] = useState<Record<string, VerifyResult>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [agent, setAgent] = useState("");
  const [status, setStatus] = useState<"" | Status>("");
  const [sinceMinutes, setSinceMinutes] = useState("");

  const buildQuery = useCallback(() => {
    const p = new URLSearchParams();
    p.set("account_id", ACCOUNT);
    if (agent.trim()) p.set("agent_id", agent.trim());
    if (status) p.set("status", status);
    if (sinceMinutes) {
      p.set("from", new Date(Date.now() - Number(sinceMinutes) * 60_000).toISOString());
    }
    p.set("limit", "200");
    return p.toString();
  }, [agent, status, sinceMinutes]);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/events?${buildQuery()}`, { cache: "no-store" });
      const data = await res.json();
      const evts: AgentEvent[] = data.events ?? [];
      setEvents(evts);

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

  // Fallback poll — slow, since Realtime handles the fast path when available.
  useEffect(() => {
    const id = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(id);
  }, [load]);

  // Supabase Realtime: refresh immediately on any change to the events table.
  useEffect(() => {
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    const channel = supabase
      .channel("events-feed")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "events" },
        () => void load(),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [load]);

  const integrityOf = useCallback(
    (e: AgentEvent): boolean | null => verify[e.session_id]?.byId[e.id]?.valid ?? null,
    [verify],
  );

  const selected = useMemo(
    () => events.find((e) => e.id === selectedId) ?? null,
    [events, selectedId],
  );

  const kpis = useMemo(() => {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    let today = 0;
    let blocked = 0;
    let failed = 0;
    let verified = 0;
    let tampered = 0;
    let checked = 0;
    for (const e of events) {
      if (new Date(e.timestamp) >= startOfDay) today += 1;
      if (e.status === "blocked") blocked += 1;
      if (e.status === "failed") failed += 1;
      const v = integrityOf(e);
      if (v !== null) {
        checked += 1;
        if (v) verified += 1;
        else tampered += 1;
      }
    }
    return { today, blocked, failed, verified, tampered, checked, total: events.length };
  }, [events, integrityOf]);

  const columns = useMemo<ColumnDef<AgentEvent>[]>(
    () => [
      {
        header: "Time",
        accessorKey: "timestamp",
        cell: ({ getValue }) => (
          <span className="font-mono text-[12px] text-muted">
            {fmtTime(getValue<string>())}
          </span>
        ),
      },
      {
        header: "Agent",
        accessorKey: "agent_id",
        cell: ({ getValue }) => (
          <span className="truncate font-mono text-[12px]">{getValue<string>()}</span>
        ),
      },
      {
        header: "Action",
        accessorKey: "action_type",
        cell: ({ getValue }) => (
          <span className="inline-flex items-center rounded-md bg-foreground/5 px-1.5 py-0.5 font-mono text-[11px] text-foreground">
            {getValue<string>()}
          </span>
        ),
      },
      {
        header: "Summary",
        id: "summary",
        cell: ({ row }) => (
          <span className="line-clamp-1 text-muted">{summarize(row.original)}</span>
        ),
      },
      {
        header: "Status",
        accessorKey: "status",
        cell: ({ getValue }) => <StatusBadge status={getValue<Status>()} />,
      },
      {
        header: "Integrity",
        id: "integrity",
        cell: ({ row }) => <IntegrityBadge valid={integrityOf(row.original)} />,
      },
    ],
    [integrityOf],
  );

  const table = useReactTable({
    data: events,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (e) => e.id,
  });

  const allVerified = kpis.tampered === 0;

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <header className="flex items-end justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Events</h1>
          <p className="text-[13px] text-muted">Tamper-evident agent action ledger</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-2 py-1 text-[11px] text-muted">
          <span className="h-1.5 w-1.5 rounded-full bg-verified" />
          Live
        </span>
      </header>

      {/* Status strip — "is everything okay?" — calm, monochrome, dot-coded. */}
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-4">
        <Kpi label="Events today" value={kpis.today} />
        <Kpi label="Blocked" value={kpis.blocked} dot={kpis.blocked > 0 ? "blocked" : undefined} />
        <Kpi label="Failed" value={kpis.failed} dot={kpis.failed > 0 ? "failed" : undefined} />
        <Kpi
          label="Integrity"
          value={kpis.checked ? `${kpis.verified}/${kpis.checked}` : "—"}
          hint={kpis.checked ? (allVerified ? "verified" : "tampered") : "verifying"}
          dot={!kpis.checked ? undefined : allVerified ? "verified" : "tampered"}
        />
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <input
          className="h-8 w-56 rounded-md border border-border bg-card px-2.5 text-[13px] outline-none transition-colors duration-150 placeholder:text-muted focus:border-border-strong focus:ring-2 focus:ring-accent/20"
          placeholder="Filter agent_id…"
          value={agent}
          onChange={(e) => setAgent(e.target.value)}
        />
        <div className="flex items-center gap-0.5 rounded-md border border-border bg-surface p-0.5">
          {STATUS_FILTERS.map((s) => (
            <button
              key={s.value || "all"}
              onClick={() => setStatus(s.value)}
              className={cn(
                "rounded-sm px-2.5 py-1 text-[12px] font-medium outline-none transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.97] motion-reduce:active:scale-100",
                status === s.value
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted hover:text-foreground",
              )}
            >
              {s.label}
            </button>
          ))}
        </div>
        <select
          className="h-8 rounded-md border border-border bg-card px-2 text-[13px] outline-none transition-colors duration-150 focus:border-border-strong focus:ring-2 focus:ring-accent/20"
          value={sinceMinutes}
          onChange={(e) => setSinceMinutes(e.target.value)}
        >
          <option value="">All time</option>
          <option value="5">Last 5 min</option>
          <option value="60">Last hour</option>
          <option value="1440">Last 24 h</option>
        </select>
        <span className="ml-auto text-[12px] text-muted">
          {events.length} event{events.length === 1 ? "" : "s"}
        </span>
      </div>

      {/* Data grid */}
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        {/* Header row */}
        {table.getHeaderGroups().map((hg) => (
          <div
            key={hg.id}
            className={cn(
              GRID,
              "border-b border-border bg-surface/60 px-4 py-2.5 text-[11px] font-medium uppercase tracking-wider text-muted",
            )}
          >
            {hg.headers.map((h) => (
              <div key={h.id} className="min-w-0">
                {flexRender(h.column.columnDef.header, h.getContext())}
              </div>
            ))}
          </div>
        ))}

        {/* Body */}
        {loading && events.length === 0 ? (
          <div className="px-4 py-10 text-center text-[13px] text-muted">Loading…</div>
        ) : events.length === 0 ? (
          <EmptyState />
        ) : (
          table.getRowModel().rows.map((row) => (
            <EventRow
              key={row.id}
              selected={row.id === selectedId}
              onSelect={() => setSelectedId(row.id)}
            >
              {row.getVisibleCells().map((cell) => (
                <div key={cell.id} className="min-w-0 px-4">
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </div>
              ))}
            </EventRow>
          ))
        )}
      </div>

      <EvidencePanel
        event={selected}
        valid={selected ? integrityOf(selected) : null}
        reason={
          selected ? verify[selected.session_id]?.byId[selected.id]?.reason : undefined
        }
        onClose={() => setSelectedId(null)}
        computeHash={computeHash}
      />
    </div>
  );
}

/* Compact KPI tile — monochrome number; a small dot is the only color. */
function Kpi({
  label,
  value,
  hint,
  dot,
}: {
  label: string;
  value: string | number;
  hint?: string;
  dot?: "verified" | "tampered" | "blocked" | "failed";
}) {
  const dotColor =
    dot === "verified"
      ? "bg-verified"
      : dot === "tampered" || dot === "failed"
        ? "bg-failed"
        : dot === "blocked"
          ? "bg-blocked"
          : "bg-transparent";
  return (
    <div className="bg-card px-4 py-3">
      <span className="text-[11px] font-medium uppercase tracking-wide text-muted">
        {label}
      </span>
      <div className="mt-1.5 flex items-baseline gap-2">
        <span className="font-mono text-[19px] font-medium tabular-nums text-foreground">
          {value}
        </span>
        {(hint || dot) && (
          <span className="flex items-center gap-1.5 text-[11px] text-muted">
            {dot && <span className={cn("h-1.5 w-1.5 rounded-full", dotColor)} />}
            {hint}
          </span>
        )}
      </div>
    </div>
  );
}

/* Rows render statically (no transform-based entrance). A per-row translateY
 * stagger was tried twice and reliably broke in the production build: the rows'
 * composited layers were laid out but not painted until a reflow, leaving the
 * table blank. Only safe transitions remain (background-color on hover). */
function EventRow({
  selected,
  onSelect,
  children,
}: {
  selected: boolean;
  onSelect: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      onClick={onSelect}
      className={cn(
        GRID,
        "cursor-pointer border-b border-border py-2.5 text-[13px] transition-colors duration-150 ease-out last:border-0",
        selected
          ? "bg-foreground/[0.04]"
          : "[@media(hover:hover)and(pointer:fine)]:hover:bg-foreground/[0.035]",
      )}
    >
      {children}
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-16 text-center">
      <div className="h-9 w-9 rounded-full border border-dashed border-border" />
      <p className="text-[14px] font-medium">waiting for your first event…</p>
      <p className="max-w-sm text-[13px] text-muted">
        Point an agent at this endpoint with{" "}
        <code className="font-mono text-foreground">track(agent, {"{ endpoint }"})</code>{" "}
        and actions will stream in here.
      </p>
    </div>
  );
}

function fmtTime(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}
function summarize(e: AgentEvent): string {
  if (e.action_type === "llm_completion") {
    return e.reasoning?.trim() ? truncate(e.reasoning.trim(), 96) : "model decision";
  }
  const target = e.tool_name ?? "action";
  const bits = Object.entries(e.inputs ?? {})
    .filter(([k]) => k !== "account_id")
    .slice(0, 2)
    .map(([k, v]) => `${k}=${short(v)}`)
    .join(", ");
  return bits ? `${target}(${truncate(bits, 76)})` : target;
}
function short(v: unknown): string {
  if (v === null || v === undefined) return "null";
  if (typeof v === "object") return Array.isArray(v) ? `[${v.length}]` : "{…}";
  return truncate(String(v), 30);
}
function truncate(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

"use client";

/*
 * EVENTS — rendered as a Supabase Studio "Table Editor" grid clone: a toolbar
 * (Filter / Sort / Insert), a dense data grid with a row-number gutter, full
 * vertical+horizontal grid lines and per-column Postgres type tags, and a
 * footer with the record count + the integrity summary. Clicking a row opens
 * the Evidence side panel (our analogue of Studio's row editor).
 *
 * Integrity is recomputed via /api/verify (never trusted). Live feed uses
 * Supabase Realtime when configured, with a slow poll as fallback. Rows render
 * statically — transform-based entrances broke painting in the prod build.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { computeHash } from "@accountability/core/integrity";
import { ListFilter, ArrowDownUp, Search, RefreshCw, ShieldCheck, ShieldAlert } from "lucide-react";
import { CollapseButton } from "@/components/sidebar-state";
import { StatusBadge, IntegrityBadge, type Status } from "@/components/badges";
import { EvidencePanel } from "./evidence-panel";
import { RunsList, RunTimeline, RunBackButton, buildRuns, type Run } from "./runs";
import { fmtTime, summarize } from "@/lib/event-format";
import { getBrowserSupabase } from "@/lib/supabase-browser";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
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
// Grid template: row-number gutter + data columns.
const GRID = "grid grid-cols-[48px_180px_150px_160px_minmax(280px,1fr)_150px_150px]";
const COLUMNS: { key: string; type: string }[] = [
  { key: "timestamp", type: "timestamptz" },
  { key: "agent_id", type: "text" },
  { key: "action_type", type: "text" },
  { key: "summary", type: "text" },
  { key: "status", type: "text" },
  { key: "integrity", type: "computed" },
];

export default function EventsPage() {
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [verify, setVerify] = useState<Record<string, VerifyResult>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [agent, setAgent] = useState("");
  const [status, setStatus] = useState<"" | Status>("");
  const [sinceMinutes, setSinceMinutes] = useState("");

  const [viewMode, setViewMode] = useState<"events" | "runs">("events");
  const [openRunKey, setOpenRunKey] = useState<string | null>(null);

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

  useEffect(() => {
    const id = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(id);
  }, [load]);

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

  const runs = useMemo(() => buildRuns(events), [events]);
  const openRun = useMemo<Run | null>(
    () => runs.find((r) => r.key === openRunKey) ?? null,
    [runs, openRunKey],
  );

  const integrity = useMemo(() => {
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
        return <span className="font-mono text-[12px] text-muted">{fmtTime(e.timestamp)}</span>;
      case "agent_id":
        return <span className="truncate font-mono text-[12px]">{e.agent_id}</span>;
      case "action_type":
        return <span className="truncate font-mono text-[12px]">{e.action_type}</span>;
      case "summary":
        return (
          <span title={summarize(e)} className="truncate text-[13px] text-muted">
            {summarize(e)}
          </span>
        );
      case "status":
        return <StatusBadge status={e.status} />;
      case "integrity":
        return <IntegrityBadge valid={integrityOf(e)} />;
      default:
        return null;
    }
  };

  return (
    <div className="flex h-full flex-col">
      {/* Toolbar */}
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border bg-surface px-2">
        <CollapseButton />
        <span className="h-4 w-px bg-border" />

        {openRun ? (
          <>
            <RunBackButton label="Runs" onClick={() => setOpenRunKey(null)} />
            <span className="truncate font-mono text-[12.5px]">{openRun.agentId}</span>
            <span className="text-[12px] text-muted">
              · {openRun.events.length} step{openRun.events.length === 1 ? "" : "s"}
            </span>
          </>
        ) : (
          <>
            <ViewToggle value={viewMode} onChange={setViewMode} />
            <span className="h-4 w-px bg-border" />
            <ToolbarSelect
              icon={<ListFilter className="h-3.5 w-3.5" strokeWidth={2} />}
              value={status}
              onChange={(v) => setStatus(v as "" | Status)}
              options={[
                ["", "Filter"],
                ["completed", "completed"],
                ["failed", "failed"],
                ["blocked", "blocked"],
                ["pending", "pending"],
              ]}
            />
            <ToolbarSelect
              icon={<ArrowDownUp className="h-3.5 w-3.5" strokeWidth={2} />}
              value={sinceMinutes}
              onChange={setSinceMinutes}
              options={[
                ["", "Sort"],
                ["5", "Last 5 min"],
                ["60", "Last hour"],
                ["1440", "Last 24 h"],
              ]}
            />
            <div className="ml-1 flex h-[26px] items-center gap-1.5 rounded-md border border-border bg-card px-2">
              <Search className="h-3.5 w-3.5 shrink-0 text-muted" strokeWidth={2} />
              <input
                value={agent}
                onChange={(e) => setAgent(e.target.value)}
                placeholder="agent_id"
                className="h-full w-28 bg-transparent text-[12px] outline-none placeholder:text-muted"
              />
            </div>
          </>
        )}

        <button
          onClick={() => void load()}
          aria-label="Refresh"
          className="ml-auto grid h-[26px] w-[26px] place-items-center rounded-md border border-border bg-card text-muted outline-none transition-colors hover:border-border-strong hover:text-foreground active:scale-[0.97] motion-reduce:active:scale-100"
        >
          <RefreshCw className="h-3.5 w-3.5" strokeWidth={2} />
        </button>
      </div>

      {viewMode === "runs" && openRun ? (
        <RunTimeline
          run={openRun}
          integrityOf={integrityOf}
          selectedId={selectedId}
          onSelectEvent={setSelectedId}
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
        <div className="min-w-[900px]">
          {/* Header row */}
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
                <span className="truncate text-[11px] lowercase text-muted">{c.type}</span>
              </div>
            ))}
          </div>

          {/* Body */}
          {loading && events.length === 0 ? (
            <div className="px-4 py-10 text-center text-[13px] text-muted">Loading…</div>
          ) : events.length === 0 ? (
            <EmptyState />
          ) : (
            events.map((e, i) => (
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
                <div className="flex items-center justify-center border-b border-r border-border text-[11px] tabular-nums text-muted">
                  {i + 1}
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

      {/* Footer */}
      <div className="flex h-9 shrink-0 items-center justify-between border-t border-border bg-surface px-3 text-[12px] text-muted">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-verified/60 motion-reduce:animate-none" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-verified" />
            </span>
            Live
          </span>
          <span className="text-border-strong">·</span>
          <span className="font-mono text-[11px] text-foreground/60">public.events</span>
          <span className="text-border-strong">·</span>
          <span className="tabular-nums">
            {events.length} row{events.length === 1 ? "" : "s"}
          </span>
        </div>

        {integrity.checked === 0 ? (
          <span className="inline-flex items-center gap-1.5 text-muted">
            <ShieldCheck className="h-3.5 w-3.5" strokeWidth={2} />
            Verifying…
          </span>
        ) : integrity.tampered === 0 ? (
          <span className="inline-flex items-center gap-1.5 font-medium text-verified">
            <ShieldCheck className="h-3.5 w-3.5" strokeWidth={2} />
            All {integrity.checked} records verified
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-md bg-failed/10 px-2 py-1 font-medium text-failed">
            <ShieldAlert className="h-3.5 w-3.5" strokeWidth={2} />
            {integrity.tampered} of {integrity.checked} tampered
          </span>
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

/* A bordered toolbar control that looks like Studio's Filter/Sort buttons but
 * is backed by a native <select> so it stays fully functional and accessible. */
function ToolbarSelect({
  icon,
  value,
  onChange,
  options,
}: {
  icon: React.ReactNode;
  value: string;
  onChange: (v: string) => void;
  options: [string, string][];
}) {
  const active = value !== "";
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-muted">
        {icon}
      </span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          "h-[26px] rounded-md border bg-card pl-7 pr-2 text-[12px] outline-none transition-colors",
          active
            ? "border-border-strong text-foreground"
            : "border-border text-muted hover:border-border-strong",
        )}
      >
        {options.map(([v, label]) => (
          <option key={v || "all"} value={v}>
            {label}
          </option>
        ))}
      </select>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-20 text-center">
      <div className="h-9 w-9 rounded-full border border-dashed border-border" />
      <p className="text-[14px] font-medium">waiting for your first event…</p>
      <p className="max-w-sm text-[13px] text-muted">
        Point an agent at this endpoint with{" "}
        <code className="font-mono text-foreground">track(agent, {"{ endpoint }"})</code>{" "}
        and rows will stream in here.
      </p>
    </div>
  );
}


"use client";

/*
 * EVENTS — the live evidence feed as a dense data table (TanStack Table) with a
 * right slide-in Evidence panel. Integrity is recomputed (not trusted): each
 * visible session's chain is re-verified via /api/verify, and on tamper the
 * panel shows STORED vs RECOMPUTED hash. Data wiring is unchanged from before.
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

const POLL_MS = 3000;
const ACCOUNT = "default";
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

  useEffect(() => {
    const id = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(id);
  }, [load]);

  const integrityOf = useCallback(
    (e: AgentEvent): boolean | null => verify[e.session_id]?.byId[e.id]?.valid ?? null,
    [verify],
  );

  const selected = useMemo(
    () => events.find((e) => e.id === selectedId) ?? null,
    [events, selectedId],
  );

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
          <span className="font-mono text-[12px]">{getValue<string>()}</span>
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

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <header className="flex items-end justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Events</h1>
          <p className="text-[13px] text-muted">Tamper-evident agent action ledger</p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[12px] text-muted">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-verified/60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-verified" />
          </span>
          Live
        </span>
      </header>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <input
          className="h-8 w-56 rounded-md border border-border bg-background px-2.5 text-[13px] outline-none transition-colors duration-150 placeholder:text-muted focus:border-primary/60 focus:ring-2 focus:ring-primary/20"
          placeholder="Filter agent_id…"
          value={agent}
          onChange={(e) => setAgent(e.target.value)}
        />
        <div className="flex items-center gap-1 rounded-md border border-border bg-surface p-0.5">
          {STATUS_FILTERS.map((s) => (
            <button
              key={s.value || "all"}
              onClick={() => setStatus(s.value)}
              className={cn(
                "rounded-[6px] px-2.5 py-1 text-[12px] font-medium outline-none transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.97] motion-reduce:active:scale-100",
                status === s.value
                  ? "bg-primary/10 text-primary"
                  : "text-muted hover:bg-foreground/5 hover:text-foreground",
              )}
            >
              {s.label}
            </button>
          ))}
        </div>
        <select
          className="h-8 rounded-md border border-border bg-background px-2 text-[13px] outline-none transition-colors duration-150 focus:border-primary/60 focus:ring-2 focus:ring-primary/20"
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

      {/* Table */}
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <table className="w-full border-collapse text-left text-[13px]">
          <thead>
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id} className="border-b border-border">
                {hg.headers.map((h) => (
                  <th
                    key={h.id}
                    className="px-4 py-2.5 text-[11px] font-medium uppercase tracking-wider text-muted"
                  >
                    {flexRender(h.column.columnDef.header, h.getContext())}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {loading && events.length === 0 ? (
              <EmptyRow colSpan={columns.length}>Loading…</EmptyRow>
            ) : events.length === 0 ? (
              <tr>
                <td colSpan={columns.length}>
                  <EmptyState />
                </td>
              </tr>
            ) : (
              table.getRowModel().rows.map((row, i) => (
                <EventRow
                  key={row.id}
                  index={i}
                  selected={row.id === selectedId}
                  onSelect={() => setSelectedId(row.id)}
                >
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="px-4 py-2.5 align-middle">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </EventRow>
              ))
            )}
          </tbody>
        </table>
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

/* Row with a staggered, interruptible (transition-based) entrance. */
function EventRow({
  index,
  selected,
  onSelect,
  children,
}: {
  index: number;
  selected: boolean;
  onSelect: () => void;
  children: React.ReactNode;
}) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const r = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(r);
  }, []);
  return (
    <tr
      onClick={onSelect}
      style={{ transitionDelay: `${Math.min(index, 10) * 35}ms` }}
      className={cn(
        "cursor-pointer border-b border-border/60 transition-[opacity,transform,background-color] duration-300 ease-out last:border-0 motion-reduce:translate-y-0",
        shown ? "translate-y-0 opacity-100" : "translate-y-1.5 opacity-0",
        selected ? "bg-primary/[0.06]" : "hover:bg-foreground/[0.03]",
      )}
    >
      {children}
    </tr>
  );
}

function EmptyRow({ children, colSpan }: { children: React.ReactNode; colSpan: number }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-4 py-10 text-center text-muted">
        {children}
      </td>
    </tr>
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

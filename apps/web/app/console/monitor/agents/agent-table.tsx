"use client";

/*
 * Agents table primitives — grid, header, and per-row cells of the Monitor
 * Agents overview. Extracted from agents-list.tsx so the console table and the
 * marketing product page render the SAME cells. The console wraps the cells in a
 * <Link> to the agent's scoped events; the marketing surface renders them
 * statically.
 */

import { CaretRight, ShieldCheck, ShieldWarning } from "@phosphor-icons/react";
import { fmtTime } from "@/lib/event-format";
import { cn } from "@/lib/utils";

export interface AgentRow {
  agent_id: string;
  total: number;
  completed: number;
  failed: number;
  blocked: number;
  pending: number;
  sessions: number;
  last_active: string;
  integrity: { state: "verified" | "tampered" | "checking"; checked: number; tampered: number };
}

export const AGENTS_GRID =
  "grid grid-cols-[48px_minmax(160px,1.2fr)_180px_90px_minmax(220px,1fr)_150px_40px]";
export const AGENTS_COLS = ["agent_id", "last_active", "events", "status", "verified", ""];

export function AgentsHeader() {
  return (
    <div className={cn(AGENTS_GRID, "h-9 bg-surface")}>
      <div className="border-b border-r border-border" />
      {AGENTS_COLS.map((c, i) => (
        <div key={c || `c${i}`} className="flex items-center border-b border-r border-border px-3 last:border-r-0">
          <span className="truncate font-mono text-[12px] font-medium text-foreground">{c}</span>
        </div>
      ))}
    </div>
  );
}

/** The cells of an agent row (no wrapper), shared by console + marketing. */
export function AgentCells({ a, index }: { a: AgentRow; index: number }) {
  return (
    <>
      <div className="flex items-center justify-center border-b border-r border-border text-[11px] tabular-nums text-faint">
        {index}
      </div>
      <div className="flex items-center gap-2 overflow-hidden border-b border-r border-border px-3">
        <span className="truncate font-mono text-[12.5px] text-foreground">{a.agent_id}</span>
        <span className="shrink-0 text-[11px] text-faint">{a.sessions} run{a.sessions === 1 ? "" : "s"}</span>
      </div>
      <div className="flex items-center overflow-hidden border-b border-r border-border px-3">
        <span className="truncate font-mono text-[12px] text-faint">{fmtTime(a.last_active)}</span>
      </div>
      <div className="flex items-center border-b border-r border-border px-3 text-[12.5px] tabular-nums">{a.total}</div>
      <div className="flex items-center gap-2.5 overflow-hidden border-b border-r border-border px-3">
        <StatusCounts a={a} />
      </div>
      <div className="flex items-center border-b border-r border-border px-3">
        <IntegrityRollup integrity={a.integrity} />
      </div>
      <div className="flex items-center justify-center border-b border-border">
        <CaretRight size={16} className="text-muted" />
      </div>
    </>
  );
}

/* Per-status counts as small dotted chips; zero-count statuses are omitted. */
export function StatusCounts({ a }: { a: AgentRow }) {
  const items: { key: string; n: number; dot: string }[] = [
    { key: "completed", n: a.completed, dot: "bg-verified" },
    { key: "failed", n: a.failed, dot: "bg-failed" },
    { key: "blocked", n: a.blocked, dot: "bg-blocked" },
    { key: "pending", n: a.pending, dot: "bg-pending" },
  ].filter((x) => x.n > 0);

  if (items.length === 0) return <span className="text-[12px] text-faint">none</span>;

  return (
    <span className="flex items-center gap-2.5 truncate">
      {items.map((x) => (
        <span key={x.key} className="inline-flex items-center gap-1 text-[12px] text-muted">
          <span className={cn("h-1.5 w-1.5 rounded-full", x.dot)} />
          <span className="tabular-nums text-foreground">{x.n}</span>
          <span className="hidden lg:inline">{x.key}</span>
        </span>
      ))}
    </span>
  );
}

/* High-contrast verified roll-up. Full contrast, never faded. */
export function IntegrityRollup({ integrity }: { integrity: AgentRow["integrity"] }) {
  if (integrity.state === "checking") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-1.5 py-0.5 text-[11px] font-medium text-muted">
        <span className="h-1.5 w-1.5 rounded-full bg-pending" />
        checking…
      </span>
    );
  }
  if (integrity.state === "tampered") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-tampered/40 bg-tampered/10 px-1.5 py-0.5 text-[11px] font-semibold text-tampered">
        <ShieldWarning size={14} weight="fill" />
        {integrity.tampered} tampered
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-verified/30 bg-verified/10 px-1.5 py-0.5 text-[11px] font-semibold text-verified">
      <ShieldCheck size={14} weight="fill" />
      All verified
    </span>
  );
}

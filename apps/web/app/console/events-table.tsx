"use client";

/*
 * Events table primitives — the grid template, column set, header, and per-row
 * cells of the Monitor events grid. Extracted from events-view.tsx so the
 * console grid and the marketing product pages render the SAME cells (same
 * formatters, same badges). The console wraps these cells in a clickable row
 * that opens the Evidence panel; the marketing surface renders them statically.
 */

import { StatusBadge, IntegrityBadge } from "@/components/badges";
import { fmtTime, summarize } from "@/lib/event-format";
import { eventCost, fmtUsd, fmtTokens } from "@/lib/cost";
import { cn } from "@/lib/utils";
import type { AgentEvent } from "./types";

// Grid template: row-number gutter + data columns.
export const EVENTS_GRID =
  "grid grid-cols-[48px_170px_150px_150px_minmax(240px,1fr)_130px_120px_130px]";

export const EVENTS_COLUMNS: { key: string; type: string }[] = [
  { key: "timestamp", type: "timestamptz" },
  { key: "agent_id", type: "text" },
  { key: "action_type", type: "text" },
  { key: "summary", type: "text" },
  { key: "cost", type: "usd" },
  { key: "status", type: "text" },
  { key: "verified", type: "computed" },
];

export function EventsHeader() {
  return (
    <div className={cn(EVENTS_GRID, "h-9 bg-surface")}>
      <div className="border-b border-r border-border" />
      {EVENTS_COLUMNS.map((c) => (
        <div
          key={c.key}
          className="flex items-center gap-1.5 border-b border-r border-border px-3 last:border-r-0"
        >
          <span className="truncate font-mono text-[12px] font-medium text-foreground">{c.key}</span>
          <span className="truncate text-[11px] lowercase text-faint">{c.type}</span>
        </div>
      ))}
    </div>
  );
}

/** Render one column's cell for an event. `integrity` is the recomputed verdict. */
export function eventCell(e: AgentEvent, key: string, integrity: boolean | null) {
  switch (key) {
    case "timestamp":
      return <span className="font-mono text-[12px] text-faint">{fmtTime(e.timestamp)}</span>;
    case "agent_id":
      return <span className="truncate font-mono text-[12px] text-secondary">{e.agent_id}</span>;
    case "action_type":
      return <span className="truncate font-mono text-[12px] text-secondary">{e.action_type}</span>;
    case "summary":
      return (
        <span title={summarize(e)} className="truncate text-[13px] text-muted">
          {summarize(e)}
        </span>
      );
    case "cost": {
      const c = eventCost(e);
      if (!c) return <span className="font-mono text-[12px] text-faint">—</span>;
      return (
        <span className="flex items-baseline gap-1.5 truncate" title={`${c.totalTokens} tokens`}>
          <span className="font-mono text-[12px] tabular-nums text-foreground">{fmtUsd(c.costUsd)}</span>
          <span className="font-mono text-[11px] tabular-nums text-faint">{fmtTokens(c.totalTokens)}</span>
        </span>
      );
    }
    case "status":
      return <StatusBadge status={e.status} />;
    case "verified":
      return <IntegrityBadge valid={integrity} />;
    default:
      return null;
  }
}

/** The data cells of an event row (no row wrapper), shared by console + marketing. */
export function EventCells({ e, integrity, index }: { e: AgentEvent; integrity: boolean | null; index: number }) {
  return (
    <>
      <div className="flex items-center justify-center border-b border-r border-border text-[11px] tabular-nums text-faint">
        {index}
      </div>
      {EVENTS_COLUMNS.map((c) => (
        <div
          key={c.key}
          className="flex items-center overflow-hidden border-b border-r border-border px-3 last:border-r-0"
        >
          {eventCell(e, c.key, integrity)}
        </div>
      ))}
    </>
  );
}

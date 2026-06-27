"use client";

/*
 * CAUSAL GRAPH VIEW. Renders a session's causal dependency graph: nodes are
 * actions in causal order (colored by reversibility class), edges link an action
 * to an earlier one it depended on (shared entity / produced id), and a pivot
 * line marks the point of no return. Dense and engineered, not a generic flow
 * diagram: a left gutter of hairline arcs over a calm node column.
 */

import { useEffect, useMemo, useState } from "react";
import { ReversibilityBadge, type Reversibility } from "@/components/badges";
import { CONSOLE_ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";

export interface GNode {
  event_id: string;
  index: number;
  action_type: string;
  classification: Reversibility;
  status: string;
  is_compensation: boolean;
  entities: string[];
}
export interface GEdge {
  from: string;
  to: string;
  via: string;
}
export interface Graph {
  nodes: GNode[];
  edges: GEdge[];
  pivot_index: number;
}

const ROW_H = 36;
const GUTTER = 26;
const LANE_W = 11;
const MAX_LANES = 4;

/**
 * Render a session's causal graph. The console passes `sessionId` and the graph
 * is fetched; the marketing product page passes a static `graph` directly (same
 * rendering, no backend). Exactly one of the two is supplied.
 *
 * `variant` controls only the NODE ROW chrome (the SVG arc gutter is identical):
 *   marketing (default) — the bordered ReversibilityBadge chip, mono throughout.
 *   console             — the console row grammar: the spine dot is the node marker,
 *                         step number is quiet Inter, the action token stays mono
 *                         (it's code), and the reversibility class is a BORDERLESS
 *                         quiet label (not a chip). Lets the deep-dive graph read as
 *                         the same flat rows as the rest of Runs without disturbing
 *                         the arcs (which need the fixed ROW_H) or the marketing page.
 */
export function CausalGraphView({
  sessionId,
  graph: staticGraph,
  variant = "marketing",
}: {
  sessionId?: string;
  graph?: Graph;
  variant?: "marketing" | "console";
}) {
  const console_ = variant === "console";
  const [fetched, setFetched] = useState<Graph | null>(null);
  const [loading, setLoading] = useState(!staticGraph);

  useEffect(() => {
    if (staticGraph || !sessionId) return;
    let alive = true;
    setLoading(true);
    fetch(
      `/api/reversibility/graph?account_id=${encodeURIComponent(CONSOLE_ACCOUNT)}&session_id=${encodeURIComponent(sessionId)}`,
      { cache: "no-store" },
    )
      .then((r) => r.json())
      .then((d) => alive && setFetched(d?.nodes ? (d as Graph) : null))
      .catch(() => {})
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [sessionId, staticGraph]);

  const graph = staticGraph ?? fetched;

  // Forward (non-compensation) nodes carry the run's causal structure.
  const nodes = useMemo(() => (graph ? graph.nodes.filter((n) => !n.is_compensation) : []), [graph]);
  const indexOf = useMemo(() => new Map(nodes.map((n, i) => [n.event_id, i])), [nodes]);

  // Assign each edge a lane (greedy interval scheduling) so arcs don't overlap.
  const laned = useMemo(() => {
    if (!graph) return [] as { from: number; to: number; lane: number }[];
    const edges = graph.edges
      .map((e) => ({ from: indexOf.get(e.from), to: indexOf.get(e.to) }))
      .filter((e): e is { from: number; to: number } => e.from !== undefined && e.to !== undefined)
      .sort((a, b) => Math.min(a.from, a.to) - Math.min(b.from, b.to));
    const laneEnds: number[] = [];
    return edges.map((e) => {
      const lo = Math.min(e.from, e.to);
      const hi = Math.max(e.from, e.to);
      let lane = laneEnds.findIndex((end) => end < lo);
      if (lane === -1) {
        lane = laneEnds.length;
        laneEnds.push(hi);
      } else {
        laneEnds[lane] = hi;
      }
      return { from: e.from, to: e.to, lane: Math.min(lane, MAX_LANES - 1) };
    });
  }, [graph, indexOf]);

  if (loading) {
    return <div className="px-4 py-8 text-center text-[12.5px] text-muted">Building causal graph…</div>;
  }
  if (!graph || nodes.length === 0) {
    return (
      <div className="px-4 py-8 text-center text-[12.5px] text-muted">
        No causal structure to show for this run yet.
      </div>
    );
  }

  const height = nodes.length * ROW_H;
  const gx = GUTTER;
  const y = (i: number) => i * ROW_H + ROW_H / 2;
  const pivotI = graph.pivot_index >= 0 ? indexOf.get(graph.nodes[graph.pivot_index]?.event_id) : undefined;

  return (
    <div className="relative" style={{ paddingLeft: gx + 8 }}>
      {/* Edge gutter */}
      <svg
        width={gx}
        height={height}
        className="absolute left-0 top-0"
        aria-hidden
        style={{ overflow: "visible" }}
      >
        {laned.map((e, i) => {
          const x = gx - 4 - e.lane * LANE_W;
          const y1 = y(e.from);
          const y2 = y(e.to);
          const bow = x - 6;
          return (
            <path
              key={i}
              d={`M ${gx} ${y1} C ${bow} ${y1}, ${bow} ${y2}, ${gx} ${y2}`}
              fill="none"
              stroke="rgb(var(--border-strong))"
              strokeWidth={1.25}
            />
          );
        })}
      </svg>

      {/* Nodes */}
      <ol className="relative">
        {nodes.map((n, i) => (
          <li key={n.event_id} className="relative" style={{ height: ROW_H }}>
            {pivotI !== undefined && i === pivotI && (
              <span className="pointer-events-none absolute -left-[34px] right-0 top-0 flex items-center gap-2">
                <span className="text-[9px] font-semibold uppercase tracking-wider text-pending">pivot</span>
                <span className="h-px flex-1 bg-pending/40" />
              </span>
            )}
            <div className="flex h-full items-center gap-2.5">
              <span
                className={cn(
                  "absolute h-2 w-2 rounded-full ring-2 ring-card",
                  CLASS_DOT[n.classification],
                )}
                style={{ left: -12 }}
              />
              <span
                className={cn(
                  "w-5 shrink-0 text-right tabular-nums text-[11px] text-faint",
                  console_ ? "font-normal" : "font-mono",
                )}
              >
                {i + 1}
              </span>
              {console_ ? (
                // Borderless quiet label — the spine dot already carries the class
                // color, so the row reads flat like every other console row.
                <span className="shrink-0 text-[11.5px] text-muted">
                  {CLASS_LABEL[n.classification]}
                </span>
              ) : (
                <ReversibilityBadge kind={n.classification} />
              )}
              <code className="min-w-0 flex-1 truncate font-mono text-[12.5px] text-foreground">
                {n.action_type}
              </code>
              <span
                className={cn(
                  "shrink-0 text-[11px] text-faint",
                  console_ ? "" : "font-mono",
                )}
              >
                {n.status}
              </span>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

const CLASS_DOT: Record<Reversibility, string> = {
  idempotent: "bg-verified",
  reversible: "bg-verified",
  compensable: "bg-accent",
  pivot: "bg-pending",
  irreversible: "bg-muted",
};

const CLASS_LABEL: Record<Reversibility, string> = {
  idempotent: "Idempotent",
  reversible: "Reversible",
  compensable: "Compensable",
  pivot: "Pivot",
  irreversible: "Irreversible",
};

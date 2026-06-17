"use client";

/*
 * CAUSAL GRAPH SHOWCASE — a faithful slice of the run timeline's causal graph
 * (apps/web/app/console/causal-graph.tsx). Nodes are the run's actions in causal
 * order; arcs in the left gutter are dependencies (shared entities); a pivot
 * line marks the point of no return. Not interactive — on enter, the dependency
 * arcs draw in and the nodes settle. Uses the real ReversibilityBadge.
 */

import { ReversibilityBadge, type Reversibility } from "@/components/badges";
import { ShowcaseFrame, useInViewOnce, useReduce } from "./primitives";

type Node = { kind: Reversibility; action: string; status: string };

const NODES: Node[] = [
  { kind: "idempotent", action: "lookup_order", status: "completed" },
  { kind: "reversible", action: "create_record", status: "completed" },
  { kind: "compensable", action: "charge", status: "completed" },
  { kind: "pivot", action: "place_order", status: "completed" },
  { kind: "irreversible", action: "send_email", status: "completed" },
];
const EDGES: [number, number][] = [
  [0, 1],
  [1, 3],
  [2, 3],
];
const PIVOT = 3;

const ROW = 46;
const GUT = 36;
const CX = 20;

const DOT: Record<Reversibility, string> = {
  idempotent: "var(--verified)",
  reversible: "var(--verified)",
  compensable: "var(--accent)",
  pivot: "var(--pending)",
  irreversible: "var(--muted)",
};

export function CausalShowcase() {
  const reduce = useReduce();
  const { ref, inView } = useInViewOnce<HTMLDivElement>();
  const drawn = inView || reduce;
  const cy = (i: number) => i * ROW + ROW / 2;
  const H = NODES.length * ROW;

  return (
    <div ref={ref}>
      <ShowcaseFrame>
        <div className="flex h-11 items-center gap-2 border-b border-border bg-surface px-4">
          <span className="text-[13px] font-medium text-foreground">Causal graph</span>
          <span className="ml-auto font-mono text-[11px] text-muted">edges = dependencies</span>
        </div>

        <div className="relative bg-background px-4 py-3">
          <div className="relative" style={{ minHeight: H }}>
            {/* Gutter: spine + dependency arcs + class dots */}
            <svg width={GUT} height={H} className="absolute left-0 top-0" aria-hidden style={{ overflow: "visible" }}>
              <line x1={CX} y1={cy(0)} x2={CX} y2={cy(NODES.length - 1)} stroke="rgb(var(--border-strong))" strokeWidth={1} />
              {EDGES.map(([a, b], i) => {
                const ya = cy(a);
                const yb = cy(b);
                const len = Math.abs(yb - ya) + 40;
                return (
                  <path
                    key={i}
                    d={`M ${CX} ${ya} C 4 ${ya} 4 ${yb} ${CX} ${yb}`}
                    fill="none"
                    stroke="rgb(var(--border-strong))"
                    strokeWidth={1.25}
                    style={{
                      strokeDasharray: len,
                      strokeDashoffset: drawn ? 0 : len,
                      transition: reduce ? undefined : `stroke-dashoffset 0.6s ease-out ${0.2 + i * 0.15}s`,
                    }}
                  />
                );
              })}
              {NODES.map((n, i) => (
                <circle
                  key={i}
                  cx={CX}
                  cy={cy(i)}
                  r={4}
                  fill={`rgb(${DOT[n.kind]})`}
                  stroke="rgb(var(--card))"
                  strokeWidth={2}
                  style={{
                    transformBox: "fill-box",
                    transformOrigin: "center",
                    transform: drawn ? "scale(1)" : "scale(0)",
                    transition: reduce ? undefined : `transform 0.3s ease-out ${i * 0.12}s`,
                  }}
                />
              ))}
            </svg>

            {/* Rows */}
            <div style={{ paddingLeft: GUT }}>
              {NODES.map((n, i) => (
                <div key={i} className="relative flex items-center gap-2.5" style={{ height: ROW }}>
                  {i === PIVOT && (
                    <div className="absolute -top-0 left-0 right-0 flex items-center gap-2" style={{ top: -1 }}>
                      <span className="text-[9px] font-semibold uppercase tracking-wide text-pending">pivot</span>
                      <span className="h-px flex-1 bg-pending/40" />
                    </div>
                  )}
                  <span className="w-4 font-mono text-[11px] tabular-nums text-faint">{i + 1}</span>
                  <ReversibilityBadge kind={n.kind} />
                  <code className="font-mono text-[12.5px] text-foreground">{n.action}</code>
                  <span className="ml-auto font-mono text-[11px] text-faint">{n.status}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </ShowcaseFrame>
    </div>
  );
}

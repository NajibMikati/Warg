"use client";

/*
 * CAUSAL DIAGRAM (deep-dive) — a polished node-link view of one run's causal
 * structure, built for a non-engineer to read top-to-bottom. Steps are clean node
 * CARDS on a connector spine; smooth bezier arcs in the left gutter draw each
 * dependency (which earlier step a step built on); the entity that links them
 * (order, refund, record) is named on the card ("needs order 1005"); the
 * point-of-no-return is a labelled lane. One accent, hairlines, the reversibility
 * color scale. Console-only — marketing keeps its own CausalGraphView.
 */

import { useEffect, useMemo, useState } from "react";
import { Lock } from "@phosphor-icons/react";
import { CONSOLE_ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";
import { DefinedTerm } from "@/components/console/info-hint";
import type { Reversibility } from "@/components/badges";
import type { Graph } from "../../../causal-graph";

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
/** CSS custom-property name per class, for SVG fill/stroke. */
const CLASS_VAR: Record<Reversibility, string> = {
  idempotent: "--verified",
  reversible: "--verified",
  compensable: "--accent",
  pivot: "--pending",
  irreversible: "--muted",
};

const ACTION_LABEL: Record<string, string> = {
  llm_completion: "Model decision",
  lookup_order: "Look up order",
  check_inventory: "Check inventory",
  issue_refund: "Issue refund",
  process_return: "Process return",
  apply_store_credit: "Apply store credit",
  send_email_reply: "Send email reply",
  create_record: "Create record",
  charge: "Charge card",
};
function actionLabel(key: string): string {
  const k = key.toLowerCase();
  if (ACTION_LABEL[k]) return ACTION_LABEL[k];
  const words = k.replace(/[_-]+/g, " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "Action";
}

const VIA_PREFIX: Record<string, string> = {
  order: "order",
  customer: "customer",
  txn: "transaction",
  record: "record",
  list: "list",
  item: "item",
  email: "email",
};
function humanVia(via: string): string {
  const [head, ...rest] = via.split(":");
  const label = VIA_PREFIX[head];
  if (label && rest.length) return `${label} ${rest.join(" ")}`;
  return via.replace(/:/g, " ");
}

const ROW_H = 70;
const LANE_W = 13;
const MAX_LANES = 5;
const CARD_GAP = 22;

export function CausalDiagram({ sessionId }: { sessionId: string }) {
  const [graph, setGraph] = useState<Graph | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!sessionId) return;
    let alive = true;
    setLoading(true);
    fetch(
      `/api/reversibility/graph?account_id=${encodeURIComponent(CONSOLE_ACCOUNT)}&session_id=${encodeURIComponent(sessionId)}`,
      { cache: "no-store" },
    )
      .then((r) => r.json())
      .then((d) => alive && setGraph(d?.nodes ? (d as Graph) : null))
      .catch(() => {})
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [sessionId]);

  const nodes = useMemo(
    () => (graph ? graph.nodes.filter((n) => !n.is_compensation) : []),
    [graph],
  );
  const orderOf = useMemo(() => new Map(nodes.map((n, i) => [n.event_id, i])), [nodes]);

  // Arc edges: earlier (from) → later (to), greedily lane-assigned so they don't overlap.
  const laned = useMemo(() => {
    if (!graph) return [] as { from: number; to: number; lane: number }[];
    const edges = graph.edges
      .map((e) => ({ from: orderOf.get(e.from), to: orderOf.get(e.to) }))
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
  }, [graph, orderOf]);

  // Per node: the distinct linking entities of its incoming dependencies.
  const needsByNode = useMemo(() => {
    const map = new Map<string, string[]>();
    if (!graph) return map;
    for (const e of graph.edges) {
      if (orderOf.get(e.from) === undefined || orderOf.get(e.to) === undefined) continue;
      const via = humanVia(e.via);
      const list = map.get(e.to) ?? [];
      if (!list.includes(via)) list.push(via);
      map.set(e.to, list);
    }
    return map;
  }, [graph, orderOf]);

  const pivotOrder = useMemo(() => {
    if (!graph || graph.pivot_index < 0) return -1;
    const pivotId = graph.nodes[graph.pivot_index]?.event_id;
    return pivotId !== undefined ? (orderOf.get(pivotId) ?? -1) : -1;
  }, [graph, orderOf]);

  const classesPresent = useMemo(() => {
    const set = new Set<Reversibility>();
    for (const n of nodes) set.add(n.classification);
    return [...set];
  }, [nodes]);

  if (loading) {
    return <div className="px-2 py-12 text-center text-[12.5px] text-muted">Building the causal map…</div>;
  }
  if (!graph || nodes.length === 0) {
    return (
      <div className="px-2 py-12 text-center text-[12.5px] text-muted">
        No causal structure to show for this run yet.
      </div>
    );
  }

  const maxLane = laned.length ? Math.max(...laned.map((l) => l.lane)) : 0;
  const spineX = 16 + maxLane * LANE_W;
  const cardLeft = spineX + CARD_GAP;
  const height = nodes.length * ROW_H;
  const y = (i: number) => i * ROW_H + ROW_H / 2;

  return (
    <div>
      {/* One calm sentence so the diagram explains itself. */}
      <p className="mb-4 max-w-prose text-[12.5px] leading-relaxed text-muted">
        Each step and the earlier step it built on (they touched the same order, refund, or record).
        After the <span className="font-medium text-pending">point of no return</span>, the run can no
        longer be cleanly undone.
      </p>

      {classesPresent.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-1.5">
          {classesPresent.map((c) => (
            <span key={c} className="flex items-center gap-1.5 text-[11px] text-muted">
              <span className={cn("h-2 w-2 rounded-full", CLASS_DOT[c])} />
              <DefinedTerm term={c}>{CLASS_LABEL[c]}</DefinedTerm>
            </span>
          ))}
        </div>
      )}

      <div className="relative" style={{ height }}>
        {/* Spine + dependency arcs (left gutter). */}
        <svg
          width={spineX + 6}
          height={height}
          className="pointer-events-none absolute left-0 top-0"
          aria-hidden
        >
          <defs>
            <marker id="cd-arrow" markerWidth="7" markerHeight="7" refX="4.5" refY="3" orient="auto">
              <path d="M0,0 L6,3 L0,6 Z" fill="rgb(var(--border-strong))" />
            </marker>
          </defs>
          {/* Spine */}
          <line
            x1={spineX}
            y1={y(0)}
            x2={spineX}
            y2={y(nodes.length - 1)}
            stroke="rgb(var(--border))"
            strokeWidth={1.5}
          />
          {/* Arcs: bow LEFT of the spine, one lane each. */}
          {laned.map((e, i) => {
            const y1 = y(e.from);
            const y2 = y(e.to);
            const bow = spineX - 8 - e.lane * LANE_W;
            return (
              <path
                key={i}
                d={`M ${spineX} ${y1} C ${bow} ${y1}, ${bow} ${y2}, ${spineX} ${y2}`}
                fill="none"
                stroke="rgb(var(--border-strong))"
                strokeWidth={1.5}
                strokeLinecap="round"
                markerEnd="url(#cd-arrow)"
              />
            );
          })}
          {/* Node markers on the spine (ring punches through the spine). */}
          {nodes.map((n, i) => (
            <g key={n.event_id}>
              <circle cx={spineX} cy={y(i)} r={6} fill="rgb(var(--card))" />
              <circle cx={spineX} cy={y(i)} r={4} fill={`rgb(var(${CLASS_VAR[n.classification]}))`} />
            </g>
          ))}
        </svg>

        {/* Point-of-no-return lane. */}
        {pivotOrder > 0 && (
          <div
            className="absolute right-0 z-10 flex items-center gap-2"
            style={{ top: pivotOrder * ROW_H + 4, left: cardLeft }}
          >
            <Lock size={11} weight="fill" className="shrink-0 text-pending" />
            <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wider text-pending">
              Point of no return
            </span>
            <span className="h-px flex-1 bg-pending/30" />
          </div>
        )}

        {/* Node cards. */}
        {nodes.map((n, i) => {
          const needs = needsByNode.get(n.event_id) ?? [];
          return (
            <div
              key={n.event_id}
              className="absolute flex items-center"
              style={{ top: i * ROW_H, height: ROW_H, left: cardLeft, right: 0 }}
            >
              <div className="flex w-full items-center gap-3 rounded-lg border border-border bg-card px-3 py-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors duration-150 hover:border-border-strong">
                <span className="w-12 shrink-0 text-[11px] tabular-nums text-faint">Step {i + 1}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-medium text-foreground">
                    {actionLabel(n.action_type)}
                  </div>
                  {needs.length > 0 ? (
                    <div className="mt-1 flex flex-wrap items-center gap-1 text-[11px]">
                      <span className="text-faint">needs</span>
                      {needs.slice(0, 3).map((v) => (
                        <span
                          key={v}
                          className="rounded bg-foreground/[0.05] px-1.5 py-0.5 text-muted"
                        >
                          {v}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <div className="mt-1 text-[11px] text-faint">
                      {i === 0 ? "Where the run starts" : "Independent of earlier steps"}
                    </div>
                  )}
                </div>
                <span className="flex shrink-0 items-center gap-1.5 text-[11.5px] text-muted">
                  <span className={cn("h-2 w-2 rounded-full", CLASS_DOT[n.classification])} />
                  <DefinedTerm term={n.classification}>{CLASS_LABEL[n.classification]}</DefinedTerm>
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

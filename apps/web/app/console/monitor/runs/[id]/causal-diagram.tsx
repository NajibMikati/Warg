"use client";

/*
 * CAUSAL DIAGRAM (deep-dive) — a LEGIBLE dependency view for one run, built for a
 * non-engineer to read top-to-bottom: "this step built on that earlier step,
 * because they touched the same order / refund / record." The previous gutter-of-
 * bowed-arcs read as noise; this is explicit instead — each step is a row on a
 * spine, its dependencies are stated in plain English ("builds on step 2 · order
 * 1005"), and the point-of-no-return is a labelled divider. Reads like the rest of
 * the console (StatusGlyph grammar, one accent, hairlines) — NOT a generic flow
 * diagram. Marketing keeps its own CausalGraphView; this is console-only.
 */

import { useEffect, useMemo, useState } from "react";
import { ArrowBendDownRight, Lock } from "@phosphor-icons/react";
import { CONSOLE_ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";
import type { Reversibility } from "@/components/badges";
import type { Graph } from "../../../causal-graph";

/** Reversibility class → the spine dot color + its plain label. */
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

/** A handful of actions read better with an authored label; everything else is
 *  just the tool name spaced out and sentence-cased. */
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

/** "order:1005" → "order 1005"; "txn:refund_x" → "transaction refund_x". The via
 *  is the shared identifier that links two steps (the "why" of the dependency). */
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

  // Forward run only (compensations excluded), in causal order.
  const nodes = useMemo(
    () => (graph ? graph.nodes.filter((n) => !n.is_compensation) : []),
    [graph],
  );
  const orderOf = useMemo(
    () => new Map(nodes.map((n, i) => [n.event_id, i])),
    [nodes],
  );

  // For each node, the earlier steps it builds on: { step (1-based), via }.
  const depsByNode = useMemo(() => {
    const map = new Map<string, { step: number; via: string }[]>();
    if (!graph) return map;
    for (const e of graph.edges) {
      const to = orderOf.get(e.to);
      const from = orderOf.get(e.from);
      if (to === undefined || from === undefined) continue;
      const list = map.get(e.to) ?? [];
      if (!list.some((d) => d.step === from + 1)) {
        list.push({ step: from + 1, via: humanVia(e.via) });
      }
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
    return <div className="px-2 py-10 text-center text-[12.5px] text-muted">Building the causal map…</div>;
  }
  if (!graph || nodes.length === 0) {
    return (
      <div className="px-2 py-10 text-center text-[12.5px] text-muted">
        No causal structure to show for this run yet.
      </div>
    );
  }

  return (
    <div>
      {/* What this is — one calm sentence, so the diagram explains itself. */}
      <p className="mb-4 max-w-prose text-[12.5px] leading-relaxed text-muted">
        Each step and the earlier step it built on (they touched the same order, refund, or record).
        After the <span className="font-medium text-pending">point of no return</span>, the run can no
        longer be cleanly undone.
      </p>

      {/* Legend — only the classes that actually appear. */}
      {classesPresent.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1.5">
          {classesPresent.map((c) => (
            <span key={c} className="flex items-center gap-1.5 text-[11px] text-muted">
              <span className={cn("h-2 w-2 rounded-full", CLASS_DOT[c])} />
              {CLASS_LABEL[c]}
            </span>
          ))}
        </div>
      )}

      {/* The spine: steps top-to-bottom, dependencies stated under each. */}
      <ol className="relative ml-1">
        <span aria-hidden className="pointer-events-none absolute left-[5px] top-3 bottom-3 w-px bg-border" />
        {nodes.map((n, i) => {
          const deps = depsByNode.get(n.event_id) ?? [];
          const isPivot = pivotOrder >= 0 && i === pivotOrder;
          return (
            <li key={n.event_id} className="relative">
              {isPivot && (
                <div className="my-2 flex items-center gap-2 pl-5">
                  <Lock size={12} weight="fill" className="text-pending" />
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-pending">
                    Point of no return
                  </span>
                  <span className="h-px flex-1 bg-pending/30" />
                </div>
              )}
              <div className="relative flex gap-3 py-2">
                {/* Spine dot + step number */}
                <span
                  className={cn(
                    "relative z-10 mt-1 h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-card",
                    CLASS_DOT[n.classification],
                  )}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span className="text-[11px] tabular-nums text-faint">Step {i + 1}</span>
                    <span className="text-[13px] font-medium text-foreground">
                      {actionLabel(n.action_type)}
                    </span>
                    <span className="text-[11.5px] text-muted">{CLASS_LABEL[n.classification]}</span>
                  </div>
                  {deps.length > 0 ? (
                    <div className="mt-1 flex flex-col gap-0.5">
                      {deps.map((d, k) => (
                        <span
                          key={k}
                          className="flex items-center gap-1.5 text-[12px] text-secondary"
                        >
                          <ArrowBendDownRight size={12} className="shrink-0 text-faint" />
                          builds on <span className="font-medium text-foreground">step {d.step}</span>
                          <span className="text-faint">·</span>
                          <span className="text-muted">{d.via}</span>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="mt-1 block text-[12px] text-faint">
                      {i === 0 ? "Where the run starts" : "Independent — depends on nothing earlier"}
                    </span>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

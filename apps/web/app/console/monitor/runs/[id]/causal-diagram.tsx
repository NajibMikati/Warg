"use client";

/*
 * CAUSAL DIAGRAM (deep-dive) — what each step needed from the steps before it,
 * written so a non-engineer can read it top to bottom.
 *
 * We deliberately DO NOT draw dependency arcs: curved lines between steps read as
 * spaghetti and break our rules (no bespoke decoration, content on the page
 * ground). Instead each step says its dependency in PLAIN ENGLISH and references
 * the earlier step BY NUMBER ("Builds on step 1"), so you trace it by reading, not
 * by following lines. A single straight spine shows order; the point of no return
 * is one clearly labelled divider. Mirrors the Runs rail timeline grammar.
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

/** "step 1" / "steps 1 and 3" / "steps 1, 2, and 4" — read like a sentence. */
function fmtSteps(nums: number[]): string {
  const s = nums.map((n) => `step ${n}`);
  if (s.length === 1) return s[0];
  if (s.length === 2) return `${s[0]} and ${s[1]}`;
  return `${s.slice(0, -1).join(", ")}, and ${s[s.length - 1]}`;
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

  const nodes = useMemo(
    () => (graph ? graph.nodes.filter((n) => !n.is_compensation) : []),
    [graph],
  );
  const orderOf = useMemo(() => new Map(nodes.map((n, i) => [n.event_id, i])), [nodes]);

  // Per node: which earlier STEPS it depends on, and the entities that link them.
  const depsByNode = useMemo(() => {
    const map = new Map<string, { steps: number[]; entities: string[] }>();
    if (!graph) return map;
    for (const e of graph.edges) {
      const fromOrd = orderOf.get(e.from);
      const toOrd = orderOf.get(e.to);
      if (fromOrd === undefined || toOrd === undefined) continue;
      const entry = map.get(e.to) ?? { steps: [], entities: [] };
      if (!entry.steps.includes(fromOrd + 1)) entry.steps.push(fromOrd + 1);
      const via = humanVia(e.via);
      if (via && !entry.entities.includes(via)) entry.entities.push(via);
      map.set(e.to, entry);
    }
    for (const v of map.values()) v.steps.sort((a, b) => a - b);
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
    return <div className="px-2 py-12 text-center text-[12.5px] text-muted">Building the map…</div>;
  }
  if (!graph || nodes.length === 0) {
    return (
      <div className="px-2 py-12 text-center text-[12.5px] text-muted">
        No causal structure to show for this run yet.
      </div>
    );
  }

  return (
    <div>
      {/* One calm sentence so the list explains itself. */}
      <p className="mb-4 max-w-prose text-[12.5px] leading-relaxed text-muted">
        Each step in order, and what it needed from the steps before it. After the{" "}
        <span className="font-medium text-pending">point of no return</span>, the run can no longer
        be cleanly undone.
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

      {/* The step sequence — a straight spine (order only), plain-English deps. */}
      <ol className="flex flex-col">
        {nodes.map((n, i) => {
          const last = i === nodes.length - 1;
          const deps = depsByNode.get(n.event_id);
          const isPivot = pivotOrder > 0 && i === pivotOrder;
          return (
            <li key={n.event_id} className="flex flex-col">
              {/* The point of no return — one clear divider, not a floating label. */}
              {isPivot && (
                <div className="-ml-px flex items-center gap-2 py-2 pl-[7px]">
                  <Lock size={12} weight="fill" className="shrink-0 text-pending" />
                  <span className="shrink-0 text-[11px] font-semibold uppercase tracking-wider text-pending">
                    Point of no return
                  </span>
                  <span className="h-px flex-1 bg-pending/30" />
                  <span className="shrink-0 text-[11px] text-muted">
                    steps below can&apos;t be cleanly undone
                  </span>
                </div>
              )}

              <div className="flex gap-3">
                {/* Spine: a dot per step, a thin line joining consecutive steps. */}
                <div className="flex w-3.5 flex-col items-center pt-1.5">
                  <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", CLASS_DOT[n.classification])} />
                  {!last && <span className="w-px flex-1 bg-border" />}
                </div>

                {/* The step, in words. */}
                <div className={cn("min-w-0 flex-1", last ? "pb-1" : "pb-4")}>
                  <div className="flex items-baseline justify-between gap-3">
                    <div className="flex min-w-0 items-baseline gap-2">
                      <span className="shrink-0 text-[11px] tabular-nums text-faint">Step {i + 1}</span>
                      <span className="truncate text-[13px] font-medium text-foreground">
                        {actionLabel(n.action_type)}
                      </span>
                    </div>
                    <DefinedTerm term={n.classification} className="shrink-0 text-[11.5px] text-muted">
                      {CLASS_LABEL[n.classification]}
                    </DefinedTerm>
                  </div>

                  {/* Dependency, stated in plain English by step number. */}
                  <p className="mt-0.5 text-[12px] leading-relaxed text-muted">
                    {deps && deps.steps.length > 0 ? (
                      <>
                        Builds on {fmtSteps(deps.steps)}
                        {deps.entities.length > 0 && (
                          <span className="text-faint">
                            {" "}
                            (same {deps.entities.slice(0, 2).join(", ")})
                          </span>
                        )}
                      </>
                    ) : i === 0 ? (
                      "Starts the run."
                    ) : (
                      "Independent of earlier steps."
                    )}
                  </p>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

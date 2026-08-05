"use client";

/*
 * CAUSAL SHOWCASE - renders the REAL CausalGraphView from
 * app/console/causal-graph.tsx, fed a static graph (no backend). A faint accent
 * highlight steps down the nodes on a loop to give it life without shifting
 * layout. If the console graph renderer changes, this updates with it.
 */

import { CausalGraphView, type Graph } from "@/app/console/causal-graph";
import { cn } from "@/lib/utils";
import { ShowcaseFrame, useInViewOnce, useLoopedPhases, useReduce } from "./primitives";

const ROW_H = 36;

const GRAPH: Graph = {
  nodes: [
    { event_id: "n0", index: 0, action_type: "create_customer", classification: "reversible", status: "ok", is_compensation: false, entities: ["cus_1"] },
    { event_id: "n1", index: 1, action_type: "attach_payment_method", classification: "reversible", status: "ok", is_compensation: false, entities: ["cus_1", "pm_1"] },
    { event_id: "n2", index: 2, action_type: "create_subscription", classification: "compensable", status: "ok", is_compensation: false, entities: ["cus_1", "sub_1"] },
    { event_id: "n3", index: 3, action_type: "charge", classification: "compensable", status: "ok", is_compensation: false, entities: ["cus_1", "ch_1"] },
    { event_id: "n4", index: 4, action_type: "send_receipt", classification: "idempotent", status: "ok", is_compensation: false, entities: ["ch_1"] },
    { event_id: "n5", index: 5, action_type: "provision_access", classification: "compensable", status: "ok", is_compensation: false, entities: ["sub_1"] },
    { event_id: "n6", index: 6, action_type: "place_order", classification: "pivot", status: "ok", is_compensation: false, entities: ["ord_1"] },
  ],
  edges: [
    { from: "n1", to: "n0", via: "cus_1" },
    { from: "n2", to: "n1", via: "cus_1" },
    { from: "n3", to: "n2", via: "cus_1" },
    { from: "n4", to: "n3", via: "ch_1" },
    { from: "n5", to: "n2", via: "sub_1" },
    { from: "n6", to: "n3", via: "cus_1" },
  ],
  pivot_index: 6,
};

export function CausalShowcase({ lift = false, landing = false }: { lift?: boolean; landing?: boolean }) {
  const reduce = useReduce();
  const { ref, inView } = useInViewOnce<HTMLDivElement>();
  const count = GRAPH.nodes.length;
  const phase = useLoopedPhases(inView, Array.from({ length: count }, () => 900), reduce);
  const active = inView && !reduce ? phase : -1;

  return (
    <div ref={ref}>
      <ShowcaseFrame lift={lift} landing={landing}>
        <div className="flex h-11 items-center gap-2 border-b border-border bg-surface px-4">
          <span className="text-[13px] font-medium text-foreground">Causal graph</span>
          {!landing && <span className="ml-auto font-mono text-[11px] text-faint">session · checkout</span>}
        </div>
        <div className="relative overflow-hidden bg-background px-3 py-3 sm:px-4 sm:py-4">
          <div className={cn("relative", landing ? "min-w-0" : "min-w-[420px]")}>
            {active >= 0 && (
              <div
                className={cn(
                  "pointer-events-none absolute inset-x-[-8px] rounded-md transition-transform duration-500 ease-out",
                  landing ? "bg-foreground/[0.04]" : "bg-accent/[0.06]",
                )}
                style={{ height: ROW_H, transform: `translateY(${active * ROW_H}px)` }}
              />
            )}
            <CausalGraphView graph={GRAPH} />
          </div>
        </div>
        <div className="flex h-9 items-center justify-between border-t border-border bg-surface px-3 text-[12px] text-muted">
          <span className="tabular-nums">{count} actions</span>
          {!landing && (
            <span className="text-[11px] text-faint">undo walks the cone in reverse, stops at the pivot</span>
          )}
        </div>
      </ShowcaseFrame>
    </div>
  );
}

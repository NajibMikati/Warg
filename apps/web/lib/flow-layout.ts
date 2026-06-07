/*
 * Auto-layout for the Governance Canvas using dagre (React Flow's recommended
 * tidy-tree layouter for directed graphs). Top-to-bottom layered layout so a
 * guardrail reads like a decision: trigger → conditions → outcomes. We honour
 * each node's MEASURED size (React Flow v12 reports it after render) so cards
 * never overlap, falling back to nominal sizes for freshly-added nodes.
 */

import dagre from "@dagrejs/dagre";
import { Position, type Edge, type Node } from "@xyflow/react";

const NOMINAL_W = 144;
const NOMINAL_H = 48;

export function layoutGraph(
  nodes: Node[],
  edges: Edge[],
  direction: "TB" | "LR" = "TB",
): Node[] {
  if (nodes.length === 0) return nodes;
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  // Spacing on the 16px grid (n8n geometry): tight columns, clear ranks.
  g.setGraph({ rankdir: direction, nodesep: 32, ranksep: 56, marginx: 16, marginy: 16 });

  const horizontal = direction === "LR";
  for (const n of nodes) {
    const w = n.measured?.width ?? (n.width as number | undefined) ?? NOMINAL_W;
    const h = n.measured?.height ?? (n.height as number | undefined) ?? NOMINAL_H;
    g.setNode(n.id, { width: w, height: h });
  }
  for (const e of edges) g.setEdge(e.source, e.target);

  dagre.layout(g);

  return nodes.map((n) => {
    const p = g.node(n.id);
    if (!p) return n;
    return {
      ...n,
      targetPosition: horizontal ? Position.Left : Position.Top,
      sourcePosition: horizontal ? Position.Right : Position.Bottom,
      // dagre anchors at center; React Flow positions at top-left.
      position: { x: p.x - p.width / 2, y: p.y - p.height / 2 },
    };
  });
}

/**
 * GOVERNANCE COMPILER — graph → real policy rules (pure, isomorphic).
 *
 * The Governance Canvas is an AUTHORING surface. It never enforces anything on
 * its own. Instead this module compiles a flow graph into the EXACT `Policy`
 * shape the existing PolicyEngine already evaluates — so the gateway and SDK
 * enforce flows through the one real engine, not a parallel one.
 *
 * Compilation model
 * -----------------
 * Walk every path from a Trigger, down each Condition's match / no-match branch,
 * to a terminal Outcome:
 *   • taking a condition's MATCH edge ANDs the condition as written;
 *   • taking its NO-MATCH edge ANDs the INVERTED condition (operator flipped),
 *     so "false" branches are honest, enforceable predicates too.
 * Each path that reaches a BLOCK or REQUIRE-APPROVAL outcome becomes ONE rule
 * (primary condition + `all[]` for the rest). Multiple paths → multiple rules
 * (logical OR, first match wins). ALLOW is the implicit default (no rule). ALERT
 * and LOG are observational — recorded intent, not enforced by the v0 engine.
 *
 * This file is pure and dependency-free (type-only import from core), so the
 * canvas can validate + preview live in the browser using the same code the
 * server compiles with.
 */

import type { Policy, PolicyCondition, PolicyOperator } from "@accountability/core";

export type { PolicyOperator } from "@accountability/core";

export type Outcome = "allow" | "block" | "require_approval" | "alert" | "log";

export interface XY {
  x: number;
  y: number;
}

export interface TriggerData {
  /** Optional agent scope (undefined = any agent). */
  agentId?: string;
  /** The tool/action name this flow governs (e.g. "issue_refund"). */
  actionType?: string;
}

export interface ConditionData {
  field: string;
  operator: PolicyOperator;
  value: number;
}

export interface OutcomeData {
  outcome: Outcome;
}

export type FlowNodeType = "trigger" | "condition" | "outcome";

export interface FlowNode {
  id: string;
  type: FlowNodeType;
  position: XY;
  data: TriggerData & ConditionData & OutcomeData & Record<string, unknown>;
}

export interface FlowEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
}

export interface FlowGraph {
  nodes: FlowNode[];
  edges: FlowEdge[];
}

/** A rule emitted by the compiler — a real Policy plus flow attribution. */
export interface CompiledRule extends Policy {
  /** block | require_approval (observational outcomes don't compile to rules). */
  outcome: Extract<Outcome, "block" | "require_approval">;
  /** Node ids along the path that produced this rule (trigger → outcome). */
  pathNodeIds: string[];
  flowId?: string;
  flowName?: string;
  source: "flow";
}

export interface Diagnostic {
  level: "error" | "warning" | "info";
  code: string;
  message: string;
  nodeId?: string;
}

export interface CompileResult {
  rules: CompiledRule[];
  diagnostics: Diagnostic[];
}

const EMPTY_GRAPH: FlowGraph = { nodes: [], edges: [] };

export function emptyGraph(): FlowGraph {
  return { nodes: [], edges: [] };
}

/** Coerce arbitrary stored JSON into a FlowGraph (defensive). */
export function asGraph(raw: unknown): FlowGraph {
  const g = raw as Partial<FlowGraph> | null;
  if (!g || !Array.isArray(g.nodes) || !Array.isArray(g.edges)) return EMPTY_GRAPH;
  return { nodes: g.nodes as FlowNode[], edges: g.edges as FlowEdge[] };
}

/** Flip an operator so a "no-match" branch is an enforceable predicate. */
export function invertOperator(op: PolicyOperator): PolicyOperator {
  switch (op) {
    case ">":
      return "<=";
    case ">=":
      return "<";
    case "<":
      return ">=";
    case "<=":
      return ">";
    case "==":
      return "!=";
    case "!=":
      return "==";
    default:
      return op;
  }
}

function isEnforcing(o: Outcome): o is "block" | "require_approval" {
  return o === "block" || o === "require_approval";
}

/** Outgoing edges from a node, optionally restricted to a source handle. */
function outgoing(graph: FlowGraph, nodeId: string, handle?: string): FlowEdge[] {
  return graph.edges.filter(
    (e) => e.source === nodeId && (handle === undefined || (e.sourceHandle ?? "match") === handle),
  );
}

/**
 * Compile a flow graph into enforceable rules + authoring diagnostics.
 */
export function compileFlow(
  graph: FlowGraph,
  meta?: { flowId?: string; flowName?: string },
): CompileResult {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const triggers = graph.nodes.filter((n) => n.type === "trigger");
  const rules: CompiledRule[] = [];
  const diagnostics: Diagnostic[] = [];
  const reachable = new Set<string>();
  let ruleIdx = 0;

  if (triggers.length === 0) {
    diagnostics.push({
      level: "error",
      code: "no_trigger",
      message: "Add a Trigger node — a flow starts from an incoming agent action.",
    });
  }
  if (triggers.length > 1) {
    diagnostics.push({
      level: "warning",
      code: "multiple_triggers",
      message: "Multiple triggers found. Each is compiled independently.",
    });
  }

  const walk = (
    nodeId: string,
    conds: PolicyCondition[],
    path: string[],
    trigger: FlowNode,
  ): void => {
    if (path.includes(nodeId)) {
      diagnostics.push({
        level: "error",
        code: "cycle",
        message: "This flow contains a loop; loops are not allowed.",
        nodeId,
      });
      return;
    }
    const node = byId.get(nodeId);
    if (!node) return;
    reachable.add(nodeId);
    const nextPath = [...path, nodeId];

    if (node.type === "trigger") {
      const outs = outgoing(graph, nodeId);
      if (outs.length === 0) {
        diagnostics.push({
          level: "warning",
          code: "trigger_unconnected",
          message: "Trigger isn’t connected to anything yet.",
          nodeId,
        });
      }
      for (const e of outs) walk(e.target, conds, nextPath, trigger);
      return;
    }

    if (node.type === "condition") {
      const c: PolicyCondition = {
        field: node.data.field,
        operator: node.data.operator,
        threshold: Number(node.data.value),
      };
      const matchEdges = outgoing(graph, nodeId, "match");
      const noMatchEdges = outgoing(graph, nodeId, "nomatch");
      if (matchEdges.length === 0 && noMatchEdges.length === 0) {
        diagnostics.push({
          level: "warning",
          code: "dangling_condition",
          message: `Condition "${c.field} ${c.operator} ${c.threshold}" has no outgoing path.`,
          nodeId,
        });
      }
      for (const e of matchEdges) walk(e.target, [...conds, c], nextPath, trigger);
      for (const e of noMatchEdges)
        walk(
          e.target,
          [...conds, { field: c.field, operator: invertOperator(c.operator), threshold: c.threshold }],
          nextPath,
          trigger,
        );
      return;
    }

    // Outcome (terminal)
    const outcome = (node.data.outcome ?? "allow") as Outcome;
    if (!isEnforcing(outcome)) {
      if (outcome === "alert" || outcome === "log") {
        diagnostics.push({
          level: "info",
          code: "observational_outcome",
          message: `"${outcome}" is observational — it records intent but does not block (not enforced by the engine).`,
          nodeId,
        });
      }
      return; // allow / alert / log → no enforcing rule
    }
    const actionType = (trigger.data.actionType ?? "").trim();
    if (!actionType) {
      diagnostics.push({
        level: "warning",
        code: "no_action_type",
        message: "Trigger has no action type, so this rule can’t match a specific tool.",
        nodeId: trigger.id,
      });
      return;
    }
    if (conds.length === 0) {
      diagnostics.push({
        level: "warning",
        code: "no_condition",
        message: "Outcome has no condition. The v0 engine enforces numeric conditions only.",
        nodeId,
      });
      return;
    }
    const [primary, ...rest] = conds;
    const agentId = (trigger.data.agentId ?? "").trim();
    rules.push({
      id: `flow:${meta?.flowId ?? "draft"}:${ruleIdx++}`,
      account_id: undefined,
      action_type: actionType,
      agent_id: agentId || undefined,
      field: primary!.field,
      operator: primary!.operator,
      threshold: primary!.threshold,
      all: rest.length > 0 ? rest : undefined,
      mode: outcome === "block" ? "block" : "require_approval",
      enabled: true,
      outcome,
      pathNodeIds: nextPath,
      flowId: meta?.flowId,
      flowName: meta?.flowName,
      source: "flow",
    });
  };

  for (const t of triggers) walk(t.id, [], [], t);

  // Unreachable nodes (excluding triggers, which are roots).
  for (const n of graph.nodes) {
    if (n.type !== "trigger" && !reachable.has(n.id)) {
      diagnostics.push({
        level: "warning",
        code: "unreachable",
        message: `${labelOf(n)} is unreachable — connect it to the flow.`,
        nodeId: n.id,
      });
    }
  }

  // Conflicting rules: identical match set, different outcome.
  const seen = new Map<string, CompiledRule>();
  for (const r of rules) {
    const key = conditionKey(r);
    const prior = seen.get(key);
    if (prior && prior.mode !== r.mode) {
      diagnostics.push({
        level: "error",
        code: "conflict",
        message: `Conflicting outcomes for the same condition (${prior.mode} vs ${r.mode}).`,
        nodeId: r.pathNodeIds[r.pathNodeIds.length - 1],
      });
    } else if (!prior) {
      seen.set(key, r);
    }
  }

  // Sort block rules first so a blocking path wins over an approval path when
  // an action would satisfy both (defense-in-depth ordering).
  rules.sort((a, b) => (a.mode === b.mode ? 0 : a.mode === "block" ? -1 : 1));

  return { rules, diagnostics };
}

function conditionKey(r: CompiledRule): string {
  const parts = [
    r.action_type,
    r.agent_id ?? "*",
    `${r.field}${r.operator}${r.threshold}`,
    ...(r.all ?? []).map((c) => `${c.field}${c.operator}${c.threshold}`).sort(),
  ];
  return parts.join("|");
}

function labelOf(n: FlowNode): string {
  if (n.type === "trigger") return "Trigger";
  if (n.type === "condition")
    return `Condition "${n.data.field ?? "?"} ${n.data.operator ?? "?"} ${n.data.value ?? "?"}"`;
  return `Outcome "${n.data.outcome ?? "?"}"`;
}

/* ── Live path evaluation (against REAL events) ──────────────────────────────*/

export interface FlowEventLike {
  id: string;
  action_type: string;
  /** The specific tool/action name; preferred when matching a trigger's scope. */
  tool_name?: string | null;
  agent_id: string;
  inputs?: Record<string, unknown>;
}

/** The action name a flow matches against — the tool name, falling back to action_type. */
function eventActionName(ev: { tool_name?: string | null; action_type: string }): string {
  return (ev.tool_name && ev.tool_name.length > 0 ? ev.tool_name : ev.action_type) ?? "";
}

export interface FlowTraffic {
  /** edge id → count of recent events that traversed it. */
  edgeCounts: Record<string, number>;
  /** edge id → ids of the events that traversed it. */
  edgeEvents: Record<string, string[]>;
  /** node id → count of events that reached it. */
  nodeCounts: Record<string, number>;
}

function condTrue(c: ConditionData, inputs?: Record<string, unknown>): boolean {
  const raw = inputs?.[c.field];
  const v = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(v)) return false;
  switch (c.operator) {
    case ">":
      return v > c.value;
    case ">=":
      return v >= c.value;
    case "<":
      return v < c.value;
    case "<=":
      return v <= c.value;
    case "==":
      return v === c.value;
    case "!=":
      return v !== c.value;
    default:
      return false;
  }
}

/**
 * Replay recent real events through the graph and tally which edges/nodes each
 * one traversed. Powers the canvas's live path badges + per-edge event lists.
 */
export function evaluateTraffic(graph: FlowGraph, events: FlowEventLike[]): FlowTraffic {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const edgeCounts: Record<string, number> = {};
  const edgeEvents: Record<string, string[]> = {};
  const nodeCounts: Record<string, number> = {};
  const triggers = graph.nodes.filter((n) => n.type === "trigger");

  const bump = (edgeId: string, eventId: string) => {
    edgeCounts[edgeId] = (edgeCounts[edgeId] ?? 0) + 1;
    (edgeEvents[edgeId] ??= []).push(eventId);
  };

  for (const ev of events) {
    const evName = eventActionName(ev);
    for (const trig of triggers) {
      const scopeAction = (trig.data.actionType ?? "").trim();
      const scopeAgent = (trig.data.agentId ?? "").trim();
      if (scopeAction && scopeAction !== evName) continue;
      if (scopeAgent && scopeAgent !== ev.agent_id) continue;

      // Walk this event through the graph from the trigger.
      const seen = new Set<string>();
      let frontier: string[] = [trig.id];
      nodeCounts[trig.id] = (nodeCounts[trig.id] ?? 0) + 1;
      while (frontier.length > 0) {
        const next: string[] = [];
        for (const nodeId of frontier) {
          if (seen.has(nodeId)) continue;
          seen.add(nodeId);
          const node = byId.get(nodeId);
          if (!node) continue;
          if (node.type === "outcome") continue;
          if (node.type === "trigger") {
            for (const e of outgoing(graph, nodeId)) {
              bump(e.id, ev.id);
              nodeCounts[e.target] = (nodeCounts[e.target] ?? 0) + 1;
              next.push(e.target);
            }
            continue;
          }
          // condition: pick branch by truth against this event
          const truthy = condTrue(node.data, ev.inputs);
          const handle = truthy ? "match" : "nomatch";
          for (const e of outgoing(graph, nodeId, handle)) {
            bump(e.id, ev.id);
            nodeCounts[e.target] = (nodeCounts[e.target] ?? 0) + 1;
            next.push(e.target);
          }
        }
        frontier = next;
      }
    }
  }

  return { edgeCounts, edgeEvents, nodeCounts };
}

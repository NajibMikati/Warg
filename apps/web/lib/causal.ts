/**
 * ──────────────────────────────────────────────────────────────────────────
 *  CAUSAL DEPENDENCY GRAPH (per run / session)
 * ──────────────────────────────────────────────────────────────────────────
 *
 * Grounded in causal-consistent reversibility (CauDEr-style causal-consistent
 * rollback): undoing an action must reverse "all and only its consequences" —
 * the action plus exactly the downstream actions that causally depend on it,
 * in reverse causal order.
 *
 * warg already records each action's inputs and outcome. We infer a dependency
 * edge A -> B (B depends on A, A earlier) when:
 *   1. B uses an identifier that A PRODUCED (an id in A.outcome appears in B),
 *   2. B touches the SAME record / entity as A (shared identifier), or
 *   3. (implicit) both are in the same session — the causal thread boundary.
 *
 * Actions that share no identifier are independent (commuting): they may be
 * undone in any order. Dependent actions respect causal order.
 */

import { actionKey, classifyEvent, isCompensation, type Classification, type ReversibilityRule } from "./reversibility";
import type { AgentEvent } from "@accountability/core";

export interface CausalNode {
  event_id: string;
  index: number; // position in causal order
  action_type: string; // actionKey (tool_name || action_type)
  classification: Classification;
  status: string;
  is_compensation: boolean;
  /** Entity identifiers this action touched or produced. */
  entities: string[];
}

export interface CausalEdge {
  from: string; // cause (earlier)
  to: string; // effect (later) — depends on `from`
  /** The shared identifier that links them, for the "why" in the UI. */
  via: string;
}

export interface CausalGraph {
  nodes: CausalNode[];
  edges: CausalEdge[];
  /** Index of the first pivot in causal order, or -1 when there is none. */
  pivot_index: number;
}

const ID_KEYS = ["id", "record_id", "recordid", "recordId"];
const CUSTOMER_KEYS = ["customer", "customer_id", "customerId"];
const ORDER_KEYS = ["order", "order_id", "orderId"];
const TXN_KEYS = ["refund_id", "charge_id", "payment_id", "transaction_id"];
const LIST_KEYS = ["list", "list_id", "listId"];
const ITEM_KEYS = ["item", "value", "entry"];

function str(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "string") return v.length ? v : null;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return null;
}

function pick(obj: Record<string, unknown>, keys: string[]): string | null {
  for (const k of keys) {
    const direct = str(obj[k]);
    if (direct) return direct;
  }
  return null;
}

/**
 * Extract the stable entity identifiers an event touched or produced, from both
 * its inputs and its outcome. These are the keys we intersect to find causal
 * dependencies.
 */
export function entitiesOf(ev: AgentEvent): string[] {
  const out = new Set<string>();
  const inputs = (ev.inputs ?? {}) as Record<string, unknown>;
  const outcome = (ev.outcome ?? {}) as Record<string, unknown>;

  for (const bag of [inputs, outcome]) {
    const table = str(bag.table) ?? str(bag.collection) ?? "";
    const recId = pick(bag, ID_KEYS);
    if (recId) out.add(table ? `record:${table}:${recId}` : `record:${recId}`);

    const customer = pick(bag, CUSTOMER_KEYS);
    if (customer) out.add(`customer:${customer}`);

    const order = pick(bag, ORDER_KEYS);
    if (order) out.add(`order:${order}`);

    const txn = pick(bag, TXN_KEYS);
    if (txn) out.add(`txn:${txn}`);

    const list = pick(bag, LIST_KEYS);
    const item = pick(bag, ITEM_KEYS);
    if (list) out.add(`list:${list}`);
    if (list && item) out.add(`item:${list}:${item}`);

    const email = str(bag.email) ?? str(bag.to);
    if (email && /@/.test(email)) out.add(`email:${email}`);
  }
  return [...out];
}

/**
 * Build the causal dependency graph for an ordered list of events (chain order).
 * Edges link earlier causes to later effects that share an identifier. Edges
 * derived from compensations are skipped — the graph models the FORWARD run.
 */
export function buildCausalGraph(
  events: AgentEvent[],
  rules: Map<string, ReversibilityRule>,
): CausalGraph {
  const nodes: CausalNode[] = events.map((e, index) => ({
    event_id: e.id,
    index,
    action_type: actionKey(e),
    classification: classifyEvent(e, rules).classification,
    status: e.status,
    is_compensation: isCompensation(e),
    entities: entitiesOf(e),
  }));

  const edges: CausalEdge[] = [];
  // First time each entity is seen marks its "producer"; later touches depend on
  // every earlier touch of the same entity (transitive reduction happens in the
  // cone walk, so we keep direct shared-entity edges here).
  for (let j = 0; j < nodes.length; j++) {
    const b = nodes[j];
    if (b.is_compensation) continue;
    const seen = new Set<string>();
    for (let i = j - 1; i >= 0; i--) {
      const a = nodes[i];
      if (a.is_compensation) continue;
      const shared = a.entities.find((k) => b.entities.includes(k));
      if (shared && !seen.has(a.event_id)) {
        seen.add(a.event_id);
        edges.push({ from: a.event_id, to: b.event_id, via: shared });
      }
    }
  }

  const pivot_index = nodes.findIndex((n) => !n.is_compensation && n.classification === "pivot");
  return { nodes, edges, pivot_index };
}

/**
 * The causal cone of a root action: the root plus every action that transitively
 * depends on it (its downstream consequences), returned in REVERSE CAUSAL ORDER
 * (deepest dependents first, the root last) — the correct order to undo.
 *
 * Independent actions (no path from the root) are never included. When two nodes
 * are independent of each other they retain their relative chronological order,
 * which is a valid linearization of the partial order.
 */
export function causalCone(graph: CausalGraph, rootEventId: string): CausalNode[] {
  const byId = new Map(graph.nodes.map((n) => [n.event_id, n]));
  if (!byId.has(rootEventId)) return [];

  // Forward adjacency: from -> [to...]
  const adj = new Map<string, string[]>();
  for (const e of graph.edges) {
    const list = adj.get(e.from) ?? [];
    list.push(e.to);
    adj.set(e.from, list);
  }

  // Collect the cone (root + transitive descendants) via BFS.
  const cone = new Set<string>([rootEventId]);
  const queue = [rootEventId];
  while (queue.length) {
    const cur = queue.shift() as string;
    for (const next of adj.get(cur) ?? []) {
      if (!cone.has(next)) {
        cone.add(next);
        queue.push(next);
      }
    }
  }

  // Reverse causal order = reverse chronological among the cone members. Because
  // every edge goes earlier -> later, reverse chronological is a valid reverse
  // topological order (a dependent always sorts before its cause).
  return [...cone]
    .map((id) => byId.get(id) as CausalNode)
    .sort((a, b) => b.index - a.index);
}

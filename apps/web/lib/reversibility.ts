/**
 * ──────────────────────────────────────────────────────────────────────────
 *  WARG REVERSIBILITY ENGINE — "undo for agent actions"
 * ──────────────────────────────────────────────────────────────────────────
 *
 * Grounded in the SAGA / compensating-transaction model from distributed
 * systems. Undo is NOT a database rollback (other state changed meanwhile);
 * it is a COMPENSATING ACTION — the business-specific logical inverse, run as
 * a brand-new, accountable, intercepted, hash-chained event.
 *
 * Taxonomy (per action_type) — the I/R/K/X classes from "Revisable by Design"
 * (Zhai et al., 2026, arXiv:2604.23283), which proves an agent's flexibility is
 * bounded by the reversibility of its action space, plus the saga `pivot`:
 *   • idempotent  (I) — read-only / commutative; undo is a no-op (search, lookup)
 *   • reversible  (R) — exact inverse restores prior state (create↔delete record)
 *   • compensable (K) — externally observable; a forward inverse exists (refund↔charge)
 *   • pivot           — point of no return; committed, undo no longer meaningful
 *   • irreversible(X) — cannot be undone (email delivered, payment settled)
 *
 * Properties we guarantee:
 *   • Compensation runs THROUGH the same policy engine the gateway uses, so a
 *     reversal is itself intercepted and recorded (linked via metadata.reverses).
 *   • IDEMPOTENT + retryable — keyed by `compensate:<originalId>`. A completed or
 *     pending compensation is never duplicated; only failed/blocked attempts retry.
 *   • Run-level undo compensates in REVERSE CAUSAL ORDER, stopping at the pivot
 *     (past the pivot, steps are not undoable).
 */

import {
  PolicyEngine,
  computeHash,
  type AgentEvent,
  type SealedEvent,
} from "@accountability/core";
import { getStore, type ReversibilityClass } from "./store";
import { loadEnforcementRules } from "./governance";

export type Classification = ReversibilityClass;

export interface ReversibilityRule {
  action_type: string;
  classification: Classification;
  inverse_action: string | null;
  note: string | null;
}

/**
 * Sensible defaults for the demo action types. These are the fallback when the
 * reversibility_rules table is empty or unreachable, AND the seed shown in
 * Settings. The table (when present) overrides per action_type.
 */
export const DEFAULT_RULES: ReversibilityRule[] = [
  // Idempotent (I) — reads; nothing to undo.
  { action_type: "search", classification: "idempotent", inverse_action: null, note: "Read-only query — no state changed, nothing to undo." },
  { action_type: "lookup", classification: "idempotent", inverse_action: null, note: "Read-only lookup — no state changed, nothing to undo." },
  { action_type: "get_record", classification: "idempotent", inverse_action: null, note: "Read-only fetch — no state changed, nothing to undo." },
  // Reversible (R) — exact inverse restores internal state.
  { action_type: "create_record", classification: "reversible", inverse_action: "delete_record", note: "Delete the record that was created." },
  { action_type: "delete_record", classification: "reversible", inverse_action: "create_record", note: "Recreate the deleted record from captured fields." },
  { action_type: "update_record", classification: "reversible", inverse_action: "update_record", note: "Restore the previous field values when captured." },
  { action_type: "add_to_list", classification: "reversible", inverse_action: "remove_from_list", note: "Remove the item that was added." },
  { action_type: "remove_from_list", classification: "reversible", inverse_action: "add_to_list", note: "Re-add the item that was removed." },
  // Compensable (K) — externally observable; undo runs a forward inverse.
  { action_type: "issue_refund", classification: "compensable", inverse_action: "charge", note: "Re-charge the customer to reverse the refund." },
  { action_type: "charge", classification: "compensable", inverse_action: "issue_refund", note: "Refund the charge." },
  // Pivot — point of no return.
  { action_type: "place_order", classification: "pivot", inverse_action: null, note: "Order placement is the point of no return." },
  // Irreversible (X) — no compensation possible.
  { action_type: "send_email", classification: "irreversible", inverse_action: null, note: "External email already delivered; cannot be unsent." },
  { action_type: "settle_payment", classification: "irreversible", inverse_action: null, note: "Settled payment cannot be reversed automatically." },
];

/** Classes whose undo we can construct and apply (a forward inverse exists). */
export function isUndoableClass(c: Classification): boolean {
  return c === "compensable" || c === "reversible";
}

/** The action a rule keys on: the specific tool when present, else action_type. */
export function actionKey(ev: { tool_name?: string | null; action_type: string }): string {
  return ev.tool_name && ev.tool_name.length > 0 ? ev.tool_name : ev.action_type;
}

/** Load the merged rule map for an account (defaults ← table overrides). */
export async function loadRules(accountId: string): Promise<Map<string, ReversibilityRule>> {
  const map = new Map<string, ReversibilityRule>();
  for (const r of DEFAULT_RULES) map.set(r.action_type, r);
  try {
    const rows = await getStore().listReversibilityRules(accountId);
    for (const r of rows) {
      map.set(r.action_type, {
        action_type: r.action_type,
        classification: r.classification,
        inverse_action: r.inverse_action,
        note: r.note,
      });
    }
  } catch {
    // Fall open to code defaults if the table is unreachable.
  }
  return map;
}

export async function listRules(accountId: string): Promise<ReversibilityRule[]> {
  const map = await loadRules(accountId);
  return [...map.values()].sort((a, b) => a.action_type.localeCompare(b.action_type));
}

/** Classify a single event. Unknown action types are treated as irreversible. */
export function classifyEvent(
  ev: { tool_name?: string | null; action_type: string },
  rules: Map<string, ReversibilityRule>,
): ReversibilityRule {
  const key = actionKey(ev);
  return (
    rules.get(key) ?? {
      action_type: key,
      classification: "irreversible",
      inverse_action: null,
      note: "No reversibility rule defined — treated as irreversible until classified.",
    }
  );
}

/** True if the event is itself a compensation we recorded (never compensate one). */
export function isCompensation(ev: AgentEvent): boolean {
  const m = ev.metadata as { compensation?: boolean; reverses?: string } | undefined;
  return Boolean(m?.compensation || m?.reverses) || ev.action_type === "compensation";
}

/**
 * Construct the inverse tool call for a compensable action. Returns null when
 * the action is not compensable or no inverse is configured. The input mapping
 * is business-specific per action type (this is the heart of saga compensation).
 */
export function buildInverse(
  key: string,
  inputs: Record<string, unknown> | undefined,
  rule: ReversibilityRule,
): { name: string; inputs: Record<string, unknown> } | null {
  if (!isUndoableClass(rule.classification) || !rule.inverse_action) return null;
  const name = rule.inverse_action;
  const i = inputs ?? {};
  const id = (i.id ?? i.record_id ?? i.recordId) as unknown;

  switch (key) {
    case "create_record":
      // Reverse a creation by deleting the same record.
      return { name, inputs: prune({ id, table: i.table, record_id: i.record_id }) };
    case "delete_record":
      // Reverse a deletion by recreating from captured fields.
      return { name, inputs: prune({ id, table: i.table, ...asRecord(i.record ?? i.fields ?? i.data) }) };
    case "update_record": {
      // Restore previous field values if captured; otherwise flag a partial restore.
      const prev = asRecord(i._previous ?? i.previous ?? i.before);
      return prev
        ? { name, inputs: prune({ id, table: i.table, ...prev }) }
        : { name, inputs: prune({ id, table: i.table, _restore: true }) };
    }
    case "issue_refund":
      // Reverse a refund by re-charging the same amount/customer.
      return { name, inputs: prune({ amount_usd: i.amount_usd, amount: i.amount, currency: i.currency, customer: i.customer ?? i.customer_id }) };
    case "charge":
      // Reverse a charge by refunding it.
      return { name, inputs: prune({ amount_usd: i.amount_usd, amount: i.amount, currency: i.currency, customer: i.customer ?? i.customer_id }) };
    case "add_to_list":
      return { name, inputs: prune({ item: i.item ?? i.value, list: i.list ?? i.list_id }) };
    case "remove_from_list":
      return { name, inputs: prune({ item: i.item ?? i.value, list: i.list ?? i.list_id }) };
    default:
      // Generic inverse: carry the original inputs under the inverse name.
      return { name, inputs: { ...i } };
  }
}

/** Human-readable one-line preview of a call, used in the confirmation diff. */
export function previewCall(name: string, inputs: Record<string, unknown>): string {
  const args = Object.entries(inputs)
    .filter(([, v]) => v !== undefined && v !== null)
    .slice(0, 4)
    .map(([k, v]) => `${k}=${fmtVal(v)}`)
    .join(", ");
  return `${name}(${args})`;
}

/* ── Compensation execution ──────────────────────────────────────────────── */

export type CompensateStatus =
  | "completed"
  | "blocked"
  | "pending"
  | "already_compensated"
  | "not_compensable"
  | "not_found";

export interface CompensateResult {
  ok: boolean;
  status: CompensateStatus;
  reason?: string;
  /** The recorded compensation event (when one was created or already existed). */
  compensation?: AgentEvent;
  /** The inverse call we constructed (for diffs / diagnostics). */
  inverse?: { name: string; inputs: Record<string, unknown> };
}

const eventAccount = (e: AgentEvent): string =>
  String((e.metadata as { account_id?: string })?.account_id ?? "default");

/**
 * Compensate a single event end-to-end:
 *   1. Resolve the original + its rule. Reject non-compensable.
 *   2. Idempotency: a completed/pending compensation short-circuits (no double-apply).
 *   3. Build the inverse call and run it THROUGH the policy engine (same as gateway).
 *   4. Record the compensation as a hash-chained event in the original's session,
 *      linked via metadata.reverses + idempotency_key.
 */
export async function compensateEvent(
  accountId: string,
  originalId: string,
  opts: { manualNote?: string } = {},
): Promise<CompensateResult> {
  const store = getStore();
  const original = await store.getById(originalId);
  if (!original || eventAccount(original) !== accountId) {
    return { ok: false, status: "not_found", reason: "Original event not found." };
  }

  const rules = await loadRules(accountId);
  const rule = classifyEvent(original, rules);
  const key = actionKey(original);
  const idemKey = `compensate:${originalId}`;

  // ── Idempotency: never double-apply. A completed/pending compensation wins. ──
  const existing = await store.eventsReversing(accountId, originalId);
  const settled = existing.find((e) => e.status === "completed" || e.status === "pending");
  if (settled) {
    return { ok: true, status: "already_compensated", compensation: settled };
  }

  // Not undoable (idempotent / pivot / irreversible): a manual note records an
  // honest, non-applying log entry (idempotent needs no undo at all).
  if (!isUndoableClass(rule.classification)) {
    if (opts.manualNote && opts.manualNote.trim()) {
      const note = await recordCompensation({
        accountId,
        original,
        toolName: "manual_compensation_note",
        inputs: { note: opts.manualNote.trim() },
        reasoning: `Manual compensation note for ${rule.classification} action ${key}.`,
        status: "completed",
        idemKey: `note:${originalId}:${Date.now()}`,
        extraOutcome: { applied: false, manual: true, classification: rule.classification },
        extraMeta: { compensation: false, manual_note: true, classification: rule.classification },
      });
      return { ok: true, status: "completed", compensation: note };
    }
    return {
      ok: false,
      status: "not_compensable",
      reason: `Action is ${rule.classification}; no automatic inverse.`,
    };
  }

  const inverse = buildInverse(key, original.inputs, rule);
  if (!inverse) {
    return { ok: false, status: "not_compensable", reason: "No inverse action configured." };
  }

  // ── Interception: run the inverse through the SAME engine the gateway uses. ──
  const enforce = await loadEnforcementRules(accountId);
  const engine = new PolicyEngine({ rules: enforce });
  const decision = engine.evaluate(inverse.name, inverse.inputs, { agentId: original.agent_id });

  const status: AgentEvent["status"] =
    decision.decision === "block"
      ? "blocked"
      : decision.decision === "require_approval"
        ? "pending"
        : "completed";

  const policySummary = decision.rule
    ? {
        field: decision.rule.field,
        operator: decision.rule.operator,
        threshold: decision.rule.threshold,
        decision: decision.decision,
        observed: decision.observed,
      }
    : undefined;

  const compensation = await recordCompensation({
    accountId,
    original,
    toolName: inverse.name,
    inputs: inverse.inputs,
    reasoning: `Compensating action: reverse ${key} (${originalId}) via ${inverse.name}.`,
    status,
    idemKey,
    extraOutcome: {
      reverses_action: key,
      inverse_action: inverse.name,
      decision: decision.decision,
      applied: status === "completed",
      ...(policySummary ? { policy: policySummary } : {}),
    },
    extraMeta: { compensation: true, classification: rule.classification },
  });

  return {
    ok: status === "completed",
    status:
      status === "completed" ? "completed" : status === "blocked" ? "blocked" : "pending",
    compensation,
    inverse,
    reason:
      status === "blocked"
        ? "Compensation was blocked by a policy."
        : status === "pending"
          ? "Compensation requires approval."
          : undefined,
  };
}

/**
 * Append a compensation event to the original's session chain. Append-only:
 * we never mutate the original (the link is derived from metadata.reverses).
 */
async function recordCompensation(args: {
  accountId: string;
  original: AgentEvent;
  toolName: string;
  inputs: Record<string, unknown>;
  reasoning: string;
  status: AgentEvent["status"];
  idemKey: string;
  extraOutcome?: Record<string, unknown>;
  extraMeta?: Record<string, unknown>;
}): Promise<AgentEvent> {
  const store = getStore();
  const { original } = args;
  const prevHash = await store.sessionHead(original.session_id);
  const draft: AgentEvent = {
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    agent_id: original.agent_id,
    session_id: original.session_id,
    action_type: "compensation",
    tool_name: args.toolName,
    inputs: args.inputs,
    reasoning: args.reasoning,
    authority: original.authority,
    outcome: {
      reverses: original.id,
      idempotency_key: args.idemKey,
      ...(args.extraOutcome ?? {}),
    },
    status: args.status,
    metadata: {
      account_id: args.accountId,
      reverses: original.id,
      idempotency_key: args.idemKey,
      saga: "compensation",
      ...(args.extraMeta ?? {}),
    },
    prev_hash: prevHash,
    hash: null,
  };
  const hash = await computeHash(draft, prevHash);
  const sealed: SealedEvent = { ...draft, hash };
  await store.insert([sealed], args.accountId);
  return sealed;
}

/* ── Run-level reversal (reverse causal order, stop at pivot) ─────────────── */

export interface RunPlanStep {
  event_id: string;
  action_type: string;
  classification: Classification;
  status: string;
  /** Will this step be compensated by a "Reverse run"? */
  undoable: boolean;
  /** Why a step is not undoable (pivot / past-pivot / irreversible / already / self). */
  skip_reason?: string;
  inverse_action: string | null;
  inverse_preview?: string;
  already_reversed: boolean;
}

export interface RunPlan {
  session_id: string;
  /** Index (in causal order) of the pivot, or -1 when there is no pivot. */
  pivot_index: number;
  steps: RunPlanStep[];
}

/**
 * Build the ordered reversal plan for a session. Steps are returned in CAUSAL
 * (chronological) order so the UI can render the pivot divider; the executor
 * compensates the undoable ones in REVERSE order.
 */
export async function buildRunPlan(accountId: string, sessionId: string): Promise<RunPlan> {
  const store = getStore();
  const events = (await store.bySession(sessionId)).filter(
    (e) => eventAccount(e) === accountId,
  );
  const rules = await loadRules(accountId);

  const pivotIndex = events.findIndex(
    (e) => !isCompensation(e) && classifyEvent(e, rules).classification === "pivot",
  );
  const boundary = pivotIndex === -1 ? events.length : pivotIndex;

  const reversedIds = new Set<string>();
  for (const e of events) {
    const m = e.metadata as { reverses?: string } | undefined;
    if (m?.reverses && (e.status === "completed" || e.status === "pending")) {
      reversedIds.add(m.reverses);
    }
  }

  const steps: RunPlanStep[] = events.map((e, idx) => {
    const rule = classifyEvent(e, rules);
    const key = actionKey(e);
    const already = reversedIds.has(e.id);
    const inverse = buildInverse(key, e.inputs, rule);
    let undoable = true;
    let skip: string | undefined;
    if (isCompensation(e)) {
      undoable = false;
      skip = "compensation";
    } else if (rule.classification === "idempotent") {
      undoable = false;
      skip = "idempotent — nothing to undo";
    } else if (rule.classification === "pivot") {
      undoable = false;
      skip = "pivot — point of no return";
    } else if (rule.classification === "irreversible") {
      undoable = false;
      skip = "irreversible";
    } else if (idx >= boundary) {
      undoable = false;
      skip = "past the pivot";
    } else if (already) {
      undoable = false;
      skip = "already reversed";
    } else if (!inverse) {
      undoable = false;
      skip = "no inverse configured";
    }
    return {
      event_id: e.id,
      action_type: key,
      classification: rule.classification,
      status: e.status,
      undoable,
      skip_reason: skip,
      inverse_action: rule.inverse_action,
      inverse_preview: inverse ? previewCall(inverse.name, inverse.inputs) : undefined,
      already_reversed: already,
    };
  });

  return { session_id: sessionId, pivot_index: pivotIndex, steps };
}

export interface ReverseRunResult {
  session_id: string;
  pivot_index: number;
  compensated: { event_id: string; status: CompensateStatus; reason?: string }[];
}

/** Execute a run reversal: compensate undoable steps in reverse causal order. */
export async function reverseRun(accountId: string, sessionId: string): Promise<ReverseRunResult> {
  const plan = await buildRunPlan(accountId, sessionId);
  const targets = plan.steps.filter((s) => s.undoable).reverse();
  const compensated: ReverseRunResult["compensated"] = [];
  for (const step of targets) {
    const res = await compensateEvent(accountId, step.event_id);
    compensated.push({ event_id: step.event_id, status: res.status, reason: res.reason });
  }
  return { session_id: sessionId, pivot_index: plan.pivot_index, compensated };
}

/* ── Per-event status for the evidence panel ─────────────────────────────── */

export interface EventReversibility {
  classification: Classification;
  inverse_action: string | null;
  note: string | null;
  /** Can the UI offer an Undo button right now? */
  can_undo: boolean;
  /** This event is itself a compensation reversing another event. */
  reverses: string | null;
  /** A completed/pending compensation that reverses THIS event. */
  reversed_by: string | null;
  /** Preview of the inverse call we would run. */
  inverse_preview?: string;
}

export async function eventReversibility(
  accountId: string,
  eventId: string,
): Promise<EventReversibility | null> {
  const store = getStore();
  const ev = await store.getById(eventId);
  if (!ev || eventAccount(ev) !== accountId) return null;
  const rules = await loadRules(accountId);
  const rule = classifyEvent(ev, rules);
  const key = actionKey(ev);

  const comps = await store.eventsReversing(accountId, eventId);
  const settled = comps.find((c) => c.status === "completed" || c.status === "pending");

  const reverses = (ev.metadata as { reverses?: string })?.reverses ?? null;
  const inverse = isUndoableClass(rule.classification) ? buildInverse(key, ev.inputs, rule) : null;

  return {
    classification: rule.classification,
    inverse_action: rule.inverse_action,
    note: rule.note,
    can_undo:
      isUndoableClass(rule.classification) &&
      !isCompensation(ev) &&
      !settled &&
      Boolean(inverse),
    reverses,
    reversed_by: settled?.id ?? null,
    inverse_preview: inverse ? previewCall(inverse.name, inverse.inputs) : undefined,
  };
}

/* ── helpers ─────────────────────────────────────────────────────────────── */

function prune(o: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null) out[k] = v;
  return out;
}

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

function fmtVal(v: unknown): string {
  if (typeof v === "string") return v.length > 24 ? `"${v.slice(0, 23)}…"` : `"${v}"`;
  if (typeof v === "object") return Array.isArray(v) ? "[…]" : "{…}";
  return String(v);
}

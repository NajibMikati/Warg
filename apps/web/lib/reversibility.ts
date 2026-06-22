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
import {
  getStore,
  appendToSession,
  type ReversibilityClass,
  type StoredCompensationJob,
  type InverseTool,
} from "./store";
import { loadEnforcementRules } from "./governance";
import { deriveWorld, executeInverse } from "./world-state";
import { buildCausalGraph, causalCone, type CausalGraph } from "./causal";
import { dispatchCompensation, SDK_JOB_TTL_MS } from "./compensation-dispatch";
import { executionModeFor, type ExecutorKind } from "./executors/registry";
import { signEventReceipt } from "./signing";

export type Classification = ReversibilityClass;

export interface ReversibilityRule {
  action_type: string;
  classification: Classification;
  inverse_action: string | null;
  note: string | null;
  /** Optional MCP inverse: run the inverse as a tool call on a registered server. */
  inverse_tool?: InverseTool | null;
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
  // Google Sheets (executed through the connected account via Composio).
  { action_type: "append_sheet_row", classification: "reversible", inverse_action: "clear_sheet_values", note: "Clear the range that was appended to the sheet." },
  { action_type: "update_sheet_values", classification: "reversible", inverse_action: "restore_sheet_values", note: "Restore the captured prior cell values. Refuses without them." },
  // Slack (executed through the connected workspace via Composio).
  { action_type: "post_slack_message", classification: "reversible", inverse_action: "delete_slack_message", note: "Delete the message that was posted. Refuses without the channel and ts." },
  { action_type: "send_slack_message", classification: "reversible", inverse_action: "delete_slack_message", note: "Delete the message that was posted. Refuses without the channel and ts." },
  // Compensable (K) — externally observable; undo runs a forward inverse.
  { action_type: "issue_refund", classification: "compensable", inverse_action: "charge", note: "Re-charge the customer to reverse the refund." },
  { action_type: "charge", classification: "compensable", inverse_action: "issue_refund", note: "Refund the charge." },
  // Pivot — point of no return.
  { action_type: "place_order", classification: "pivot", inverse_action: null, note: "Order placement is the point of no return." },
  // Irreversible (X) — no compensation possible.
  { action_type: "send_email", classification: "irreversible", inverse_action: null, note: "External email already delivered; cannot be unsent. Connect Gmail and set this compensable with inverse send_correction_email to send a follow-up correction." },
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
        inverse_tool: r.inverse_tool ?? null,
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

/**
 * Pure classifier returning just the class. The authoritative server-side
 * function for the doors and compute-on-read: it reuses classifyEvent so the
 * DB rule overrides apply (unlike the SDK's default-only classifyAction in
 * core). Given the same `rules` map it is referentially transparent.
 */
export function classifyAction(
  actionType: string,
  toolName: string | null | undefined,
  _inputs: Record<string, unknown> | undefined,
  rules: Map<string, ReversibilityRule>,
): Classification {
  return classifyEvent({ action_type: actionType, tool_name: toolName ?? null }, rules).classification;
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
  | "failed"
  | "blocked"
  | "pending"
  | "waiting"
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
  /** SDK path: the queued job the cone is waiting on (status "waiting"). */
  job_id?: string;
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
  opts: { manualNote?: string; coneRoot?: string } = {},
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
  // A compensation is itself a governed action — it can be blocked or held.
  const enforce = await loadEnforcementRules(accountId);
  const engine = new PolicyEngine({ rules: enforce });
  const decision = engine.evaluate(inverse.name, inverse.inputs, {
    agentId: original.agent_id,
    // Expose the inverse action's class so a class-based rule can govern the
    // compensation too (the inverse is itself an intercepted, governed action).
    reversibilityClass: classifyAction(inverse.name, inverse.name, inverse.inputs, rules),
  });

  const policySummary = decision.rule
    ? {
        field: decision.rule.field,
        operator: decision.rule.operator,
        threshold: decision.rule.threshold,
        decision: decision.decision,
        observed: decision.observed,
      }
    : undefined;

  // Blocked / held: do NOT execute. Record the attempt honestly (applied:false).
  if (decision.decision !== "allow") {
    const status: AgentEvent["status"] =
      decision.decision === "block" ? "blocked" : "pending";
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
        applied: false,
        executed: false,
        ...(policySummary ? { policy: policySummary } : {}),
      },
      extraMeta: { compensation: true, classification: rule.classification },
    });
    return {
      ok: false,
      status: status === "blocked" ? "blocked" : "pending",
      compensation,
      inverse,
      reason:
        status === "blocked"
          ? "Compensation was blocked by a policy."
          : "Compensation requires approval.",
    };
  }

  // ── Execution (Phase 1): once policy allows, a registered executor can run
  // the inverse against the REAL external system (SDK runtime via job queue,
  // webhook, or a built-in connector). The projection below remains the
  // precondition check and the evidence model; the executor is the arm.
  const dispatch = await dispatchCompensation({
    accountId,
    original,
    inverse,
    idemKey,
    coneRoot: opts.coneRoot ?? originalId,
    inverseTool: rule.inverse_tool ?? null,
  });

  // SDK path is asynchronous: the cone waits for the runtime to report back.
  if (dispatch.kind === "waiting") {
    return {
      ok: true,
      status: "waiting",
      inverse,
      reason: "Waiting for your runtime to execute the compensation.",
      job_id: dispatch.jobId,
    };
  }

  // Executor matched but could not act: record a hash-chained
  // compensation_failed event, do NOT touch the projection, stop the cone.
  if (dispatch.kind === "failed") {
    const compensation = await recordCompensation({
      accountId,
      original,
      toolName: inverse.name,
      inputs: inverse.inputs,
      reasoning: `Compensating action could not execute: reverse ${key} (${originalId}) via ${inverse.name} through ${dispatch.executor}.`,
      status: "failed",
      idemKey,
      actionType: "compensation_failed",
      extraOutcome: {
        reverses_action: key,
        inverse_action: inverse.name,
        decision: "allow",
        applied: false,
        executed: false,
        error: dispatch.error,
        ...(dispatch.outcome ? { executor_outcome: dispatch.outcome } : {}),
        ...(policySummary ? { policy: policySummary } : {}),
      },
      extraMeta: {
        compensation: true,
        classification: rule.classification,
        execution: {
          mode: "executed",
          executor: dispatch.executor,
          error: dispatch.error,
          at: new Date().toISOString(),
        },
      },
    });
    return { ok: false, status: "failed", compensation, inverse, reason: dispatch.error };
  }

  // metadata.execution is the ONLY source of truth for executed/recorded UI
  // labels. outcome.applied / outcome.executed keep their projection meaning.
  const execution: Record<string, unknown> =
    dispatch.kind === "executed"
      ? { mode: "executed", executor: dispatch.executor, at: new Date().toISOString() }
      : { mode: "recorded", ...(dispatch.note ? { note: dispatch.note } : {}) };
  const executorOutcome = dispatch.kind === "executed" ? dispatch.outcome : undefined;

  // ── Execution: actually apply the inverse against the world state derived
  // from this session's effective events. Real preconditions can fail (you
  // cannot delete a record that no longer exists) — a failure is recorded and
  // surfaced, and the caller stops the rollback rather than leave it half-undone.
  const sessionEvents = (await store.bySession(original.session_id)).filter(
    (e) => eventAccount(e) === accountId,
  );
  const world = deriveWorld(sessionEvents);
  const exec = executeInverse(world, inverse.name, inverse.inputs);
  const status: AgentEvent["status"] = exec.ok ? "completed" : "failed";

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
      decision: "allow",
      applied: exec.ok,
      executed: exec.ok,
      effect: exec.effect,
      ...(exec.error ? { error: exec.error } : {}),
      ...(executorOutcome ? { executor_outcome: executorOutcome } : {}),
      ...(policySummary ? { policy: policySummary } : {}),
    },
    extraMeta: { compensation: true, classification: rule.classification, execution },
  });

  return {
    ok: exec.ok,
    status: exec.ok ? "completed" : "failed",
    compensation,
    inverse,
    reason: exec.error,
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
  /** "compensation" (default) or "compensation_failed" for execution failures. */
  actionType?: "compensation" | "compensation_failed";
  extraOutcome?: Record<string, unknown>;
  extraMeta?: Record<string, unknown>;
}): Promise<AgentEvent> {
  const store = getStore();
  const { original } = args;
  // Atomic append so a compensation cannot fork the session chain when other
  // writes land concurrently (e.g. a run reversal touching the same session).
  const sealed = await appendToSession(
    store,
    original.session_id,
    async (prevHash) => {
      const draft: AgentEvent = {
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        agent_id: original.agent_id,
        session_id: original.session_id,
        action_type: args.actionType ?? "compensation",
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
      // Ed25519 receipt over the canonical (pre-receipt) payload, inside
      // metadata so the hash covers it. Best-effort: signing never blocks
      // the compensation record.
      try {
        const receipt = await signEventReceipt(draft, prevHash);
        draft.metadata = { ...draft.metadata, receipt };
      } catch (err) {
        console.error("[warg:signing] compensation receipt failed (still recorded)", err);
      }
      const hash = await computeHash(draft, prevHash);
      return { ...draft, hash } satisfies SealedEvent;
    },
    args.accountId,
  );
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
  stopped: boolean;
}

/**
 * Execute a run reversal: compensate undoable steps in reverse causal order.
 * Stops at the first compensation that does not complete (failed/blocked/held),
 * so a run is never left half-undone silently.
 */
export async function reverseRun(accountId: string, sessionId: string): Promise<ReverseRunResult> {
  const plan = await buildRunPlan(accountId, sessionId);
  const targets = plan.steps.filter((s) => s.undoable).reverse();
  const compensated: ReverseRunResult["compensated"] = [];
  let stopped = false;
  for (const step of targets) {
    const res = await compensateEvent(accountId, step.event_id);
    compensated.push({ event_id: step.event_id, status: res.status, reason: res.reason });
    if (res.status !== "completed" && res.status !== "already_compensated") {
      // "waiting" (SDK job in flight) also pauses here; the result callback
      // resumes the reversal once the runtime reports back.
      stopped = true;
      break;
    }
  }
  return { session_id: sessionId, pivot_index: plan.pivot_index, compensated, stopped };
}

/* ── Causal cone: reverse exactly the consequences of one action ──────────── */

export interface ConeStep {
  event_id: string;
  action_type: string;
  classification: Classification;
  status: string;
  undoable: boolean;
  skip_reason?: string;
  inverse_action: string | null;
  inverse_preview?: string;
  /** Causes this step depends on, within the cone (drives the cone's edges). */
  depends_on: string[];
  is_root: boolean;
  /** Which executor would act ("sdk" | "webhook" | "stripe"), or "recorded". */
  execution_mode?: ExecutorKind | "recorded";
}

export interface UndoCone {
  root_event_id: string;
  session_id: string;
  /** Steps in REVERSE CAUSAL ORDER — the exact order they will be undone. */
  steps: ConeStep[];
  /** True when every step in the cone can be undone. */
  fully_reversible: boolean;
  /** Why the cone cannot be fully reversed, when applicable. */
  blocker?: string;
  pivot_index: number;
}

/** Reasons that let a cone rollback continue past a step rather than stop. */
const SKIPPABLE = new Set(["already reversed", "idempotent — nothing to undo", "compensation"]);

/**
 * Build the causal cone for one event: the action plus exactly the downstream
 * actions that depend on it, in the order they would be undone (reverse causal).
 * This is what we show the user BEFORE executing an undo.
 */
export async function buildUndoCone(accountId: string, eventId: string): Promise<UndoCone | null> {
  const store = getStore();
  const root = await store.getById(eventId);
  if (!root || eventAccount(root) !== accountId) return null;

  const events = (await store.bySession(root.session_id)).filter(
    (e) => eventAccount(e) === accountId,
  );
  const rules = await loadRules(accountId);
  const graph = buildCausalGraph(events, rules);
  const coneNodes = causalCone(graph, eventId);

  const boundary = graph.pivot_index === -1 ? events.length : graph.pivot_index;
  const reversedIds = collectReversed(events);
  const byId = new Map(events.map((e) => [e.id, e]));

  // Resolve the executor that would act per inverse action, for honest
  // per-step mode labels in the cone preview (one lookup per distinct action).
  const modeCache = new Map<string, ExecutorKind | "recorded">();
  const modeFor = async (
    inverseAction: string,
    inverseTool?: InverseTool | null,
  ): Promise<ExecutorKind | "recorded"> => {
    const cacheKey = inverseTool
      ? `${inverseAction}@${inverseTool.server}/${inverseTool.tool}`
      : inverseAction;
    const cached = modeCache.get(cacheKey);
    if (cached) return cached;
    const mode = (await executionModeFor(accountId, inverseAction, { inverseTool })) ?? "recorded";
    modeCache.set(cacheKey, mode);
    return mode;
  };

  const steps: ConeStep[] = [];
  for (const n of coneNodes) {
    const ev = byId.get(n.event_id) as AgentEvent;
    const rule = classifyEvent(ev, rules);
    const key = actionKey(ev);
    const inverse = buildInverse(key, ev.inputs, rule);
    const already = reversedIds.has(ev.id);
    let undoable = true;
    let skip: string | undefined;
    if (isCompensation(ev)) (undoable = false), (skip = "compensation");
    else if (rule.classification === "idempotent") (undoable = false), (skip = "idempotent — nothing to undo");
    else if (rule.classification === "pivot") (undoable = false), (skip = "pivot — point of no return");
    else if (rule.classification === "irreversible") (undoable = false), (skip = "irreversible");
    else if (n.index >= boundary) (undoable = false), (skip = "past the pivot");
    else if (already) (undoable = false), (skip = "already reversed");
    else if (!inverse) (undoable = false), (skip = "no inverse configured");

    const depends_on = graph.edges
      .filter((e) => e.to === n.event_id && coneNodes.some((c) => c.event_id === e.from))
      .map((e) => e.from);

    steps.push({
      event_id: n.event_id,
      action_type: key,
      classification: rule.classification,
      status: ev.status,
      undoable,
      skip_reason: skip,
      inverse_action: rule.inverse_action,
      inverse_preview: inverse ? previewCall(inverse.name, inverse.inputs) : undefined,
      depends_on,
      is_root: n.event_id === eventId,
      execution_mode:
        undoable && inverse ? await modeFor(inverse.name, rule.inverse_tool) : undefined,
    });
  }

  // The cone is fully reversible only if no step is blocked by a hard reason.
  const blockingStep = steps.find((s) => !s.undoable && !SKIPPABLE.has(s.skip_reason ?? ""));
  return {
    root_event_id: eventId,
    session_id: root.session_id,
    steps,
    fully_reversible: !blockingStep,
    blocker: blockingStep
      ? `${blockingStep.action_type} is ${blockingStep.skip_reason}`
      : undefined,
    pivot_index: graph.pivot_index,
  };
}

export interface ReverseConeResult {
  root_event_id: string;
  session_id: string;
  compensated: { event_id: string; action_type: string; status: CompensateStatus; reason?: string }[];
  stopped: boolean;
  stop_reason?: string;
  /** SDK path: the cone paused while a runtime job is in flight. */
  waiting?: boolean;
  waiting_job_id?: string;
}

/**
 * Execute a causal-consistent rollback of one action's cone: undo each dependent
 * in reverse causal order, then the action itself. Stops safely at the first
 * hard-blocked or failed step (never a half-undone cone).
 */
export async function reverseCone(accountId: string, eventId: string): Promise<ReverseConeResult | null> {
  const cone = await buildUndoCone(accountId, eventId);
  if (!cone) return null;
  const compensated: ReverseConeResult["compensated"] = [];
  let stopped = false;
  let stop_reason: string | undefined;
  let waiting = false;
  let waiting_job_id: string | undefined;

  for (const step of cone.steps) {
    if (!step.undoable) {
      if (SKIPPABLE.has(step.skip_reason ?? "")) continue;
      stopped = true;
      stop_reason = `${step.action_type} is ${step.skip_reason}; stopping before its causes.`;
      break;
    }
    const res = await compensateEvent(accountId, step.event_id, { coneRoot: eventId });
    compensated.push({
      event_id: step.event_id,
      action_type: step.action_type,
      status: res.status,
      reason: res.reason,
    });
    if (res.status === "waiting") {
      // SDK job in flight: pause here. The result callback resumes this cone
      // (re-running it skips already-reversed steps), or expiry stops it.
      stopped = true;
      waiting = true;
      waiting_job_id = res.job_id;
      stop_reason = "Waiting for your runtime to execute the compensation.";
      break;
    }
    if (res.status !== "completed" && res.status !== "already_compensated") {
      stopped = true;
      stop_reason = res.reason ?? `${step.action_type} could not be reversed (${res.status}).`;
      break;
    }
  }
  return {
    root_event_id: eventId,
    session_id: cone.session_id,
    compensated,
    stopped,
    stop_reason,
    ...(waiting ? { waiting, waiting_job_id } : {}),
  };
}

/* ── SDK executor jobs: completion + expiry ──────────────────────────────── */

export interface SdkJobReport {
  executed: boolean;
  outcome?: Record<string, unknown>;
  error?: string;
}

/**
 * Settle one SDK compensation job from the runtime's report:
 *   • executed → record the compensation (projection applied as usual, with
 *     metadata.execution = { mode: "executed", executor: "sdk" }) and RESUME
 *     the paused cone (re-running it skips already-reversed steps).
 *   • failed   → record a hash-chained compensation_failed event and stop.
 * Settling is idempotent: a second report on the same job is a no-op.
 */
export async function completeSdkJob(
  accountId: string,
  jobId: string,
  report: SdkJobReport,
): Promise<{
  ok: boolean;
  status: "executed" | "failed" | "already_settled" | "not_found";
  resumed?: ReverseConeResult | null;
}> {
  const store = getStore();
  const job = await store.getCompensationJob(jobId);
  if (!job || job.account_id !== accountId) return { ok: false, status: "not_found" };

  // Atomic settle: only one report wins (pending/claimed -> executed/failed).
  const settled = await store.completeCompensationJob(
    jobId,
    report.executed ? "executed" : "failed",
    {
      executed: report.executed,
      ...(report.outcome ? { outcome: report.outcome } : {}),
      ...(report.error ? { error: report.error } : {}),
    },
  );
  if (!settled) return { ok: true, status: "already_settled" };

  const original = await store.getById(job.original_event_id);
  if (!original || eventAccount(original) !== accountId) {
    return { ok: false, status: "not_found" };
  }
  const rules = await loadRules(accountId);
  const rule = classifyEvent(original, rules);
  const key = actionKey(original);
  const desc = job.descriptor as {
    action_type?: string;
    inputs?: Record<string, unknown>;
    cone_root?: string;
  };
  const inverseName = desc.action_type ?? "compensation";
  const inverseInputs = desc.inputs ?? {};

  if (!report.executed) {
    const error = report.error ?? "Runtime handler reported a failure.";
    await recordCompensation({
      accountId,
      original,
      toolName: inverseName,
      inputs: inverseInputs,
      reasoning: `Compensating action could not execute: reverse ${key} (${original.id}) via ${inverseName} through your runtime.`,
      status: "failed",
      idemKey: job.idempotency_key,
      actionType: "compensation_failed",
      extraOutcome: {
        reverses_action: key,
        inverse_action: inverseName,
        decision: "allow",
        applied: false,
        executed: false,
        error,
        ...(report.outcome ? { executor_outcome: report.outcome } : {}),
      },
      extraMeta: {
        compensation: true,
        classification: rule.classification,
        execution: { mode: "executed", executor: "sdk", error, at: new Date().toISOString() },
      },
    });
    return { ok: true, status: "failed" };
  }

  // Executed by the runtime: apply the projection update as usual. The real
  // system already changed, so the compensation settles either way; applied /
  // executed keep reporting the projection result honestly.
  const sessionEvents = (await store.bySession(original.session_id)).filter(
    (e) => eventAccount(e) === accountId,
  );
  const world = deriveWorld(sessionEvents);
  const exec = executeInverse(world, inverseName, inverseInputs);
  await recordCompensation({
    accountId,
    original,
    toolName: inverseName,
    inputs: inverseInputs,
    reasoning: `Compensating action: reverse ${key} (${original.id}) via ${inverseName}, executed by your runtime.`,
    status: "completed",
    idemKey: job.idempotency_key,
    extraOutcome: {
      reverses_action: key,
      inverse_action: inverseName,
      decision: "allow",
      applied: exec.ok,
      executed: exec.ok,
      effect: exec.effect,
      ...(exec.error ? { error: exec.error } : {}),
      ...(report.outcome ? { executor_outcome: report.outcome } : {}),
    },
    extraMeta: {
      compensation: true,
      classification: rule.classification,
      execution: { mode: "executed", executor: "sdk", at: new Date().toISOString() },
    },
  });

  // Resume the paused cone. Re-running skips already-reversed steps, so this
  // continues exactly where the wait began (and may pause again on the next
  // SDK step).
  let resumed: ReverseConeResult | null = null;
  const coneRoot = typeof desc.cone_root === "string" ? desc.cone_root : null;
  if (coneRoot) {
    resumed = await reverseCone(accountId, coneRoot);
  }
  return { ok: true, status: "executed", resumed };
}

/**
 * Lazy TTL sweep: expire SDK jobs older than 10 minutes and record a
 * hash-chained compensation_failed (reason timeout) for each, stopping their
 * cones. Called from the job routes; cheap when nothing is overdue.
 */
export async function sweepExpiredSdkJobs(
  accountId: string,
  ttlMs: number = SDK_JOB_TTL_MS,
): Promise<number> {
  const store = getStore();
  let expired: StoredCompensationJob[];
  try {
    expired = await store.expireCompensationJobs(accountId, ttlMs);
  } catch {
    return 0;
  }
  if (expired.length === 0) return 0;
  const rules = await loadRules(accountId);
  for (const job of expired) {
    const original = await store.getById(job.original_event_id);
    if (!original || eventAccount(original) !== accountId) continue;
    const rule = classifyEvent(original, rules);
    const key = actionKey(original);
    const desc = job.descriptor as { action_type?: string; inputs?: Record<string, unknown> };
    const error = "timeout: your runtime did not report a result within 10 minutes.";
    await recordCompensation({
      accountId,
      original,
      toolName: desc.action_type ?? "compensation",
      inputs: desc.inputs ?? {},
      reasoning: `Compensating action timed out: reverse ${key} (${original.id}) was queued for your runtime but no result arrived.`,
      status: "failed",
      idemKey: job.idempotency_key,
      actionType: "compensation_failed",
      extraOutcome: {
        reverses_action: key,
        inverse_action: desc.action_type ?? null,
        decision: "allow",
        applied: false,
        executed: false,
        error,
      },
      extraMeta: {
        compensation: true,
        classification: rule.classification,
        execution: { mode: "executed", executor: "sdk", error, at: new Date().toISOString() },
      },
    });
  }
  return expired.length;
}

/** The causal graph for a session, for visualization (nodes + dependency edges). */
export async function runCausalGraph(accountId: string, sessionId: string): Promise<CausalGraph> {
  const store = getStore();
  const events = (await store.bySession(sessionId)).filter((e) => eventAccount(e) === accountId);
  const rules = await loadRules(accountId);
  return buildCausalGraph(events, rules);
}

function collectReversed(events: AgentEvent[]): Set<string> {
  const reversedIds = new Set<string>();
  for (const e of events) {
    const m = e.metadata as { reverses?: string } | undefined;
    if (m?.reverses && (e.status === "completed" || e.status === "pending")) {
      reversedIds.add(m.reverses);
    }
  }
  return reversedIds;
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
  /** Which executor would act on the inverse, for honest UI labels. */
  execution_mode?: ExecutorKind | "recorded";
  /** An SDK job for this event is pending/claimed (cone is waiting). */
  waiting?: boolean;
  /** The most recent failed execution attempt, when one exists. */
  last_failure?: { id: string; error: string | null; timestamp: string } | null;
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

  // Executor visibility for the evidence panel: which arm would act, whether
  // an SDK job is in flight, and the latest failed execution attempt.
  const execution_mode = inverse
    ? ((await executionModeFor(accountId, inverse.name, {
        inverseTool: rule.inverse_tool ?? null,
      })) ?? "recorded")
    : undefined;
  let waiting = false;
  if (inverse && !settled) {
    try {
      const job = await getStore().findCompensationJobByKey(`compensate:${eventId}`);
      waiting = job?.status === "pending" || job?.status === "claimed";
    } catch {
      /* job table unreachable — report not waiting */
    }
  }
  const failed = comps
    .filter((c) => c.status === "failed")
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))[0];
  const last_failure = failed
    ? {
        id: failed.id,
        error:
          typeof (failed.outcome as { error?: unknown })?.error === "string"
            ? ((failed.outcome as { error?: string }).error as string)
            : null,
        timestamp: failed.timestamp,
      }
    : null;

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
    execution_mode,
    waiting,
    last_failure,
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

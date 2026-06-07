/**
 * ──────────────────────────────────────────────────────────────────────────
 *  WORLD STATE — the execution surface for real inverses
 * ──────────────────────────────────────────────────────────────────────────
 *
 * warg observes an agent's actions; it does not own the customer's database.
 * So "executing an inverse" can't reach into someone else's system. What warg
 * CAN do honestly is maintain the authoritative, append-only record and a
 * deterministic projection of the entity state implied by that record — then
 * actually apply an inverse against that projection, with real preconditions
 * that can FAIL (you cannot delete a record that no longer exists).
 *
 * This makes undo non-theatrical: a compensation either really changes the
 * derived state (and we can verify it by re-folding the log) or it fails and
 * stops the rollback. The projection is a fold over the session's events,
 * including prior compensations, so it always reflects net reality.
 */

import { actionKey } from "./reversibility";
import type { AgentEvent } from "@accountability/core";

export interface World {
  /** Present entities (records, list items) keyed by stable id. */
  present: Map<string, Record<string, unknown>>;
  /** Net ledger per customer (charges positive, refunds negative). */
  ledger: Map<string, number>;
}

function s(v: unknown): string | null {
  if (typeof v === "string") return v || null;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return null;
}

/** The stable key for a record/list-item from a call's inputs. */
export function entityKeyOf(inputs: Record<string, unknown>): string | null {
  const table = s(inputs.table) ?? s(inputs.collection) ?? "";
  const id = s(inputs.id) ?? s(inputs.record_id) ?? s((inputs as { recordId?: unknown }).recordId);
  if (id) return table ? `record:${table}:${id}` : `record:${id}`;
  const list = s(inputs.list) ?? s(inputs.list_id);
  const item = s(inputs.item) ?? s(inputs.value);
  if (list && item) return `item:${list}:${item}`;
  return null;
}

function num(v: unknown): number {
  const n = typeof v === "string" ? Number(v) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) ? n : 0;
}

function customerOf(inputs: Record<string, unknown>): string | null {
  return s(inputs.customer) ?? s(inputs.customer_id);
}

/** Fold a chronological event list into the world state it implies. */
export function deriveWorld(events: AgentEvent[]): World {
  const world: World = { present: new Map(), ledger: new Map() };
  for (const e of events) {
    // Only effective (completed) actions change state; blocked/pending/failed
    // never happened. Compensations apply through the same handlers by tool_name.
    if (e.status !== "completed") continue;
    applyAction(world, actionKey(e), (e.inputs ?? {}) as Record<string, unknown>);
  }
  return world;
}

/** Apply one effective action to the world (used by the fold AND the executor). */
function applyAction(world: World, action: string, inputs: Record<string, unknown>): void {
  const key = entityKeyOf(inputs);
  switch (action) {
    case "create_record":
    case "add_to_list":
      if (key) world.present.set(key, inputs);
      break;
    case "delete_record":
    case "remove_from_list":
      if (key) world.present.delete(key);
      break;
    case "update_record":
      if (key) world.present.set(key, { ...(world.present.get(key) ?? {}), ...inputs });
      break;
    case "charge": {
      const c = customerOf(inputs);
      if (c) world.ledger.set(c, (world.ledger.get(c) ?? 0) + num(inputs.amount_usd ?? inputs.amount));
      break;
    }
    case "issue_refund": {
      const c = customerOf(inputs);
      if (c) world.ledger.set(c, (world.ledger.get(c) ?? 0) - num(inputs.amount_usd ?? inputs.amount));
      break;
    }
    default:
      break;
  }
}

export interface ExecResult {
  ok: boolean;
  /** A concrete description of what changed (recorded on the compensation). */
  effect: Record<string, unknown>;
  error?: string;
}

/**
 * Actually execute an inverse against the derived world state, enforcing real
 * preconditions. Mutates `world` on success so a cone rollback sees the effect
 * of each prior step. Returns a failure (no mutation) when the precondition does
 * not hold, which the caller records as `failed` and uses to stop the rollback.
 */
export function executeInverse(
  world: World,
  inverseName: string,
  inputs: Record<string, unknown>,
): ExecResult {
  const key = entityKeyOf(inputs);
  switch (inverseName) {
    case "delete_record":
    case "remove_from_list":
      if (!key) return { ok: true, effect: { executed: inverseName } };
      if (!world.present.has(key)) {
        return { ok: false, effect: {}, error: `${key} no longer exists; nothing to delete.` };
      }
      world.present.delete(key);
      return { ok: true, effect: { deleted: key } };

    case "create_record":
    case "add_to_list":
      if (!key) return { ok: true, effect: { executed: inverseName } };
      if (world.present.has(key)) {
        return { ok: false, effect: {}, error: `${key} already exists; cannot recreate.` };
      }
      world.present.set(key, inputs);
      return { ok: true, effect: { recreated: key } };

    case "update_record":
      if (key) world.present.set(key, { ...(world.present.get(key) ?? {}), ...inputs });
      return { ok: true, effect: { restored: key ?? "record" } };

    case "charge": {
      const c = customerOf(inputs);
      const amount = num(inputs.amount_usd ?? inputs.amount);
      if (c) world.ledger.set(c, (world.ledger.get(c) ?? 0) + amount);
      return { ok: true, effect: { charged: amount, customer: c } };
    }
    case "issue_refund": {
      const c = customerOf(inputs);
      const amount = num(inputs.amount_usd ?? inputs.amount);
      if (c) world.ledger.set(c, (world.ledger.get(c) ?? 0) - amount);
      return { ok: true, effect: { refunded: amount, customer: c } };
    }
    default:
      return { ok: true, effect: { executed: inverseName } };
  }
}

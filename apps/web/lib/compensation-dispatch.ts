/**
 * ──────────────────────────────────────────────────────────────────────────
 *  COMPENSATION DISPATCH — match an executor, execute, interpret the result
 * ──────────────────────────────────────────────────────────────────────────
 *
 * Called by compensateEvent AFTER the policy engine allows a compensation and
 * BEFORE the projection update. Outcomes:
 *
 *   recorded  — no executor matches; today's behavior, labeled honestly.
 *   executed  — a synchronous executor (webhook / Stripe) changed the real
 *               system; the caller proceeds with the projection update and
 *               records metadata.execution = { mode: "executed", ... }.
 *   failed    — an executor matched but could not act; the caller records a
 *               compensation_failed event and stops the cone.
 *   waiting   — the SDK runtime matched; a job was enqueued (or already
 *               exists) and the cone waits for the poller to report back.
 *
 * The job queue's UNIQUE idempotency key makes double-execution structurally
 * impossible on the SDK path; webhook and Stripe receive the same key so
 * downstream systems can dedupe.
 */

import type { AgentEvent, SealedEvent, CompensationContext } from "@accountability/core";
import { getStore, type InverseTool } from "./store";
import { deriveWorld } from "./world-state";
import { executionModeFor, buildAccountRegistry, type ExecutorKind } from "./executors/registry";

/** TTL for SDK jobs: past this, the job expires and the cone stops. */
export const SDK_JOB_TTL_MS = 10 * 60 * 1000;

export type DispatchResult =
  | { kind: "recorded"; note?: string }
  | { kind: "executed"; executor: ExecutorKind; outcome: Record<string, unknown> }
  | { kind: "failed"; executor: ExecutorKind; error: string; outcome?: Record<string, unknown> }
  | { kind: "waiting"; executor: "sdk"; jobId: string };

const eventAccount = (e: AgentEvent): string =>
  String((e.metadata as { account_id?: string })?.account_id ?? "default");

export async function dispatchCompensation(args: {
  accountId: string;
  original: AgentEvent;
  inverse: { name: string; inputs: Record<string, unknown> };
  idemKey: string;
  /** Root of the cone this compensation belongs to (drives SDK resume). */
  coneRoot?: string;
  /** The rule's MCP inverse tool, when declared (enables the "mcp" arm). */
  inverseTool?: InverseTool | null;
}): Promise<DispatchResult> {
  const { accountId, original, inverse, idemKey, inverseTool } = args;
  const mode = await executionModeFor(accountId, inverse.name, { inverseTool });
  if (!mode) return { kind: "recorded" };

  // ── SDK runtime: asynchronous via the job queue. ─────────────────────────
  if (mode === "sdk") {
    const store = getStore();
    const { job } = await store.createCompensationJob({
      accountId,
      agentId: original.agent_id,
      sessionId: original.session_id,
      originalEventId: original.id,
      descriptor: {
        action_type: inverse.name,
        inputs: inverse.inputs,
        original,
        cone_root: args.coneRoot ?? original.id,
      },
      idempotencyKey: idemKey,
    });
    // A previously executed job means the external system already changed but
    // the compensation record did not land (crash window): surface as executed
    // so the caller records the evidence now without re-executing.
    if (job.status === "executed") {
      const result = (job.result ?? {}) as { outcome?: Record<string, unknown> };
      return { kind: "executed", executor: "sdk", outcome: result.outcome ?? {} };
    }
    return { kind: "waiting", executor: "sdk", jobId: job.id };
  }

  // ── Synchronous executors: webhook -> MCP -> Stripe, first match wins. ───
  const registry = await buildAccountRegistry(accountId, { inverseTool });
  const executor = registry.match(inverse.name, original.tool_name);
  if (!executor) return { kind: "recorded" };

  const ctx: CompensationContext = {
    original: original as SealedEvent,
    compensation: { action_type: inverse.name, inputs: inverse.inputs },
    idempotency_key: idemKey,
    projection: await projectionSnapshot(accountId, original),
  };

  try {
    const result = await executor.execute(ctx);
    if (result.executed) {
      return {
        kind: "executed",
        executor: executor.name as ExecutorKind,
        outcome: result.outcome,
      };
    }
    if (result.error) {
      return {
        kind: "failed",
        executor: executor.name as ExecutorKind,
        error: result.error,
        outcome: result.outcome,
      };
    }
    // executed:false WITHOUT an error = the executor declined with a reason
    // (e.g. Stripe cannot reverse a refund) — fall back to recorded mode.
    const note = typeof result.outcome.reason === "string" ? result.outcome.reason : undefined;
    return { kind: "recorded", note };
  } catch (err) {
    return {
      kind: "failed",
      executor: executor.name as ExecutorKind,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/** A JSON-safe snapshot of the session's derived world state for executors. */
async function projectionSnapshot(
  accountId: string,
  original: AgentEvent,
): Promise<Record<string, unknown> | null> {
  try {
    const events = (await getStore().bySession(original.session_id)).filter(
      (e) => eventAccount(e) === accountId,
    );
    const world = deriveWorld(events);
    return {
      present: Object.fromEntries(world.present),
      ledger: Object.fromEntries(world.ledger),
    };
  } catch {
    return null;
  }
}

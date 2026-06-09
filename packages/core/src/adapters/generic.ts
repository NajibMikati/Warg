/**
 * GENERIC ADAPTER — the universal fallback.
 *
 * Any custom agent or tool can be instrumented even without a dedicated adapter:
 *
 *   • `record(event)`  — manual, explicit capture of one action.
 *   • `wrap(fn, meta)` — higher-order helper that turns any async function into
 *     an instrumented one (records inputs/outcome/status automatically).
 *
 * `track()` falls back to this whenever it cannot auto-detect a known framework,
 * so capture is ALWAYS possible. It "detects" anything, so it must be tried last.
 */

import type { Recorder } from "../recorder.js";
import type { EventInput } from "../schema.js";
import {
  type AgentAdapter,
  instrumentTool,
  safeRecord,
} from "./base.js";

/** The handle returned by the generic adapter (and by `track()` by default). */
export interface GenericTracker {
  /** Manually record one action as a canonical event. Fail-safe. */
  record(event: EventInput, authorityOverride?: string): Promise<void>;

  /**
   * Wrap any (async) function so each call is captured. Returns a function with
   * the same signature; recording never alters the result or swallows errors.
   */
  wrap<Args extends unknown[], Result>(
    fn: (...args: Args) => Result | Promise<Result>,
    meta?: {
      tool_name?: string;
      action_type?: string;
      mapInputs?: (...args: Args) => Record<string, unknown>;
      mapOutcome?: (result: Result) => Record<string, unknown>;
      reasoning?: (...args: Args) => string | null;
      metadata?: Record<string, unknown>;
      /**
       * Approve-then-retry: when a require_approval rule holds the call, await
       * the human decision and run the function ONCE on approval. Resolved by
       * track() into an onHold hook against the warg API. Approval arms a
       * one-shot server-side grant; it never re-executes by itself.
       */
      awaitApproval?: boolean | { timeoutMs?: number };
      /** Low-level hold hook (set by track(); prefer awaitApproval). */
      onHold?: (heldEventId: string) => Promise<"approved" | "denied" | "timeout">;
    },
  ): (...args: Args) => Promise<Result>;
}

export function createGenericTracker(recorder: Recorder): GenericTracker {
  return {
    record: (event, authorityOverride) =>
      safeRecord(recorder, event, authorityOverride),
    wrap: (fn, meta = {}) =>
      instrumentTool(recorder, meta.tool_name ?? (fn.name || "anonymous"), fn, {
        action_type: meta.action_type,
        mapInputs: meta.mapInputs,
        mapOutcome: meta.mapOutcome,
        reasoning: meta.reasoning,
        metadata: meta.metadata,
        onHold: meta.onHold,
      }),
  };
}

export const genericAdapter: AgentAdapter<unknown, GenericTracker> = {
  name: "generic",
  // The generic adapter accepts anything — it is the last-resort fallback.
  detect: () => true,
  instrument: (_target, recorder) => createGenericTracker(recorder),
};

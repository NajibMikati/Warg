/**
 * ──────────────────────────────────────────────────────────────────────────
 *  ADAPTER SYSTEM — the key to broad, multi-framework compatibility
 * ──────────────────────────────────────────────────────────────────────────
 *
 * An ADAPTER's single responsibility is to INTERCEPT a particular framework's
 * agent actions and translate them into our universal events. It does NOT hash,
 * chain, validate, or transport — that is the Recorder's job. This strict
 * separation is what lets us support many frameworks without duplicating logic.
 *
 * ── HOW TO ADD A NEW FRAMEWORK (target: ~50 lines) ──
 *
 *   1. Create `adapters/<framework>.ts` exporting an `AgentAdapter`.
 *   2. Implement `detect(target)` — a cheap structural check that returns true
 *      when `target` looks like this framework's agent/client. Used by `track()`
 *      to auto-select an adapter.
 *   3. Implement `instrument(target, recorder)` — wrap/patch the target so that
 *      whenever it performs an action you call `recorder.record({...})` with the
 *      canonical fields you can observe (action_type, tool_name, inputs,
 *      reasoning, outcome, status, metadata). Return the instrumented target.
 *   4. Register it in `adapters/index.ts`'s `builtinAdapters` array.
 *
 * That's it. The integrity chain, transport, API, and console work unchanged
 * because everything downstream speaks ONLY the universal schema.
 *
 * KEY GUARANTEE: instrumentation must be FAIL-SAFE. If recording throws, the
 * wrapped tool/agent must still run and return normally. Use the `safeRecord`
 * and `instrumentTool` helpers below to get this for free.
 */

import type { EventInput } from "../schema.js";
import type { Recorder } from "../recorder.js";
import { PolicyBlockedError, classifyAction, type DecisionTrace } from "../policy.js";

/**
 * The abstract adapter contract. Concrete adapters implement this.
 *
 * `Target` is the framework object being instrumented (an OpenAI client, a set
 * of LangChain tools, a Vercel AI config, etc.). `Instrumented` is what we hand
 * back — usually the same shape, wrapped.
 */
export interface AgentAdapter<Target = unknown, Instrumented = Target> {
  /** Stable, human-readable adapter id, e.g. "openai", "langchain". */
  readonly name: string;

  /**
   * Cheap, side-effect-free check: does `target` look like this framework?
   * `track()` calls this on each registered adapter to auto-detect. Return false
   * (never throw) if unsure.
   */
  detect(target: unknown): boolean;

  /**
   * Wrap `target` so its actions are recorded as canonical events through
   * `recorder`. MUST be fail-safe: never let recording break the target's
   * behavior. Returns the instrumented target.
   */
  instrument(target: Target, recorder: Recorder): Instrumented;
}

/**
 * Fail-safe record helper. Adapters should funnel every observation through
 * this so a recording error can never surface in the host agent.
 */
export async function safeRecord(
  recorder: Recorder,
  input: EventInput,
  authorityOverride?: string,
): Promise<void> {
  try {
    await recorder.record(input, authorityOverride);
  } catch {
    // Swallow — capture must never break the agent (Principle #1).
  }
}

/**
 * The single most reused adapter primitive: wrap one tool/function so each call
 * is recorded with inputs, outcome, status, and timing. Almost every framework
 * adapter boils down to "find the tools and run them through this".
 *
 * It records a "completed" event on success and a "failed" event on throw, then
 * re-throws the original error so the agent's own error handling is untouched.
 */
export function instrumentTool<Args extends unknown[], Result>(
  recorder: Recorder,
  toolName: string,
  fn: (...args: Args) => Result | Promise<Result>,
  options: {
    action_type?: string;
    /** Map call args → the `inputs` JSON object recorded as evidence. */
    mapInputs?: (...args: Args) => Record<string, unknown>;
    /** Map the result → the `outcome` JSON object. */
    mapOutcome?: (result: Result) => Record<string, unknown>;
    /** Optional reasoning extractor (e.g. from a wrapping context). */
    reasoning?: (...args: Args) => string | null;
    metadata?: Record<string, unknown>;
    /**
     * Approve-then-retry hook. When set and a require_approval rule holds the
     * call, the wrapper awaits the human decision instead of throwing right
     * away. "approved" → the function runs exactly once (the server-side
     * grant is consumed via the ingest path through metadata.approval_id);
     * anything else → the usual PolicyBlockedError.
     */
    onHold?: (heldEventId: string) => Promise<"approved" | "denied" | "timeout">;
  } = {},
): (...args: Args) => Promise<Result> {
  const {
    action_type = "tool_call",
    mapInputs = (...args: Args) => ({ args }),
    mapOutcome = (result: Result) => ({ result: result as unknown }),
    reasoning,
    metadata = {},
    onHold,
  } = options;

  return async (...args: Args): Promise<Result> => {
    const inputs = safeJson(() => mapInputs(...args), { args: "<unserializable>" });
    const reason = reasoning ? safeReason(() => reasoning(...args)) : null;

    // Run the tool and record the result (shared by the allow path and the
    // approved-retry path). extraMeta carries approval linkage on retries.
    const runAndRecord = async (extraMeta: Record<string, unknown> = {}): Promise<Result> => {
      try {
        const result = await fn(...args);
        await safeRecord(recorder, {
          action_type,
          tool_name: toolName,
          inputs,
          reasoning: reason,
          outcome: safeJson(() => mapOutcome(result), { result: "<unserializable>" }),
          status: "completed",
          metadata: { ...metadata, ...extraMeta },
        });
        return result;
      } catch (err) {
        await safeRecord(recorder, {
          action_type,
          tool_name: toolName,
          inputs,
          reasoning: reason,
          outcome: { error: errorToString(err) },
          status: "failed",
          metadata: { ...metadata, ...extraMeta },
        });
        throw err; // preserve the agent's own error handling
      }
    };

    // ── INTERCEPTION (synchronous, fail-open) ──
    // Evaluate policy BEFORE the tool runs. A "block" stops execution entirely
    // (recorded 'blocked'). "require_approval" is a real HELD state: the tool
    // does NOT run and the attempt is recorded with status 'pending' — a genuine
    // hold, not just a log. A human then resolves it from the console's Approvals
    // view, which appends a hash-chained decision event (approved → completed,
    // denied → blocked) WITHOUT mutating this immutable pending record. Both
    // outcomes throw a catchable PolicyBlockedError so the host agent can handle
    // the refusal gracefully. evaluatePolicy itself fails open (any error → allow).
    const decision = recorder.evaluatePolicy(toolName, inputs);
    if (decision.decision !== "allow") {
      // Same decision-trace shape the gateway/MCP doors persist. The SDK has no
      // trust-tier layer in-process, so tier is "not enforced".
      const trace: DecisionTrace = {
        classified: classifyAction(action_type, toolName, inputs),
        policy: decision.rule
          ? {
              matched: decision.rule.label ?? decision.rule.action_type,
              decision: decision.decision,
              rule_expr:
                decision.rule.field && decision.rule.field.length > 0
                  ? `${decision.rule.field} ${decision.rule.operator} ${decision.rule.threshold}`
                  : undefined,
            }
          : "no match",
        tier: "not enforced",
        final: decision.decision,
      };
      let held: { id?: string } | null = null;
      try {
        held = await recorder.record({
          action_type,
          tool_name: toolName,
          inputs,
          reasoning: reason,
          outcome: {
            intercepted: true,
            policy: {
              decision: decision.decision,
              field: decision.rule?.field,
              operator: decision.rule?.operator,
              threshold: decision.rule?.threshold,
              mode: decision.rule?.mode,
              observed: decision.observed,
            },
          },
          // "block" → blocked; "require_approval" → pending (held awaiting approval)
          status: decision.decision === "block" ? "blocked" : "pending",
          metadata: { ...metadata, intercepted: true, decision: trace },
        });
      } catch {
        // Capture must never break the agent (Principle #1).
      }

      // Approve-then-retry: wait for the human decision, run ONCE on approval.
      // The executed event carries metadata.approval_id so the server consumes
      // the armed grant on ingest (one grant, one execution, ever).
      if (decision.decision === "require_approval" && onHold && held?.id) {
        const verdict = await onHold(held.id);
        if (verdict === "approved") {
          return runAndRecord({ approval_id: held.id, approved_retry: true });
        }
      }

      const err = new PolicyBlockedError(toolName, decision);
      if (held?.id) err.eventId = held.id;
      throw err;
    }

    return runAndRecord();
  };
}

function safeJson(
  fn: () => Record<string, unknown>,
  fallback: Record<string, unknown>,
): Record<string, unknown> {
  try {
    // Round-trip to guarantee JSON-serializability (drops functions/undefined).
    return JSON.parse(JSON.stringify(fn() ?? {}));
  } catch {
    return fallback;
  }
}

function safeReason(fn: () => string | null): string | null {
  try {
    return fn();
  } catch {
    return null;
  }
}

/**
 * Common `mapInputs` for tool adapters: most SDKs call a tool with a single
 * arguments object. When that's the case, record those fields directly (so the
 * console summary reads `issue_refund(customer=…, amount_usd=…)`); otherwise fall
 * back to wrapping the positional args under `arguments`.
 */
export function toolCallInputs(...args: unknown[]): Record<string, unknown> {
  const first = args[0];
  if (
    args.length === 1 &&
    first !== null &&
    typeof first === "object" &&
    !Array.isArray(first)
  ) {
    return first as Record<string, unknown>;
  }
  return { arguments: args.length === 1 ? args[0] : args };
}

export function errorToString(err: unknown): string {
  if (err instanceof Error) return `${err.name}: ${err.message}`;
  try {
    return String(err);
  } catch {
    return "unknown error";
  }
}

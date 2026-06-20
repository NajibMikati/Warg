/**
 * Generic connector executor — turns any Connector descriptor into a
 * CompensationExecutor the existing ExecutorRegistry can hold. It resolves the
 * inverse via the connector's own action descriptors (NOT a hardcoded switch):
 *
 *   match    → the connector declares an action for this compensating type.
 *   execute  → build the inverse plan from ctx + captured prior state, then:
 *                · a plan      → perform() it against the real system.
 *                · a decline   → recorded mode with the connector's honest reason
 *                                (executed:false, no error — the dispatcher labels
 *                                 it recorded, exactly like the old Stripe path).
 *                · null        → recorded mode (no inverse to build).
 *
 * Prior state is read from the ORIGINAL event's captured fields. A connector
 * that cannot safely act without it (Postgres) returns a decline, never a guess.
 */

import type {
  CompensationContext,
  CompensationExecutor,
  CompensationResult,
} from "@accountability/core";
import {
  isDecline,
  isPlan,
  type Connector,
  type ConnectorRuntime,
  type PriorState,
} from "./types";

/** Pull the prior row/state an inverse needs from the original event's inputs. */
export function extractPriorState(ctx: CompensationContext): PriorState {
  const original = (ctx.original?.inputs ?? {}) as Record<string, unknown>;
  const comp = ctx.compensation.inputs ?? {};
  const candidate =
    original._previous ??
    original.previous ??
    original.before ??
    original.prior_state ??
    comp._previous ??
    comp.previous ??
    comp.before ??
    null;
  if (candidate && typeof candidate === "object") return candidate as Record<string, unknown>;
  return null;
}

export function buildConnectorExecutor(
  connector: Connector,
  runtime: ConnectorRuntime,
): CompensationExecutor {
  const actions = new Map(connector.actions.map((a) => [a.type, a]));
  return {
    name: connector.id,
    matches: (actionType) => actions.has(actionType),

    async execute(ctx: CompensationContext): Promise<CompensationResult> {
      const action = actions.get(ctx.compensation.action_type);
      if (!action) {
        return {
          executed: false,
          outcome: { reason: `${connector.name} does not handle ${ctx.compensation.action_type}.` },
        };
      }
      let outcome;
      try {
        outcome = action.inverse(ctx, extractPriorState(ctx));
      } catch (err) {
        return {
          executed: false,
          outcome: {},
          error: `${connector.name} could not build an inverse: ${
            err instanceof Error ? err.message : String(err)
          }`,
        };
      }
      if (isDecline(outcome)) {
        // Honest recorded mode: a safe reason NOT to act, never an error.
        return { executed: false, outcome: { reason: outcome.decline } };
      }
      if (!isPlan(outcome)) {
        return {
          executed: false,
          outcome: { reason: `${connector.name} has no inverse for ${ctx.compensation.action_type}.` },
        };
      }
      return connector.perform(outcome, ctx, runtime);
    },
  };
}

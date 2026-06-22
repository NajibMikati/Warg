/**
 * CONNECTOR REGISTRY — the single place every native connector is registered.
 *
 * The compensation executor resolves an inverse THROUGH this registry (via each
 * connector's own action descriptors) instead of a hardcoded per-service
 * switch. Stripe is simply the first entry; adding a connector is adding one
 * line here plus its descriptor file.
 *
 * This module is pure and runtime-neutral: it builds inverse PLANS and reports
 * which connector owns an action. Credential reading, decryption, and live
 * execution wiring live in lib/executors/registry.ts.
 */

import type { CompensationContext } from "@accountability/core";
import { stripeConnector } from "./stripe";
import { githubConnector } from "./github";
import { shopifyConnector } from "./shopify";
import { postgresConnector } from "./postgres";
import { gmailConnector } from "./gmail";
import { googleSheetsConnector } from "./googlesheets";
import { slackConnector } from "./slack";
import { connectorSupports, type Connector, type InverseOutcome, type PriorState } from "./types";

/** Every native connector, in matching order (first match wins). */
export const CONNECTORS: readonly Connector[] = [
  stripeConnector,
  githubConnector,
  shopifyConnector,
  postgresConnector,
  googleSheetsConnector,
  gmailConnector,
  slackConnector,
];

export function connectorById(id: string): Connector | null {
  return CONNECTORS.find((c) => c.id === id) ?? null;
}

/** The first connector that can execute this compensating action type. */
export function connectorForAction(actionType: string): Connector | null {
  return CONNECTORS.find((c) => connectorSupports(c, actionType)) ?? null;
}

/** Resolve the inverse for an action: which connector owns it and the plan it builds. */
export function resolveInverse(
  actionType: string,
  ctx: CompensationContext,
  priorState: PriorState = null,
): { connector: Connector; outcome: InverseOutcome } | null {
  const connector = connectorForAction(actionType);
  if (!connector) return null;
  const action = connector.actions.find((a) => a.type === actionType)!;
  return { connector, outcome: action.inverse(ctx, priorState) };
}

/**
 * ──────────────────────────────────────────────────────────────────────────
 *  STRIPE EXECUTOR — thin adapter over the Stripe CONNECTOR descriptor
 * ──────────────────────────────────────────────────────────────────────────
 *
 * The Stripe acting logic now lives on the connector platform
 * (lib/connectors/stripe.ts): each compensating action builds its inverse plan
 * and one perform() runs it against Stripe's REST API with the customer's
 * RESTRICTED key and an Idempotency-Key. This file keeps the original executor
 * factory + capability check so the registry and tests are unchanged — behavior
 * is identical, the switch simply moved onto the descriptor.
 *
 * The decrypted key lives only in the executor closure; it is never logged,
 * echoed into outcomes, or returned to any caller.
 */

import type { CompensationExecutor } from "@accountability/core";
import { stripeConnector } from "@/lib/connectors/stripe";
import { buildConnectorExecutor } from "@/lib/connectors/executor";
import { connectorSupports } from "@/lib/connectors/types";
import { apiBaseFor } from "@/lib/connectors/credentials";

/** Can the Stripe connector act on this compensating action type? */
export function stripeSupports(actionType: string): boolean {
  return connectorSupports(stripeConnector, actionType);
}

export interface StripeExecutorConfig {
  /** Decrypted restricted key (transient — never stored or logged). */
  restrictedKey: string;
  fetchImpl?: typeof fetch;
  apiBase?: string;
}

export function buildStripeExecutor(config: StripeExecutorConfig): CompensationExecutor {
  // apiBase: explicit override → WARG_STRIPE_API_BASE (runtime env) → api.stripe.com.
  const apiBase = apiBaseFor(stripeConnector, { override: config.apiBase });
  return buildConnectorExecutor(stripeConnector, {
    credentials: { restricted_key: config.restrictedKey },
    apiBase,
    fetchImpl: config.fetchImpl,
  });
}

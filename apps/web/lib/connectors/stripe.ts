/**
 * STRIPE CONNECTOR — the first descriptor on the platform.
 *
 * Behaviour is identical to the original lib/executors/stripe.ts switch; the
 * logic just moved onto the descriptor: each compensating action builds its
 * inverse plan (or a decline), and a single perform() runs it against Stripe's
 * REST API with the customer's RESTRICTED key and an Idempotency-Key so a
 * repeated undo can never double-act. The key lives only inside perform().
 */

import type { CompensationContext, CompensationResult } from "@accountability/core";
import { performHttpPlan, str } from "./http";
import type { CompensationPlan, Connector, ConnectorRuntime, InverseOutcome } from "./types";

const STRIPE_API = "https://api.stripe.com";

/** Amount in cents: prefer integer `amount`, else dollars in `amount_usd`. */
function cents(inputs: Record<string, unknown>): number | null {
  const amount = inputs.amount;
  if (typeof amount === "number" && Number.isInteger(amount) && amount > 0) return amount;
  const usd = inputs.amount_usd;
  if (typeof usd === "number" && usd > 0) return Math.round(usd * 100);
  return null;
}

function refundPlan(ctx: CompensationContext): InverseOutcome {
  const original = (ctx.original?.inputs ?? {}) as Record<string, unknown>;
  const inputs = ctx.compensation.inputs ?? {};
  const paymentIntent = str(
    original.payment_intent ?? original.payment_intent_id ?? inputs.payment_intent,
  );
  const charge = str(original.charge ?? original.charge_id ?? inputs.charge);
  if (!paymentIntent && !charge) {
    return { decline: "No Stripe charge or payment_intent id on the original event." };
  }
  const form: Record<string, string> = paymentIntent
    ? { payment_intent: paymentIntent }
    : { charge: charge! };
  const amount = cents(inputs);
  if (amount) form.amount = String(amount);
  return {
    summary: "stripe.refund",
    destructive: true,
    request: { method: "POST", path: "/v1/refunds", form, idField: "stripe_refund_id" },
  };
}

function cancelSubscriptionPlan(ctx: CompensationContext): InverseOutcome {
  const original = (ctx.original?.inputs ?? {}) as Record<string, unknown>;
  const inputs = ctx.compensation.inputs ?? {};
  const sub = str(
    original.subscription ??
      original.subscription_id ??
      inputs.subscription ??
      inputs.subscription_id,
  );
  if (!sub) return { decline: "No Stripe subscription id on the original event." };
  return {
    summary: "stripe.cancel_subscription",
    destructive: true,
    request: {
      method: "DELETE",
      path: `/v1/subscriptions/${encodeURIComponent(sub)}`,
      outcome: { stripe_subscription_id: sub },
    },
  };
}

function chargePlan(ctx: CompensationContext): InverseOutcome {
  // Stripe cannot reverse a refund. Attempt a customer balance debit when we
  // know the customer; otherwise decline to recorded mode.
  const original = (ctx.original?.inputs ?? {}) as Record<string, unknown>;
  const inputs = ctx.compensation.inputs ?? {};
  const customer = str(
    inputs.customer ?? inputs.customer_id ?? original.customer ?? original.customer_id,
  );
  const amount = cents(inputs);
  if (!customer || !customer.startsWith("cus_") || !amount) {
    return {
      decline:
        "Stripe cannot reverse a refund. A customer balance debit needs a Stripe customer id and an amount; falling back to recorded mode.",
    };
  }
  return {
    summary: "stripe.balance_debit",
    destructive: true,
    request: {
      method: "POST",
      path: `/v1/customers/${encodeURIComponent(customer)}/balance_transactions`,
      form: {
        amount: String(amount),
        currency: str(inputs.currency) ?? "usd",
        description: `warg compensation ${ctx.idempotency_key}`,
      },
      outcome: { customer },
      idField: "stripe_balance_transaction_id",
    },
  };
}

export const stripeConnector: Connector = {
  id: "stripe",
  name: "Stripe",
  category: "Payments",
  capabilities: ["compensates"],
  apiBase: STRIPE_API,
  // Bracket-notation env (resolved at runtime) lets self-hosters point at a mock.
  apiBaseEnv: "WARG_STRIPE_API_BASE",
  credentialKeys: ["restricted_key"],
  actions: [
    { type: "issue_refund", compensable: true, destructive: true, inverse: refundPlan },
    { type: "refund", compensable: true, destructive: true, inverse: refundPlan },
    {
      type: "cancel_subscription",
      compensable: true,
      destructive: true,
      inverse: cancelSubscriptionPlan,
    },
    { type: "charge", compensable: true, destructive: true, inverse: chargePlan },
  ],

  async perform(
    plan: CompensationPlan,
    ctx: CompensationContext,
    runtime: ConnectorRuntime,
  ): Promise<CompensationResult> {
    return performHttpPlan(plan, {
      connectorName: "Stripe",
      apiBase: runtime.apiBase,
      headers: { authorization: `Bearer ${runtime.credentials.restricted_key}` },
      idempotencyHeader: "idempotency-key",
      idempotencyKey: ctx.idempotency_key,
      fetchImpl: runtime.fetchImpl,
    });
  },
};

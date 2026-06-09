/**
 * ──────────────────────────────────────────────────────────────────────────
 *  STRIPE EXECUTOR — the first built-in connector
 * ──────────────────────────────────────────────────────────────────────────
 *
 * Acts on Stripe via its REST API using the customer's RESTRICTED key (rk_...)
 * which is stored encrypted and decrypted only inside the execute path.
 *
 * Inverse handling (the action type here is the COMPENSATING action):
 *   • issue_refund        (reversing a charge/payment_intent)
 *       → POST /v1/refunds with the charge or payment_intent id taken from
 *         the ORIGINAL event's inputs.
 *   • cancel_subscription (reversing a subscription create)
 *       → DELETE /v1/subscriptions/:id.
 *   • charge              (reversing an issue_refund)
 *       → Stripe cannot reverse a refund. We attempt a customer balance
 *         debit (POST /v1/customers/:id/balance_transactions) when a customer
 *         id is available; otherwise we return executed:false with a clear
 *         reason and the compensation falls back to recorded mode.
 *
 * Every call sends Idempotency-Key: compensate:<original_event_id>, so a
 * repeated undo can never double-act on Stripe.
 *
 * The decrypted key lives only in this closure; it is never logged, never
 * echoed into outcomes, and never returned to any caller.
 */

import type {
  CompensationContext,
  CompensationExecutor,
  CompensationResult,
} from "@accountability/core";

const STRIPE_API = "https://api.stripe.com";
const TIMEOUT_MS = 15_000;

const SUPPORTED = new Set(["issue_refund", "refund", "cancel_subscription", "charge"]);

/** Can the Stripe connector act on this compensating action type? */
export function stripeSupports(actionType: string): boolean {
  return SUPPORTED.has(actionType);
}

export interface StripeExecutorConfig {
  /** Decrypted restricted key (transient — never stored or logged). */
  restrictedKey: string;
  fetchImpl?: typeof fetch;
  apiBase?: string;
}

export function buildStripeExecutor(config: StripeExecutorConfig): CompensationExecutor {
  const fetchImpl = config.fetchImpl ?? fetch;
  // Bracket-notation env access so Next.js does not inline it at build time —
  // the override must come from the runtime environment (same pattern as
  // WARG_OPENAI_UPSTREAM). Lets self-hosters point at a Stripe mock/proxy.
  const apiBase = config.apiBase ?? process.env["WARG_STRIPE_API_BASE"] ?? STRIPE_API;

  async function stripeCall(
    method: "POST" | "DELETE",
    path: string,
    idempotencyKey: string,
    form?: Record<string, string>,
  ): Promise<{ ok: boolean; status: number; body: Record<string, unknown> }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await fetchImpl(`${apiBase}${path}`, {
        method,
        headers: {
          authorization: `Bearer ${config.restrictedKey}`,
          "content-type": "application/x-www-form-urlencoded",
          "idempotency-key": idempotencyKey,
        },
        body: form ? new URLSearchParams(form).toString() : undefined,
        signal: controller.signal,
      });
      let body: Record<string, unknown> = {};
      try {
        body = (await res.json()) as Record<string, unknown>;
      } catch {
        /* non-JSON body — keep {} */
      }
      return { ok: res.ok, status: res.status, body };
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    name: "stripe",
    matches: (actionType) => stripeSupports(actionType),

    async execute(ctx: CompensationContext): Promise<CompensationResult> {
      const action = ctx.compensation.action_type;
      const inputs = ctx.compensation.inputs ?? {};
      const originalInputs = (ctx.original?.inputs ?? {}) as Record<string, unknown>;
      const idem = ctx.idempotency_key;

      try {
        if (action === "issue_refund" || action === "refund") {
          // Refund the original charge / payment intent.
          const paymentIntent = str(
            originalInputs.payment_intent ?? originalInputs.payment_intent_id ?? inputs.payment_intent,
          );
          const charge = str(originalInputs.charge ?? originalInputs.charge_id ?? inputs.charge);
          if (!paymentIntent && !charge) {
            return {
              executed: false,
              outcome: { reason: "No Stripe charge or payment_intent id on the original event." },
            };
          }
          const form: Record<string, string> = paymentIntent
            ? { payment_intent: paymentIntent }
            : { charge: charge! };
          const amount = cents(inputs);
          if (amount) form.amount = String(amount);
          const res = await stripeCall("POST", "/v1/refunds", idem, form);
          return interpret(res, { stripe_refund_id: str(res.body.id) });
        }

        if (action === "cancel_subscription") {
          const sub = str(
            originalInputs.subscription ?? originalInputs.subscription_id ?? inputs.subscription ?? inputs.subscription_id,
          );
          if (!sub) {
            return {
              executed: false,
              outcome: { reason: "No Stripe subscription id on the original event." },
            };
          }
          const res = await stripeCall("DELETE", `/v1/subscriptions/${encodeURIComponent(sub)}`, idem);
          return interpret(res, { stripe_subscription_id: sub });
        }

        if (action === "charge") {
          // Stripe cannot reverse a refund. Attempt a customer balance debit
          // when we know the customer; otherwise fall back to recorded mode.
          const customer = str(
            inputs.customer ?? inputs.customer_id ?? originalInputs.customer ?? originalInputs.customer_id,
          );
          const amount = cents(inputs);
          if (!customer || !customer.startsWith("cus_") || !amount) {
            return {
              executed: false,
              outcome: {
                reason:
                  "Stripe cannot reverse a refund. A customer balance debit needs a Stripe customer id and an amount; falling back to recorded mode.",
              },
            };
          }
          const res = await stripeCall(
            "POST",
            `/v1/customers/${encodeURIComponent(customer)}/balance_transactions`,
            idem,
            {
              // Positive amount = debit (the customer owes this on their next invoice).
              amount: String(amount),
              currency: str(inputs.currency) ?? "usd",
              description: `warg compensation ${idem}`,
            },
          );
          return interpret(res, { stripe_balance_transaction_id: str(res.body.id), customer });
        }

        return {
          executed: false,
          outcome: { reason: `Stripe connector does not handle ${action}.` },
        };
      } catch (err) {
        return {
          executed: false,
          outcome: {},
          error:
            err instanceof Error && err.name === "AbortError"
              ? `Stripe request timed out after ${TIMEOUT_MS}ms.`
              : `Stripe request failed: ${err instanceof Error ? err.message : String(err)}`,
        };
      }
    },
  };
}

/** Map a Stripe HTTP result to a CompensationResult (never leaks the key). */
function interpret(
  res: { ok: boolean; status: number; body: Record<string, unknown> },
  extra: Record<string, unknown>,
): CompensationResult {
  if (res.ok) {
    return { executed: true, outcome: { http_status: res.status, ...pruned(extra) } };
  }
  const err = (res.body.error ?? {}) as { message?: string; code?: string };
  return {
    executed: false,
    outcome: { http_status: res.status, ...(err.code ? { stripe_code: err.code } : {}) },
    error: `Stripe returned ${res.status}${err.message ? `: ${err.message}` : "."}`,
  };
}

/** Amount in cents: prefer integer `amount`, else dollars in `amount_usd`. */
function cents(inputs: Record<string, unknown>): number | null {
  const amount = inputs.amount;
  if (typeof amount === "number" && Number.isInteger(amount) && amount > 0) return amount;
  const usd = inputs.amount_usd;
  if (typeof usd === "number" && usd > 0) return Math.round(usd * 100);
  return null;
}

function str(v: unknown): string | null {
  return typeof v === "string" && v.length > 0 ? v : null;
}

function pruned(o: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null) out[k] = v;
  return out;
}

/**
 * Executor unit tests: registry matching order, webhook signature +
 * delivery contract, Stripe idempotency header + refund/fallback semantics.
 */

import { describe, it, expect } from "vitest";
import {
  ExecutorRegistry,
  type CompensationContext,
  type CompensationExecutor,
  type SealedEvent,
} from "@accountability/core";
import {
  buildWebhookExecutor,
  signWebhookPayload,
  verifyWebhookSignature,
} from "../lib/executors/webhook";
import { buildStripeExecutor, stripeSupports } from "../lib/executors/stripe";

function fakeExecutor(name: string, accepts: (a: string) => boolean): CompensationExecutor {
  return {
    name,
    matches: accepts,
    execute: async () => ({ executed: true, outcome: { by: name } }),
  };
}

function ctx(actionType: string, inputs: Record<string, unknown> = {}, original: Partial<SealedEvent> = {}): CompensationContext {
  return {
    original: { id: "evt_1", inputs: {}, ...original } as SealedEvent,
    compensation: { action_type: actionType, inputs },
    idempotency_key: "compensate:evt_1",
    projection: null,
  };
}

/** A minimal fetch double. */
function fakeFetch(
  handler: (url: string, init: RequestInit) => { status: number; body?: unknown },
): { fetch: typeof fetch; calls: { url: string; init: RequestInit }[] } {
  const calls: { url: string; init: RequestInit }[] = [];
  const f = (async (url: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    const res = handler(String(url), init ?? {});
    return new Response(res.body === undefined ? null : JSON.stringify(res.body), {
      status: res.status,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
  return { fetch: f, calls };
}

describe("ExecutorRegistry", () => {
  it("matches in registration order, first match wins", () => {
    const registry = new ExecutorRegistry()
      .register(fakeExecutor("sdk", (a) => a === "charge"))
      .register(fakeExecutor("webhook", () => true))
      .register(fakeExecutor("stripe", (a) => a === "charge" || a === "issue_refund"));

    expect(registry.match("charge")?.name).toBe("sdk");
    expect(registry.match("issue_refund")?.name).toBe("webhook"); // webhook outranks stripe
    expect(registry.match("anything")?.name).toBe("webhook");
  });

  it("returns null when nothing matches (recorded mode)", () => {
    const registry = new ExecutorRegistry().register(
      fakeExecutor("stripe", (a) => a === "issue_refund"),
    );
    expect(registry.match("delete_record")).toBeNull();
  });
});

describe("webhook signature", () => {
  it("signs and verifies round-trip", () => {
    const sig = signWebhookPayload("whsec_test", '{"a":1}');
    expect(sig.startsWith("sha256=")).toBe(true);
    expect(verifyWebhookSignature("whsec_test", '{"a":1}', sig)).toBe(true);
  });

  it("rejects a tampered body or wrong secret", () => {
    const sig = signWebhookPayload("whsec_test", '{"a":1}');
    expect(verifyWebhookSignature("whsec_test", '{"a":2}', sig)).toBe(false);
    expect(verifyWebhookSignature("whsec_other", '{"a":1}', sig)).toBe(false);
  });
});

describe("webhook executor", () => {
  it("treats 2xx with a JSON body as executed and sends the signed headers", async () => {
    const { fetch, calls } = fakeFetch(() => ({ status: 200, body: { refund_id: "r_1" } }));
    const exec = buildWebhookExecutor({
      url: "https://endpoint.example/hook",
      signingSecret: "whsec_test",
      fetchImpl: fetch,
      backoffMs: [1, 1],
    });
    const result = await exec.execute(ctx("charge", { amount_usd: 10 }));
    expect(result.executed).toBe(true);
    expect(result.outcome.refund_id).toBe("r_1");

    const headers = calls[0]!.init.headers as Record<string, string>;
    expect(headers["x-warg-idempotency-key"]).toBe("compensate:evt_1");
    const raw = String(calls[0]!.init.body);
    expect(verifyWebhookSignature("whsec_test", raw, headers["x-warg-signature"]!)).toBe(true);
  });

  it("retries twice then fails on persistent non-2xx", async () => {
    const { fetch, calls } = fakeFetch(() => ({ status: 500, body: {} }));
    const exec = buildWebhookExecutor({
      url: "https://endpoint.example/hook",
      signingSecret: "whsec_test",
      fetchImpl: fetch,
      backoffMs: [1, 1],
    });
    const result = await exec.execute(ctx("charge"));
    expect(result.executed).toBe(false);
    expect(result.error).toContain("500");
    expect(calls.length).toBe(3); // 1 attempt + 2 retries
  });
});

describe("stripe executor", () => {
  it("supports exactly the inverse actions Stripe can act on", () => {
    expect(stripeSupports("issue_refund")).toBe(true);
    expect(stripeSupports("cancel_subscription")).toBe(true);
    expect(stripeSupports("charge")).toBe(true);
    expect(stripeSupports("delete_record")).toBe(false);
  });

  it("creates a refund with the compensate idempotency key", async () => {
    const { fetch, calls } = fakeFetch(() => ({ status: 200, body: { id: "re_1" } }));
    const exec = buildStripeExecutor({ restrictedKey: "rk_test_123", fetchImpl: fetch });
    const result = await exec.execute(
      ctx("issue_refund", { amount_usd: 12.5 }, { inputs: { payment_intent: "pi_1" } }),
    );
    expect(result.executed).toBe(true);
    expect(result.outcome.stripe_refund_id).toBe("re_1");

    const call = calls[0]!;
    expect(call.url).toContain("/v1/refunds");
    const headers = call.init.headers as Record<string, string>;
    expect(headers["idempotency-key"]).toBe("compensate:evt_1");
    const form = new URLSearchParams(String(call.init.body));
    expect(form.get("payment_intent")).toBe("pi_1");
    expect(form.get("amount")).toBe("1250");
  });

  it("falls back to recorded mode (executed:false, no error) when a refund cannot be reversed", async () => {
    const { fetch, calls } = fakeFetch(() => ({ status: 200, body: {} }));
    const exec = buildStripeExecutor({ restrictedKey: "rk_test_123", fetchImpl: fetch });
    // Reversing an issue_refund needs a Stripe customer id; "Dana" is not one.
    const result = await exec.execute(ctx("charge", { amount_usd: 10, customer: "Dana" }));
    expect(result.executed).toBe(false);
    expect(result.error).toBeUndefined();
    expect(String(result.outcome.reason)).toContain("cannot reverse a refund");
    expect(calls.length).toBe(0); // never called Stripe
  });

  it("reports a failed execution on a Stripe error", async () => {
    const { fetch } = fakeFetch(() => ({
      status: 402,
      body: { error: { message: "Insufficient funds.", code: "card_declined" } },
    }));
    const exec = buildStripeExecutor({ restrictedKey: "rk_test_123", fetchImpl: fetch });
    const result = await exec.execute(
      ctx("issue_refund", {}, { inputs: { charge: "ch_1" } }),
    );
    expect(result.executed).toBe(false);
    expect(result.error).toContain("402");
  });
});

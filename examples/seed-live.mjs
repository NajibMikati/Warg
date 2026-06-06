// One-off: seed the LIVE hosted backend with realistic evidence so the console
// has data to show (including a policy-blocked over-threshold refund).
import { track, PolicyBlockedError } from "../packages/core/dist/esm/index.js";

const ENDPOINT = "https://xyz-beta-azure.vercel.app/api/events";

const session = `support-bot-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "")}`;

const t = track(
  {},
  {
    agentId: "support-bot",
    sessionId: session,
    authority: "acme-support-team",
    endpoint: ENDPOINT,
    policiesEndpoint: "https://xyz-beta-azure.vercel.app/api/policies",
  },
);

// Make sure the block rule is loaded before we attempt the big refund.
await t.policyEngine?.refresh();

// 1) sent a customer email (completed)
await t.record({
  action_type: "send_email",
  tool_name: "send_customer_email",
  inputs: { to: "jordan@customer.com", subject: "Your order #A-3391 shipped" },
  reasoning: "Customer asked for a shipping update; order left the warehouse.",
  outcome: { message_id: "msg_8842", delivered: true },
  status: "completed",
});

// 2) updated records (completed)
await t.record({
  action_type: "update_records",
  tool_name: "bulk_update",
  inputs: { table: "subscriptions", filter: "plan=legacy", count: 312 },
  reasoning: "Migrating legacy subscribers to the new pricing tier.",
  outcome: { updated: 312 },
  status: "completed",
});

// 3) a small refund — under the $4000 threshold, so it is ALLOWED
const smallRefund = t.wrap(
  async (amount_usd) => ({ refund_id: "rf_201", amount_usd, ok: true }),
  {
    tool_name: "issue_refund",
    action_type: "issue_refund",
    mapInputs: (amount_usd) => ({ amount_usd }),
    reasoning: () => "Customer charged twice for the same order; refunding one.",
  },
);
await smallRefund(120);

// 4) a failed payment retry (completed-with-failure status)
await t.record({
  action_type: "payment_retry",
  tool_name: "retry_charge",
  inputs: { invoice: "inv_7723", attempt: 3 },
  reasoning: "Third retry on a declined card.",
  outcome: { error: "card_declined" },
  status: "failed",
});

// 5) a BIG refund — over the $4000 threshold → the policy BLOCKS it.
const bigRefund = t.wrap(
  async (amount_usd) => ({ refund_id: "rf_999", amount_usd, ok: true }),
  {
    tool_name: "issue_refund",
    action_type: "issue_refund",
    mapInputs: (amount_usd) => ({ amount_usd }),
    reasoning: () => "Customer demanded a full refund on a $4,200 enterprise plan.",
  },
);
try {
  await bigRefund(4200);
  console.log("⚠ big refund was NOT blocked (unexpected)");
} catch (err) {
  if (err instanceof PolicyBlockedError) {
    console.log("✓ big refund BLOCKED by policy:", err.message);
  } else {
    throw err;
  }
}

const res = await t.flush(8000);
console.log("flush:", res, "session:", session);
t.close();

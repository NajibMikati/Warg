// Multi-agent seed: send events under SEVERAL distinct x-warg-agent-id values so
// each shows up as its own agent in the console's Agents view. Agent-count is not
// fixed — change AGENTS to add/remove agents.
//
// Usage:
//   ACCOUNTABILITY_API_URL=http://localhost:3020/api/events \
//   INGEST_SECRET=... node examples/seed-agents.mjs
import { track } from "../packages/core/dist/esm/index.js";

const ENDPOINT = process.env.ACCOUNTABILITY_API_URL ?? "http://localhost:3020/api/events";
const SECRET = process.env.INGEST_SECRET; // resolves to the 'default' account
const STAMP = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "");

const AGENTS = [
  { id: "support-bot", authority: "acme-support", actions: ["send_email", "update_records", "issue_refund"] },
  { id: "billing-agent", authority: "acme-billing", actions: ["payment_retry", "issue_refund"] },
  { id: "ops-runner", authority: "acme-ops", actions: ["update_records", "send_email", "update_records"] },
  { id: "research-bot", authority: "acme-research", actions: ["llm_completion", "llm_completion"] },
  { id: "data-sync", authority: "acme-data", actions: ["update_records"] },
];

function makeEvent(action, i) {
  switch (action) {
    case "send_email":
      return { action_type: "send_email", tool_name: "send_customer_email", inputs: { to: `u${i}@x.com`, subject: "Update" }, reasoning: "Customer asked for a status update.", outcome: { delivered: true }, status: "completed" };
    case "update_records":
      return { action_type: "update_records", tool_name: "bulk_update", inputs: { table: "subs", count: 10 + i }, reasoning: "Routine migration batch.", outcome: { updated: 10 + i }, status: "completed" };
    case "payment_retry":
      return { action_type: "payment_retry", tool_name: "retry_charge", inputs: { invoice: `inv_${i}`, attempt: 2 }, reasoning: "Retrying a declined card.", outcome: { error: "card_declined" }, status: "failed" };
    case "issue_refund":
      return { action_type: "issue_refund", tool_name: "issue_refund", inputs: { amount_usd: 120 + i }, reasoning: "Duplicate charge refund.", outcome: { refund_id: `rf_${i}`, ok: true }, status: "completed" };
    case "llm_completion":
      return { action_type: "llm_completion", tool_name: null, inputs: { model: "gpt-4o-mini" }, reasoning: "Summarized the latest research thread.", outcome: { tokens: 480 }, status: "completed" };
    default:
      return { action_type: action, tool_name: action, inputs: {}, reasoning: "n/a", outcome: {}, status: "completed" };
  }
}

for (const agent of AGENTS) {
  const session = `${agent.id}-${STAMP}`;
  const t = track({}, { agentId: agent.id, sessionId: session, authority: agent.authority, endpoint: ENDPOINT, apiKey: SECRET });
  for (let i = 0; i < agent.actions.length; i++) {
    await t.record(makeEvent(agent.actions[i], i));
  }
  const res = await t.flush(8000);
  console.log(`seeded ${agent.id}: ${agent.actions.length} events →`, res);
  t.close();
}
console.log("done — seeded", AGENTS.length, "agents");

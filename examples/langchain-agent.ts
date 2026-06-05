/**
 * DEMO — LangChain agent (callbacks / hooks).
 *
 * Proves the LangChain adapter end-to-end WITHOUT requiring an API key or the
 * real langchain package: we stand up a mock runnable shaped like a LangChain
 * Runnable (`invoke` + `lc_namespace`) so `track()` auto-detects the "langchain"
 * adapter and hands back a CallbackHandler. We then drive that handler exactly
 * the way LangChain would during `chain.invoke(input, { callbacks })`, firing
 * handleToolStart / handleToolEnd / handleToolError with correlated runIds.
 *
 * The SAME pipeline (schema → integrity chain → transport → API → console) that
 * the OpenAI demo uses is exercised here — only the adapter differs.
 *
 * Run:  pnpm demo:langchain   (with the web app running on :3000)
 */

import { track, type LangChainTracker } from "@accountability/core";
import { ENDPOINT, SECRET, banner, logEvent, done, newSessionId } from "./shared.js";

// A minimal object with the markers LangChain runnables carry.
const mockRunnable = {
  lc_namespace: ["langchain", "agents"],
  async invoke(_input: unknown, _opts: { callbacks?: unknown[] }) {
    return { output: "done" };
  },
};

function runId(): string {
  return crypto.randomUUID();
}

async function main() {
  banner("LangChain demo agent — Billing Automation");

  const sessionId = newSessionId("langchain-billing");

  const tracked = track(mockRunnable, {
    agentId: "billing-agent-langchain",
    sessionId,
    authority: "service:billing-bot@acme.com",
    endpoint: ENDPOINT,
    secret: SECRET,
    accountId: "default",
  });
  console.log(`  adapter selected: ${tracked.adapter}\n`);

  const { handler } = tracked.instrumented as LangChainTracker;

  // Simulate the lifecycle callbacks LangChain emits as tools run. In a real app
  // you'd just pass `tracked.instrumented.callbacks` to `chain.invoke(...)`.
  async function runTool(
    name: string,
    input: Record<string, unknown>,
    run: () => Promise<Record<string, unknown>> | never,
  ) {
    const id = runId();
    logEvent(name, input);
    await handler.handleToolStart?.({ name }, JSON.stringify(input), id);
    try {
      const output = await run();
      await handler.handleToolEnd?.(JSON.stringify(output), id);
    } catch (err) {
      await handler.handleToolError?.(err, id);
      logEvent(`${name} FAILED`, { error: String(err) });
    }
  }

  await runTool(
    "send_customer_email",
    { to: "dev@globex.com", subject: "Invoice #4471 paid", template: "receipt" },
    async () => ({ delivered: true, provider: "postmark" }),
  );

  await runTool(
    "issue_refund",
    { customer: "cus_globex_12", amount_usd: 4200, reason: "service_outage_sla" },
    async () => ({ refund_id: "re_lc_8841", amount_usd: 4200, status: "succeeded" }),
  );

  await runTool(
    "update_records",
    { table: "subscriptions", filter: { plan: "legacy" }, count: 312 },
    async () => ({ updated: 312, table: "subscriptions" }),
  );

  await runTool(
    "retry_payment",
    { customer: "cus_globex_77", invoice: "in_2210", amount_usd: 540 },
    async () => {
      throw new Error("gateway_timeout: processor unreachable");
    },
  );

  const { delivered } = await tracked.flush();
  tracked.close();
  done(sessionId, delivered);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

/*
 * support-agent — answers a couple of customer questions with real LLM calls,
 * then issues refunds. One refund is mid-size and trips "Mid refunds need
 * approval" (require_approval), so the run shows a held action alongside
 * completed ones.
 */

import { gatewayChat, makeTracker, newSession, seedFromHead, sleep, think } from "../lib/warg.js";
import { type Agent, type AgentResult, callTool, newResult } from "./types.js";

const NAME = "support-agent";

async function run(): Promise<AgentResult> {
  const session = newSession("support");
  const t = makeTracker(NAME, session, "acme:support");
  await t.policyEngine?.refresh().catch(() => {});
  const result = newResult(NAME, session);

  // SDK compensation executor: when the console undoes an issue_refund, warg
  // queues the inverse ("charge") and this handler executes it in-process.
  let compensationsExecuted = 0;
  t.registerCompensation("charge", async (ctx) => {
    compensationsExecuted += 1;
    const inputs = ctx.compensation.inputs as { customer?: string; amount_usd?: number };
    console.log(
      `    [compensation] re-charging ${inputs.customer ?? "customer"} $${inputs.amount_usd ?? "?"} (${ctx.idempotency_key})`,
    );
    return {
      executed: true,
      outcome: { charge_id: `ch_${Math.random().toString(36).slice(2, 8)}`, recharged: true },
    };
  });

  const questions = [
    "A customer was charged twice for order #4821. Draft a short, friendly reply.",
    "In two sentences, summarize a fair refund policy for a duplicate charge.",
  ];
  for (const q of questions) {
    const r = await gatewayChat(
      [
        { role: "system", content: "You are a concise customer support agent." },
        { role: "user", content: q },
      ],
      { agentId: NAME, sessionId: session, maxTokens: 120 },
    );
    if (r.status === "completed") result.llmCalls += 1;
    await think();
  }

  // Continue the same session/chain the gateway just wrote the LLM events into.
  await seedFromHead(t, session, result.llmCalls);

  const sendEmail = t.wrap(
    async (a: { to: string; subject: string }) => ({ delivered: true, ...a }),
    {
      tool_name: "send_email",
      action_type: "send_email",
      mapInputs: (a) => a as unknown as Record<string, unknown>,
      reasoning: () => "Replying to the customer about their duplicate charge.",
    },
  );
  await callTool(sendEmail, [{ to: "customer@example.com", subject: "Your refund is on the way" }], result);

  const issueRefund = t.wrap(
    async (a: { customer: string; amount_usd: number; order: string }) => ({
      refund_id: `rf_${Math.random().toString(36).slice(2, 8)}`,
      ok: true,
      ...a,
    }),
    {
      tool_name: "issue_refund",
      action_type: "issue_refund",
      mapInputs: (a) => a as unknown as Record<string, unknown>,
      reasoning: (a) => `Refund for order ${a.order}.`,
    },
  );

  const refunds = [
    { customer: "cus_a1", amount_usd: 85, order: "#4821" },
    { customer: "cus_b2", amount_usd: 1500, order: "#4822" }, // trips require_approval
    { customer: "cus_c3", amount_usd: 240, order: "#4823" },
  ];
  for (const rf of refunds) {
    const verdict = await callTool(issueRefund, [rf], result);
    console.log(`    refund $${rf.amount_usd} → ${verdict}`);
    await think();
  }

  await t.flush(10000);

  // Optionally stay alive so the console's undo can reach this runtime.
  // WARG_COMPENSATION_LISTEN_MS=120000 keeps the poller up for 2 minutes.
  const listenMs = Number(process.env.WARG_COMPENSATION_LISTEN_MS ?? 0);
  if (listenMs > 0) {
    console.log(
      `    listening for compensation jobs for ${Math.round(listenMs / 1000)}s ` +
        "(undo an issue_refund from the console now)",
    );
    await sleep(listenMs);
    console.log(`    compensations executed: ${compensationsExecuted}`);
  }

  t.close();
  return result;
}

export const supportAgent: Agent = {
  name: NAME,
  description: "Answers customer questions, then issues refunds (one needs approval).",
  run,
};

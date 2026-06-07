/*
 * ops-agent — a mix of benign operational actions: a couple of notification
 * emails and a bulk record update, with one LLM call to draft the notice. None
 * of these should be blocked; the run shows steady, healthy activity.
 */

import { gatewayChat, makeTracker, newSession, seedFromHead, sleep } from "../lib/warg.js";
import { type Agent, type AgentResult, callTool, newResult } from "./types.js";

const NAME = "ops-agent";

async function run(): Promise<AgentResult> {
  const session = newSession("ops");
  const t = makeTracker(NAME, session, "acme:ops");
  await t.policyEngine?.refresh().catch(() => {});
  const result = newResult(NAME, session);

  const draft = await gatewayChat(
    [
      { role: "system", content: "You draft a one-line maintenance notice." },
      { role: "user", content: "We're migrating the billing database tonight at 2am UTC." },
    ],
    { agentId: NAME, sessionId: session, maxTokens: 80 },
  );
  if (draft.status === "completed") result.llmCalls += 1;
  await seedFromHead(t, session, result.llmCalls);

  const sendEmail = t.wrap(
    async (a: { to: string; subject: string }) => ({ delivered: true, ...a }),
    {
      tool_name: "send_email",
      action_type: "send_email",
      mapInputs: (a) => a as unknown as Record<string, unknown>,
      reasoning: () => "Sending the scheduled maintenance notice.",
    },
  );
  const bulkUpdate = t.wrap(
    async (a: { table: string; count: number }) => ({ updated: a.count, ...a }),
    {
      tool_name: "bulk_update",
      action_type: "update_record",
      mapInputs: (a) => a as unknown as Record<string, unknown>,
      reasoning: () => "Routine nightly migration batch.",
    },
  );

  await callTool(sendEmail, [{ to: "status@example.com", subject: "Scheduled maintenance tonight" }], result);
  await sleep(120);
  await callTool(sendEmail, [{ to: "oncall@example.com", subject: "Heads up: billing migration" }], result);
  await sleep(120);
  await callTool(bulkUpdate, [{ table: "subscriptions", count: 42 }], result);

  await t.flush(10000);
  t.close();
  return result;
}

export const opsAgent: Agent = {
  name: NAME,
  description: "Mixed benign ops: notices + bulk update.",
  run,
};

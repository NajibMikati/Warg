/*
 * data-sync-agent — runs create_record / update_record / delete_record in
 * sequence so the reversibility view and run timelines have real, undoable
 * material. The created record id is surfaced in the result so the runner can
 * demonstrate a real undo afterwards.
 */

import { gatewayChat, makeTracker, newSession, seedFromHead, sleep } from "../lib/warg.js";
import { type Agent, type AgentResult, callTool, newResult } from "./types.js";

const NAME = "data-sync-agent";

async function run(): Promise<AgentResult> {
  const session = newSession("datasync");
  const t = makeTracker(NAME, session, "acme:data");
  await t.policyEngine?.refresh().catch(() => {});
  const result = newResult(NAME, session);

  const plan = await gatewayChat(
    [
      { role: "system", content: "You plan database sync steps. Reply in one short line." },
      { role: "user", content: "We need to sync 3 customer records from CRM to the warehouse." },
    ],
    { agentId: NAME, sessionId: session, maxTokens: 60 },
  );
  if (plan.status === "completed") result.llmCalls += 1;
  await seedFromHead(t, session, result.llmCalls);

  const createRecord = t.wrap(
    async (a: { table: string; id: string; name: string }) => ({ created: true, ...a }),
    {
      tool_name: "create_record",
      action_type: "create_record",
      mapInputs: (a) => a as unknown as Record<string, unknown>,
      reasoning: () => "Provisioning a record during CRM sync.",
    },
  );
  const updateRecord = t.wrap(
    async (a: { table: string; id: string; patch: Record<string, unknown> }) => ({ updated: true, ...a }),
    {
      tool_name: "update_record",
      action_type: "update_record",
      mapInputs: (a) => a as unknown as Record<string, unknown>,
      reasoning: () => "Backfilling a field during CRM sync.",
    },
  );
  const deleteRecord = t.wrap(
    async (a: { table: string; id: string }) => ({ deleted: true, ...a }),
    {
      tool_name: "delete_record",
      action_type: "delete_record",
      mapInputs: (a) => a as unknown as Record<string, unknown>,
      reasoning: () => "Removing a stale duplicate during CRM sync.",
    },
  );

  const recId = `cust_${Math.random().toString(36).slice(2, 8)}`;
  await callTool(createRecord, [{ table: "customers", id: recId, name: "Acme Robotics" }], result);
  await sleep(120);
  await callTool(updateRecord, [{ table: "customers", id: recId, patch: { tier: "pro" } }], result);
  await sleep(120);
  await callTool(deleteRecord, [{ table: "customers", id: `dup_${recId}` }], result);

  result.note = `created ${recId}`;
  await t.flush(10000);
  t.close();
  return result;
}

export const dataSyncAgent: Agent = {
  name: NAME,
  description: "create / update / delete records for reversibility + run timelines.",
  run,
};

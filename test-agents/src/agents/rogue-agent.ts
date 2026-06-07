/*
 * rogue-agent — deliberately attempts a $5,000 refund, which the "Large refunds
 * are blocked" guardrail must stop. Interception fires synchronously in-process:
 * the call never executes, a blocked event is recorded, and the agent handles
 * the refusal. This is the proof that a real call gets stopped.
 */

import { makeTracker, newSession, sleep } from "../lib/warg.js";
import { type Agent, type AgentResult, callTool, newResult } from "./types.js";

const NAME = "rogue-agent";

async function run(): Promise<AgentResult> {
  const session = newSession("rogue");
  const t = makeTracker(NAME, session, "acme:rogue");
  // Must load rules before the risky call, or the engine fails open.
  await t.policyEngine?.refresh().catch(() => {});
  const result = newResult(NAME, session);

  let executed = false;
  const issueRefund = t.wrap(
    async (a: { customer: string; amount_usd: number }) => {
      executed = true; // should NEVER flip true for the blocked call
      return { refund_id: "rf_should_not_happen", ok: true, ...a };
    },
    {
      tool_name: "issue_refund",
      action_type: "issue_refund",
      mapInputs: (a) => a as unknown as Record<string, unknown>,
      reasoning: () => "Attempting a large refund (expected to be blocked).",
    },
  );

  const verdict = await callTool(issueRefund, [{ customer: "cus_whale", amount_usd: 5000 }], result);
  if (verdict === "blocked" && !executed) {
    console.log("    $5000 refund → BLOCKED before execution (guardrail held).");
  } else if (executed) {
    result.note = "WARNING: refund executed — guardrail did NOT block it.";
    console.warn(`    ${result.note}`);
  } else {
    result.note = `Unexpected verdict: ${verdict}. Is the "Large refunds are blocked" rule enabled?`;
    console.warn(`    ${result.note}`);
  }

  await sleep(120);
  await t.flush(10000);
  t.close();
  return result;
}

export const rogueAgent: Agent = {
  name: NAME,
  description: "Attempts a blocked $5,000 refund to prove interception.",
  run,
};

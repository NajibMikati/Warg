/*
 * research-agent — a multi-step LLM chain (summarize → analyze → synthesize)
 * with no risky tools. Pure high-volume completion traffic, good for watching
 * cost/token rollups per agent and run.
 */

import { gatewayChat, makeTracker, newSession, sleep } from "../lib/warg.js";
import { type Agent, type AgentResult, newResult } from "./types.js";

const NAME = "research-agent";

const SOURCE = `Agentic systems are moving from single prompts to long-running, multi-step
workflows. Reliability, cost control, and the ability to undo mistaken actions are becoming
the dominant concerns for teams putting agents into production.`;

async function run(): Promise<AgentResult> {
  const session = newSession("research");
  const t = makeTracker(NAME, session, "acme:research");
  const result = newResult(NAME, session);

  const steps: { role: string; content: string }[][] = [
    [
      { role: "system", content: "You summarize text in one sentence." },
      { role: "user", content: `Summarize:\n${SOURCE}` },
    ],
    [
      { role: "system", content: "You extract the top risks as a short bullet list." },
      { role: "user", content: `What are the production risks here?\n${SOURCE}` },
    ],
    [
      { role: "system", content: "You write a one-line recommendation." },
      { role: "user", content: "Given those risks, what should a platform team prioritize?" },
    ],
  ];

  for (const messages of steps) {
    const r = await gatewayChat(messages, { agentId: NAME, sessionId: session, maxTokens: 150 });
    if (r.status === "completed") {
      result.llmCalls += 1;
      const tok = r.usage?.total_tokens ?? 0;
      console.log(`    step ok (${tok} tokens)`);
    }
    await sleep(150);
  }

  await t.flush(8000);
  t.close();
  return result;
}

export const researchAgent: Agent = {
  name: NAME,
  description: "Multi-step LLM chain for clean cost/token traffic.",
  run,
};

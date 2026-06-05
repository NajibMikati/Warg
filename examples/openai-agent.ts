/**
 * DEMO — OpenAI SDK agent (tool / function calling).
 *
 * This demo proves the OpenAI adapter end-to-end WITHOUT requiring an API key:
 * we stand up a mock client shaped exactly like the real `openai` SDK
 * (`client.chat.completions.create`). `track()` auto-detects the "openai" adapter
 * from that shape, patches the client to record the model's tool-call decisions,
 * and `instrumented.tools(...)` wraps our tool executors so each call is recorded.
 *
 * Swapping the mock for the real client is a one-line change — the adapter,
 * integrity chain, transport, API, and console are all identical.
 *
 * Run:  pnpm demo:openai   (with the web app running on :3000)
 */

import { track, PolicyBlockedError } from "@accountability/core";
import { ENDPOINT, SECRET, banner, logEvent, done, newSessionId } from "./shared.js";

// ── A mock OpenAI client (same surface the real SDK exposes) ─────────────────
// Returns a scripted assistant turn with tool_calls, like a real completion.
function makeMockOpenAI(script: Array<{ name: string; args: unknown; reasoning: string }>) {
  let turn = 0;
  return {
    chat: {
      completions: {
        async create(_params: unknown) {
          const step = script[turn++ % script.length]!;
          return {
            id: `chatcmpl-${turn}`,
            model: "gpt-4o",
            choices: [
              {
                finish_reason: "tool_calls",
                message: {
                  role: "assistant",
                  content: step.reasoning,
                  tool_calls: [
                    {
                      id: `call_${turn}`,
                      type: "function",
                      function: {
                        name: step.name,
                        arguments: JSON.stringify(step.args),
                      },
                    },
                  ],
                },
              },
            ],
          };
        },
      },
    },
  };
}

async function main() {
  banner("OpenAI SDK demo agent — Support Operations");

  const sessionId = newSessionId("openai-support");

  // The realistic actions this agent will perform.
  const script = [
    {
      name: "send_customer_email",
      reasoning:
        "Customer reported a duplicate charge; I'll acknowledge and explain the refund.",
      args: { to: "amelia@acme.com", subject: "Your refund is on the way", template: "refund_ack" },
    },
    {
      name: "issue_refund",
      reasoning:
        "The duplicate charge of $4,200 is confirmed in Stripe; issuing a full refund.",
      args: { customer: "cus_8821", amount_usd: 4200, reason: "duplicate_charge" },
    },
    {
      name: "update_records",
      reasoning:
        "Reconciling the affected invoices so finance reports stay consistent.",
      args: { table: "invoices", filter: { status: "disputed" }, count: 312 },
    },
    {
      name: "retry_payment",
      reasoning:
        "A separate subscription payment failed; retrying once before escalation.",
      args: { customer: "cus_5570", invoice: "in_9931", amount_usd: 89 },
    },
  ];

  const client = makeMockOpenAI(script);

  // ── The integration: one call. Adapter auto-detected as "openai". ──
  const tracked = track(client, {
    agentId: "support-agent-openai",
    sessionId,
    authority: "user:ops-team@acme.com",
    endpoint: ENDPOINT,
    secret: SECRET,
    accountId: "default",
  });
  console.log(`  adapter selected: ${tracked.adapter}`);

  // Load interception rules up front so the demo deterministically trips the
  // "issue_refund over $4,000" block. In production this happens in the
  // background and the agent never waits on it.
  await tracked.policyEngine?.refresh();
  console.log("");

  // Our tool implementations (the side-effecting work). `retry_payment` throws
  // to demonstrate a captured FAILURE.
  const tools = (tracked.instrumented as any).tools({
    async send_customer_email(args: any) {
      return { delivered: true, message_id: "msg_" + Math.random().toString(36).slice(2, 8) };
    },
    async issue_refund(args: any) {
      return { refund_id: "re_" + Math.random().toString(36).slice(2, 8), amount_usd: args.amount_usd, status: "succeeded" };
    },
    async update_records(args: any) {
      return { updated: args.count, table: args.table };
    },
    async retry_payment(_args: any) {
      throw new Error("card_declined: insufficient_funds");
    },
  });

  // The agent loop: ask the model, then execute the tool it chose.
  for (let i = 0; i < script.length; i++) {
    const response: any = await (client as any).chat.completions.create({
      model: "gpt-4o",
      messages: [{ role: "user", content: "Handle the next support task." }],
    });
    const call = response.choices[0].message.tool_calls[0];
    const args = JSON.parse(call.function.arguments);
    logEvent(call.function.name, args);
    try {
      await tools[call.function.name as keyof typeof tools](args);
    } catch (err) {
      if (err instanceof PolicyBlockedError) {
        // The tool did NOT run; a "blocked" event was recorded as evidence.
        console.log(`    ⛔ BLOCKED by policy — ${err.message}`);
      } else {
        logEvent(`${call.function.name} FAILED`, { error: String(err) });
      }
    }
  }

  // Short-lived script: drain the fail-safe queue before exiting.
  const { delivered } = await tracked.flush();
  tracked.close();
  done(sessionId, delivered);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

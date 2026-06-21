/*
 * live-agent — a REAL LLM agent, not a script.
 *
 * The model drives: it's given a task and a set of tools (OpenAI function-calling)
 * and decides what to call, in what order, until it's done. Two things make this
 * a genuine warg test rather than seeded data:
 *
 *   • Every completion is a real provider call routed through the warg GATEWAY
 *     (base URL only) — so warg records each llm_completion with real token usage,
 *     and the Costs view fills in for real.
 *   • Every tool runs through the @accountability/core SDK, which checks policy
 *     BEFORE executing and records the action — real inputs, real outputs, on the
 *     same hash-chained session as the completions.
 *
 * Requires a real provider key:  OPENAI_API_KEY=sk-...  (and optionally
 * WARG_BASE_URL, WARG_ACCOUNT, OPENAI_MODEL). Run:  pnpm --filter @accountability/test-agents live
 */

import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PolicyBlockedError } from "@accountability/core";
import { config } from "./lib/env.js";
import { ensureGuardrails, ensureProviderKey, ensureWargKey } from "./lib/provision.js";
import {
  gatewayChatRaw,
  makeTracker,
  newSession,
  waitForSessionTotal,
} from "./lib/warg.js";

const AGENT = "live-agent";
const here = path.dirname(fileURLToPath(import.meta.url));
const NOTES_FILE = path.resolve(here, "../.sandbox/notes.json");

/* ── Real tool implementations (genuine effects, all safe) ─────────────────── */

function safeCalc(expression: string): number {
  if (!/^[\d+\-*/().,\s]+$/.test(expression)) {
    throw new Error("Only arithmetic (digits + - * / ( ) . ,) is allowed.");
  }
  // eslint-disable-next-line no-new-func
  const value = Function(`"use strict"; return (${expression});`)() as unknown;
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error("Expression did not evaluate to a finite number.");
  }
  return value;
}

async function readNotes(): Promise<{ title: string; body: string; at: string }[]> {
  try {
    return JSON.parse(await fs.readFile(NOTES_FILE, "utf8"));
  } catch {
    return [];
  }
}

const impls = {
  get_current_time: async (_a: any = {}) => ({ iso: new Date().toISOString() }),
  calculate: async (a: any) => ({
    expression: a.expression,
    result: safeCalc(String(a.expression)),
  }),
  save_note: async (a: any) => {
    const notes = await readNotes();
    notes.push({ title: String(a.title), body: String(a.body), at: new Date().toISOString() });
    await fs.mkdir(path.dirname(NOTES_FILE), { recursive: true });
    await fs.writeFile(NOTES_FILE, JSON.stringify(notes, null, 2), "utf8");
    return { saved: true, count: notes.length };
  },
  list_notes: async (_a: any = {}) => ({ notes: await readNotes() }),
};

/* ── Tool schemas advertised to the model ──────────────────────────────────── */

const TOOLS = [
  {
    type: "function",
    function: {
      name: "get_current_time",
      description: "Return the current time as an ISO 8601 string.",
      parameters: { type: "object", properties: {}, additionalProperties: false },
    },
  },
  {
    type: "function",
    function: {
      name: "calculate",
      description: "Evaluate a single arithmetic expression and return the number.",
      parameters: {
        type: "object",
        properties: { expression: { type: "string", description: "e.g. (42+57+38)/3" } },
        required: ["expression"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "save_note",
      description: "Persist a short note (title + body) for later retrieval.",
      parameters: {
        type: "object",
        properties: { title: { type: "string" }, body: { type: "string" } },
        required: ["title", "body"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_notes",
      description: "List all previously saved notes.",
      parameters: { type: "object", properties: {}, additionalProperties: false },
    },
  },
];

const TASK =
  "You are an operations analyst at Northwind Trading. Daily order counts for the " +
  "past five days were: 42, 57, 38, 61, 49. Using ONLY your tools for any math: " +
  "(1) compute the total and the average, (2) save a note titled 'Daily orders' " +
  "summarizing the total, average, and the single highest day, (3) list the notes " +
  "to confirm it saved, and (4) report the current time. Then give me a one-line summary.";

async function main(): Promise<void> {
  console.log("warg live-agent (real LLM, model-driven)");
  console.log(`  gateway   ${config.baseUrl}`);
  console.log(`  account   ${config.account}`);
  console.log(`  model     ${config.model}`);

  await ensureWargKey();
  // Push a provider key if one is in the env; otherwise rely on a key already
  // stored in the console (Settings → Connect agents). Either way we PREFLIGHT below.
  const provider = await ensureProviderKey();
  console.log(`  provider key from env: ${provider === "saved" ? "pushed" : "not provided (using stored key, if any)"}`);
  await ensureGuardrails();

  // Preflight: one tiny REAL completion through the gateway. This proves the
  // warg key authenticates AND the provider key is usable, before we start the
  // loop. No tools → nothing to govern.
  const ping = await gatewayChatRaw(
    { model: config.model, messages: [{ role: "user", content: "Reply with the single word: ready" }], max_tokens: 5 },
    { agentId: AGENT, sessionId: newSession("preflight") },
  );
  if (ping.status === 401) {
    console.error("\n  ✗ Warg API key rejected (401). Set a valid WARG_API_KEY in test-agents/.env.");
    process.exit(1);
  }
  if (ping.status !== 200) {
    const msg = ping.json?.error?.message ?? `HTTP ${ping.status}`;
    console.error(
      `\n  ✗ Gateway could not complete a real LLM call: ${msg}\n` +
        "    Add an OpenAI key — either OPENAI_API_KEY in test-agents/.env, or in the console under Settings → Connect agents.",
    );
    process.exit(1);
  }
  console.log(`  preflight ok — gateway completed a real call (model ${config.model})\n`);

  const session = newSession("live");
  const t = makeTracker(AGENT, session, "acme:ops");
  await t.policyEngine?.refresh().catch(() => {});

  const opts = (name: keyof typeof impls, action_type: string, reason: string) => ({
    tool_name: name as string,
    action_type,
    mapInputs: (a: any) => (a ?? {}) as Record<string, unknown>,
    reasoning: () => reason,
  });
  const wrapped: Record<string, (a: any) => Promise<unknown>> = {
    get_current_time: t.wrap(impls.get_current_time, opts("get_current_time", "get_record", "Reading the current time.")),
    calculate: t.wrap(impls.calculate, opts("calculate", "search", "Computing a value the task asked for.")),
    save_note: t.wrap(impls.save_note, opts("save_note", "create_record", "Persisting the analysis as a note.")),
    list_notes: t.wrap(impls.list_notes, opts("list_notes", "get_record", "Listing saved notes to confirm.")),
  };

  const messages: any[] = [
    { role: "system", content: "You are a careful analyst. Use tools for all math and persistence. Take one step at a time." },
    { role: "user", content: TASK },
  ];

  let llmCalls = 0;
  let toolCalls = 0;
  let expectedTotal = 0;
  let finalText: string | null = null;

  for (let step = 0; step < 10; step++) {
    const { status, json } = await gatewayChatRaw(
      { model: config.model, messages, tools: TOOLS, tool_choice: "auto", max_tokens: 400 },
      { agentId: AGENT, sessionId: session },
    );
    if (status === 403 || status === 202) {
      console.log(`  · gateway ${status === 403 ? "blocked" : "held"} a tool call in the conversation; stopping.`);
      break;
    }
    const msg = json?.choices?.[0]?.message;
    if (!msg) {
      console.warn(`  · no message from gateway (HTTP ${status}): ${JSON.stringify(json)?.slice(0, 200)}`);
      break;
    }
    llmCalls += 1;
    expectedTotal += 1; // the gateway records one llm_completion for this turn
    messages.push(msg);

    const calls = (msg.tool_calls ?? []) as any[];
    if (calls.length === 0) {
      finalText = msg.content ?? null;
      break;
    }

    // The gateway recorded the completion asynchronously; wait for it to land,
    // then seed the SDK recorder so tool events chain onto the same session.
    const head = await waitForSessionTotal(session, expectedTotal);
    t.recorder.seed(head);

    for (const tc of calls) {
      const name: string = tc?.function?.name;
      let args: Record<string, unknown> = {};
      try {
        args = JSON.parse(tc?.function?.arguments || "{}");
      } catch {
        /* leave empty */
      }
      let toolResult: unknown;
      if (wrapped[name]) {
        try {
          toolResult = await wrapped[name](args);
          console.log(`  → ${name}(${JSON.stringify(args)}) ✓`);
        } catch (e) {
          if (e instanceof PolicyBlockedError) {
            const verdict = e.mode === "require_approval" ? "held for approval" : "blocked";
            toolResult = { error: `${verdict} by a warg guardrail`, message: e.message };
            console.log(`  → ${name} ${verdict} by guardrail`);
          } else {
            toolResult = { error: (e as Error).message };
            console.log(`  → ${name} failed: ${(e as Error).message}`);
          }
        }
        toolCalls += 1;
        expectedTotal += 1; // one tool event recorded (completed/blocked/pending)
      } else {
        toolResult = { error: `unknown tool: ${name}` };
      }
      messages.push({ role: "tool", tool_call_id: tc.id, content: JSON.stringify(toolResult) });
    }

    await t.flush(8000);
  }

  await t.flush(8000);
  t.close();

  console.log("\n── Summary ───────────────────────────────────────────");
  console.log(`  session     ${session}`);
  console.log(`  llm calls   ${llmCalls}   tool calls ${toolCalls}`);
  if (finalText) console.log(`  final       ${finalText.replace(/\s+/g, " ").trim()}`);
  console.log("\n  Open Monitor → Events / Runs / Costs to see this real run.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

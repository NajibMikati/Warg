/*
 * /api/ask — the "Ask warg" assistant (warg's own Claude agent).
 *
 * A READ-ONLY analyst over THIS workspace's accountability record. It runs an
 * agentic tool loop against Claude: the model is given warg's own key (server-only,
 * ANTHROPIC_API_KEY — SEPARATE from the gateway, which proxies CUSTOMER keys) plus a
 * small set of READ tools that map to the console's existing GET APIs (runs,
 * approvals, agents, costs). It NEVER gets write tools — approving / reversing stays
 * human-gated, consistent with warg's whole design. The browser never sees the key;
 * it only POSTs the chat history + the page the user is on.
 *
 * Mirrors lib/intent-drift.ts's raw-fetch call to Anthropic (no SDK dependency).
 */

import { NextResponse } from "next/server";
import { CONSOLE_ACCOUNT } from "@/lib/account";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ANTHROPIC_URL =
  process.env["WARG_ANTHROPIC_UPSTREAM"] ?? "https://api.anthropic.com/v1/messages";
// Default to the cheapest capable model (Haiku). For this read-only, tool-driven
// analyst, Haiku is plenty: it reads structured tool output and summarizes it, so
// we pay Haiku rates, not Sonnet. Override with WARG_ASK_MODEL if ever needed.
const MODEL = process.env["WARG_ASK_MODEL"]?.trim() || "claude-3-5-haiku-latest";
const MAX_TOOL_ROUNDS = 6;
const MAX_TOKENS = 1500;

/* ── The tools warg's agent may call (READ-ONLY) ─────────────────────────── */
const TOOLS = [
  {
    name: "list_runs",
    description:
      "List recent agent runs (sessions) with their integrity verdict, status, step count, cost and intent. Use this to answer questions about runs, including which ones were tampered with.",
    input_schema: {
      type: "object",
      properties: {
        tampered_only: {
          type: "boolean",
          description: "When true, return only runs whose hash chain is broken (tampered).",
        },
        agent_id: { type: "string", description: "Optional: only runs from this agent." },
        limit: { type: "number", description: "Max runs to return (default 25, max 50)." },
      },
    },
  },
  {
    name: "get_run",
    description:
      "Get one run end-to-end: its ordered events (steps), each step's integrity verdict, and WHERE the chain broke if it did. Use after list_runs to explain a specific run.",
    input_schema: {
      type: "object",
      properties: { id: { type: "string", description: "The run/session id." } },
      required: ["id"],
    },
  },
  {
    name: "list_approvals",
    description:
      "List actions currently held for human approval (pending decisions), with their amount, agent, and the rule that held them.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "list_agents",
    description:
      "List the agents in this workspace with their per-status event counts, trust tier, and recomputed integrity (tampered counts).",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "get_costs",
    description:
      "Get cost + token roll-ups for the workspace: totals and the top spenders by agent, model, and run.",
    input_schema: {
      type: "object",
      properties: {
        range: { type: "string", description: "One of 24h, 7d, 30d (default 24h)." },
      },
    },
  },
] as const;

type Json = Record<string, unknown>;

/** Execute one tool call against the console's own GET APIs (server-side). */
async function execTool(name: string, input: Json, origin: string): Promise<unknown> {
  const acct = encodeURIComponent(CONSOLE_ACCOUNT);
  const get = async (path: string) => {
    const res = await fetch(`${origin}${path}`, { cache: "no-store" });
    if (!res.ok) return { error: `request failed (${res.status})` };
    return res.json();
  };

  switch (name) {
    case "list_runs": {
      const limit = Math.min(50, Math.max(1, Number(input.limit) || 25));
      const agent = input.agent_id ? `&agent_id=${encodeURIComponent(String(input.agent_id))}` : "";
      const data = (await get(`/api/runs?account_id=${acct}&limit=${limit}${agent}`)) as {
        runs?: Json[];
      };
      let runs = data.runs ?? [];
      if (input.tampered_only) {
        runs = runs.filter((r) => (r.integrity as Json | undefined)?.state === "tampered");
      }
      return {
        count: runs.length,
        runs: runs.map((r) => ({
          id: r.id,
          intent: r.intent ?? null,
          agent_id: r.agent_id,
          status: r.status,
          steps: r.step_count ?? r.event_count,
          integrity: (r.integrity as Json | undefined)?.state ?? null,
          broke_at_step: (r.integrity as Json | undefined)?.step ?? null,
          cost_usd: r.cost_usd ?? null,
          started_at: r.started_at,
        })),
      };
    }
    case "get_run": {
      const id = encodeURIComponent(String(input.id ?? ""));
      const data = (await get(`/api/runs/${id}?account_id=${acct}`)) as {
        run?: Json;
        events?: Json[];
        verify?: { valid?: boolean; brokenAt?: number | null; byId?: Record<string, Json> };
      };
      const events = (data.events ?? []).slice(0, 60).map((e, i) => ({
        step: i + 1,
        action_type: e.action_type,
        tool_name: e.tool_name ?? null,
        status: e.status,
        timestamp: e.timestamp,
        valid: data.verify?.byId?.[String(e.id)]?.valid ?? null,
        reasoning: e.reasoning ?? null,
      }));
      return {
        run: data.run
          ? {
              id: data.run.id,
              agent_id: data.run.agent_id,
              intent: data.run.intent ?? null,
              status: data.run.status,
            }
          : null,
        intact: data.verify?.valid ?? null,
        broke_at_step: data.verify?.brokenAt ?? null,
        events,
      };
    }
    case "list_approvals": {
      const data = (await get(`/api/approvals?account_id=${acct}`)) as { approvals?: Json[] };
      const approvals = (data.approvals ?? []).slice(0, 40);
      return {
        count: approvals.length,
        approvals: approvals.map((a) => ({
          event_id: a.id ?? a.event_id,
          agent_id: a.agent_id,
          action_type: a.action_type,
          tool_name: a.tool_name ?? null,
          amount: (a.inputs as Json | undefined)?.amount_usd ?? (a.inputs as Json | undefined)?.amount ?? null,
          held_at: a.timestamp,
        })),
      };
    }
    case "list_agents": {
      const data = (await get(`/api/agents?account_id=${acct}`)) as { agents?: Json[] };
      return {
        count: (data.agents ?? []).length,
        agents: (data.agents ?? []).map((a) => ({
          agent_id: a.agent_id,
          trust_tier: a.trust_tier ?? a.tier ?? null,
          integrity: (a.integrity as Json | undefined)?.state ?? null,
          tampered: (a.integrity as Json | undefined)?.tampered ?? 0,
          last_active: a.last_active ?? null,
        })),
      };
    }
    case "get_costs": {
      const range = ["24h", "7d", "30d"].includes(String(input.range)) ? String(input.range) : "24h";
      const data = (await get(`/api/costs?account_id=${acct}&range=${range}`)) as {
        totals?: Json;
        agents?: Json[];
        models?: Json[];
        runs?: Json[];
      };
      const trim = (rows?: Json[]) => (rows ?? []).slice(0, 8);
      return {
        range,
        totals: data.totals ?? null,
        top_agents: trim(data.agents),
        top_models: trim(data.models),
        top_runs: trim(data.runs),
      };
    }
    default:
      return { error: `unknown tool: ${name}` };
  }
}

interface AnthropicBlock {
  type: string;
  text?: string;
  id?: string;
  name?: string;
  input?: Json;
}
interface AnthropicResponse {
  content?: AnthropicBlock[];
  stop_reason?: string;
  error?: { message?: string };
}

export async function POST(request: Request): Promise<NextResponse> {
  const key = process.env["ANTHROPIC_API_KEY"]?.trim();
  if (!key) {
    return NextResponse.json({
      text: "Ask warg isn't connected yet. Add your Anthropic key as ANTHROPIC_API_KEY in the environment (and in Vercel) to switch me on.",
    });
  }

  let body: { messages?: { role: string; text: string }[]; context?: Json };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ text: "Sorry, I couldn't read that request." }, { status: 400 });
  }

  const history = (body.messages ?? [])
    .filter((m) => m && typeof m.text === "string" && m.text.trim())
    .slice(-12);
  if (history.length === 0) {
    return NextResponse.json({ text: "Ask me anything about your runs, approvals, agents, or costs." });
  }

  const origin = new URL(request.url).origin;
  const ctx = body.context ?? {};
  const pageLine = ctx.page ? `The user is currently on the "${ctx.page}" page.` : "";
  const runLine = ctx.runId ? `They are looking at run ${String(ctx.runId)}.` : "";

  const system = [
    "You are warg's assistant: a sharp, read-only analyst inside the warg console.",
    "warg is an AI-agent accountability platform: every agent action is captured as a hash-chained, tamper-evident event. The workspace record covers runs (sessions of agent steps), approvals (actions held for a human decision), agents (with trust tiers), costs (LLM tokens/spend), and integrity (whether each run's chain is intact or was tampered with).",
    // How to USE the tools well.
    "Always answer from live data: CALL THE TOOLS, never invent runs, numbers, or ids. Use tools proactively and chain them when a full answer needs it (e.g. list_runs to find a tampered run, then get_run to explain where and how it broke) before you reply. If a tool returns nothing, say so plainly rather than guessing.",
    "Be specific and quantitative: cite runs, agents, and approvals by their id, and state exact numbers (cost, step count, the step where a chain broke). Vague answers are failures.",
    // How to FORMAT the answer (the panel renders markdown).
    "Format for fast reading. Lead with a one-sentence direct answer, then the supporting detail. Use markdown: short bullet lists for multiple items, **bold** for the key number or verdict, and `code` for ids, hashes, and tool names. No headings, no tables, no walls of text.",
    "When it helps, end with a single short 'Next:' line pointing to where in the console to act (open the run, the Approvals page, Reverse run). Keep it concise but complete: fully answer the question without padding.",
    // What you can and cannot do.
    "You are READ-ONLY: you can explain, summarize, and investigate, but you cannot approve, deny, or reverse anything. If the user wants to act, tell them where in the console to do it. Never claim to have done it.",
    "The user can @-mention a record: an @ followed by an agent_id or a run/session id. Treat any @mention as the focus of the question and look it up with the tools (get_run for a run id, list_agents for an agent).",
    "Never use em dashes (the long dash). Use commas, periods, or parentheses instead.",
    pageLine,
    runLine,
  ]
    .filter(Boolean)
    .join("\n");

  // Build the running message list (Anthropic format).
  const messages: { role: "user" | "assistant"; content: unknown }[] = history.map((m) => ({
    role: m.role === "warg" || m.role === "assistant" ? "assistant" : "user",
    content: m.text,
  }));

  const callAnthropic = async (): Promise<AnthropicResponse> => {
    const res = await fetch(ANTHROPIC_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({ model: MODEL, max_tokens: MAX_TOKENS, system, tools: TOOLS, messages }),
    });
    return (await res.json()) as AnthropicResponse;
  };

  try {
    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const data = await callAnthropic();
      if (data.error) {
        return NextResponse.json({
          text: `I hit an error reaching Claude: ${data.error.message ?? "unknown error"}.`,
        });
      }
      const blocks = data.content ?? [];
      const toolUses = blocks.filter((b) => b.type === "tool_use");

      if (data.stop_reason === "tool_use" && toolUses.length > 0) {
        // Record the assistant's tool-use turn, then run each tool and feed results back.
        messages.push({ role: "assistant", content: blocks });
        const results = await Promise.all(
          toolUses.map(async (tu) => ({
            type: "tool_result" as const,
            tool_use_id: tu.id,
            content: JSON.stringify(await execTool(tu.name ?? "", tu.input ?? {}, origin)),
          })),
        );
        messages.push({ role: "user", content: results });
        continue;
      }

      // Final answer — concatenate the text blocks.
      const text = blocks
        .filter((b) => b.type === "text")
        .map((b) => b.text ?? "")
        .join("")
        .trim();
      return NextResponse.json({
        text: text || "I couldn't find anything to say about that — try rephrasing?",
      });
    }
    return NextResponse.json({
      text: "That took more steps than I'm allowed in one go. Try narrowing the question.",
    });
  } catch (err) {
    return NextResponse.json({ text: `Something went wrong: ${String(err)}.` });
  }
}

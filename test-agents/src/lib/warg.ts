/*
 * Thin helpers over the two warg capture paths:
 *   • gatewayChat()  — a REAL LLM completion routed through the warg gateway
 *     (recorded server-side as an llm_completion event with token usage).
 *   • makeTracker()  — the @accountability/core SDK handle for tool actions
 *     (policy-checked in-process, recorded async to /api/events).
 *
 * Both use the same agentId + sessionId so a run groups together in the console.
 */

import { track, type Tracked } from "@accountability/core";
import { config, eventsEndpoint, gatewayChatUrl, gatewayMessagesUrl } from "./env.js";

export interface ChatResult {
  content: string | null;
  usage: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number } | null;
  status: "completed" | "blocked" | "pending" | "error";
}

/** A real chat completion through the gateway. Soft-fails so agents keep running. */
export async function gatewayChat(
  messages: { role: string; content: string }[],
  opts: { agentId: string; sessionId: string; maxTokens?: number },
): Promise<ChatResult> {
  let res: Response;
  try {
    res = await fetch(gatewayChatUrl(), {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${config.wargKey}`,
        "x-warg-agent-id": opts.agentId,
        "x-warg-session-id": opts.sessionId,
      },
      body: JSON.stringify({
        model: config.model,
        messages,
        max_tokens: opts.maxTokens ?? 256,
      }),
    });
  } catch (e) {
    console.warn(`    · LLM call failed to reach gateway: ${(e as Error).message}`);
    return { content: null, usage: null, status: "error" };
  }

  if (res.status === 403) return { content: null, usage: null, status: "blocked" };
  if (res.status === 202) return { content: null, usage: null, status: "pending" };

  const json = (await res.json().catch(() => null)) as any;
  if (!res.ok) {
    const msg = json?.error?.message ?? `HTTP ${res.status}`;
    console.warn(`    · LLM call not completed (${msg}). Tool actions will still run.`);
    return { content: null, usage: null, status: "error" };
  }

  const content = json?.choices?.[0]?.message?.content ?? null;
  return { content, usage: json?.usage ?? null, status: "completed" };
}

/**
 * Raw chat-completions call through the gateway with a full OpenAI body (so it
 * can carry `tools`/`tool_choice` for real function-calling). Returns the parsed
 * provider response unchanged, plus the HTTP status so the caller can react to a
 * gateway block (403) / approval (202) on tool calls embedded in the request.
 */
export async function gatewayChatRaw(
  body: Record<string, unknown>,
  opts: { agentId: string; sessionId: string },
): Promise<{ status: number; json: any }> {
  const res = await fetch(gatewayChatUrl(), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${config.wargKey}`,
      "x-warg-agent-id": opts.agentId,
      "x-warg-session-id": opts.sessionId,
    },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => null)) as any;
  return { status: res.status, json };
}

/**
 * Raw Anthropic Messages call through the warg gateway. Carries the full
 * Anthropic body (model, system, messages, tools, tool_choice) so the model can
 * do real tool-use. Returns the parsed provider response + HTTP status so the
 * caller can react to a gateway block (403) / approval hold (202).
 */
export async function gatewayMessages(
  body: Record<string, unknown>,
  opts: { agentId: string; sessionId: string },
): Promise<{ status: number; json: any }> {
  const res = await fetch(gatewayMessagesUrl(), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": config.wargKey ?? "",
      "anthropic-version": "2023-06-01",
      "x-warg-agent-id": opts.agentId,
      "x-warg-session-id": opts.sessionId,
    },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => null)) as any;
  return { status: res.status, json };
}

/**
 * Wait until at least `minTotal` events for a session have been ingested, then
 * return the current chain head. Used to seed the SDK recorder onto the chain the
 * gateway just extended (async), so interleaved LLM + tool writes don't 409.
 */
export async function waitForSessionTotal(
  session: string,
  minTotal: number,
  timeoutMs = 6000,
): Promise<string | null> {
  const base = `${config.baseUrl}/api/events?account_id=${encodeURIComponent(
    config.account,
  )}&session_id=${encodeURIComponent(session)}&limit=1`;
  const deadline = Date.now() + timeoutMs;
  let head: string | null = null;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    try {
      const res = await fetch(base);
      const json = (await res.json()) as any;
      head = json?.events?.[0]?.hash ?? head;
      if (Number(json?.total ?? 0) >= minTotal || Date.now() > deadline) break;
    } catch {
      if (Date.now() > deadline) break;
    }
    await sleep(150);
  }
  return head;
}

/** Build a tracker for one run. Policies load from the same backend. */
export function makeTracker(agentId: string, sessionId: string, authority: string): Tracked<unknown> {
  return track<unknown>(
    {},
    {
      agentId,
      sessionId,
      authority,
      endpoint: eventsEndpoint(),
      apiKey: config.wargKey ?? undefined,
      accountId: config.account,
    },
  );
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Realistic inter-step "think time". Real agents pause between steps (LLM
 * latency, tool round-trips), so recorded events land seconds apart instead of
 * collapsing onto a single timestamp. Randomized 0.7–3.0s keeps a run organic.
 */
export const think = () => sleep(700 + Math.floor(Math.random() * 2300));

/**
 * Continue an SDK chain after the gateway has recorded the run's LLM events.
 * The gateway seals llm_completion events server-side (async); we wait for the
 * expected number to land, read the session head, and seed the SDK recorder so
 * its tool events link onto the SAME chain (no 409 broken_chain). Sequential
 * phases (all LLM, then all tools) make this race-free.
 */
export async function seedFromHead(
  t: Tracked<unknown>,
  session: string,
  expectedLlm: number,
): Promise<void> {
  const base = `${config.baseUrl}/api/events?account_id=${encodeURIComponent(
    config.account,
  )}&session_id=${encodeURIComponent(session)}`;
  const deadline = Date.now() + 5000;
  let head: string | null = null;
  // Poll until the gateway's events have all been ingested (or timeout).
  // newest-first; events[0].hash is the current chain head.
  // total reflects how many of this session's events have landed.
  // eslint-disable-next-line no-constant-condition
  while (true) {
    try {
      const res = await fetch(`${base}&limit=1`);
      const json = (await res.json()) as any;
      const total = Number(json?.total ?? 0);
      head = json?.events?.[0]?.hash ?? null;
      if (total >= expectedLlm || Date.now() > deadline) break;
    } catch {
      if (Date.now() > deadline) break;
    }
    await sleep(150);
  }
  t.recorder.seed(head);
}

export function newSession(prefix: string): string {
  return `${prefix}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "")}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

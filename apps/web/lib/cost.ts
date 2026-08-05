/*
 * COST + TOKEN ATTRIBUTION — pure, framework-free helpers.
 *
 * Tokens and cost are DERIVED from what the gateway already records: an
 * llm_completion event carries the provider's raw `usage` object in
 * `event.outcome.usage` (OpenAI: prompt/completion/total_tokens; Anthropic:
 * input/output_tokens). We normalize that and multiply by a per-model price.
 *
 * Deriving at read time (rather than storing a column) means it works for every
 * event already captured, and it adds ZERO overhead to the agent's request path
 * — the gateway's recording stays a fire-and-forget write of the raw usage.
 *
 * Prices are public list prices in USD per 1M tokens (input / output), matched
 * by the longest model-name prefix. Unknown models still report tokens; cost is
 * reported but flagged `priced: false` so the UI can be honest about it.
 */

import type { AgentEvent } from "@/app/console/types";

export interface TokenCost {
  model: string | null;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  costUsd: number;
  /** True when we had a price for this model; false = tokens known, price guessed. */
  priced: boolean;
}

/** USD per 1,000,000 tokens. Longest matching prefix wins. */
const PRICES: { prefix: string; in: number; out: number }[] = [
  // OpenAI
  { prefix: "gpt-4o-mini", in: 0.15, out: 0.6 },
  { prefix: "gpt-4o", in: 2.5, out: 10 },
  { prefix: "gpt-4.1-mini", in: 0.4, out: 1.6 },
  { prefix: "gpt-4.1-nano", in: 0.1, out: 0.4 },
  { prefix: "gpt-4.1", in: 2, out: 8 },
  { prefix: "gpt-4-turbo", in: 10, out: 30 },
  { prefix: "gpt-4", in: 30, out: 60 },
  { prefix: "gpt-3.5", in: 0.5, out: 1.5 },
  { prefix: "o4-mini", in: 1.1, out: 4.4 },
  { prefix: "o3-mini", in: 1.1, out: 4.4 },
  { prefix: "o3", in: 2, out: 8 },
  { prefix: "o1-mini", in: 1.1, out: 4.4 },
  { prefix: "o1", in: 15, out: 60 },
  // Anthropic
  { prefix: "claude-3-5-haiku", in: 0.8, out: 4 },
  { prefix: "claude-3-5-sonnet", in: 3, out: 15 },
  { prefix: "claude-3-haiku", in: 0.25, out: 1.25 },
  { prefix: "claude-3-opus", in: 15, out: 75 },
  { prefix: "claude-3-sonnet", in: 3, out: 15 },
  { prefix: "claude-sonnet-4", in: 3, out: 15 },
  { prefix: "claude-opus-4", in: 15, out: 75 },
  { prefix: "claude-haiku-4", in: 1, out: 5 },
];

/** Fallback rate for an unknown model so a cost still surfaces (flagged unpriced). */
const FALLBACK = { in: 0.5, out: 1.5 };

function priceFor(model: string | null): { in: number; out: number; known: boolean } {
  if (!model) return { ...FALLBACK, known: false };
  const m = model.toLowerCase();
  let best: { prefix: string; in: number; out: number } | null = null;
  for (const p of PRICES) {
    if (m.startsWith(p.prefix) && (!best || p.prefix.length > best.prefix.length)) {
      best = p;
    }
  }
  return best ? { in: best.in, out: best.out, known: true } : { ...FALLBACK, known: false };
}

interface RawUsage {
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
  input_tokens?: number;
  output_tokens?: number;
}

function num(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
}

/** Model name for an LLM event (the gateway stores it as tool_name and inputs.model). */
export function eventModel(e: AgentEvent): string | null {
  if (typeof e.tool_name === "string" && e.tool_name) return e.tool_name;
  const m = (e.inputs as { model?: unknown })?.model;
  return typeof m === "string" && m ? m : null;
}

/**
 * Cost + tokens for ONE event. Returns null for anything that is not an LLM
 * completion carrying token counts (tool actions, blocked calls, streamed events
 * that never reported usage) — callers render those as "no cost".
 *
 * Two outcome shapes are accepted: the rich provider `usage` object the gateway
 * records ({prompt,completion,total}_tokens / {input,output}_tokens), and a flat
 * total (e.g. {tokens: 480}). With the input/output split we price each leg;
 * with only a total we price it at the model's blended midpoint rate.
 */
export function eventCost(e: AgentEvent): TokenCost | null {
  if (e.action_type !== "llm_completion") return null;
  const outcome = (e.outcome ?? {}) as Record<string, unknown>;
  const usage = outcome.usage as RawUsage | null | undefined;

  let inputTokens = 0;
  let outputTokens = 0;
  let totalTokens = 0;
  if (usage && typeof usage === "object") {
    inputTokens = num(usage.input_tokens) || num(usage.prompt_tokens);
    outputTokens = num(usage.output_tokens) || num(usage.completion_tokens);
    totalTokens = num(usage.total_tokens) || inputTokens + outputTokens;
  } else {
    // Flat fallback shapes recorded directly on outcome (e.g. {tokens: 480}).
    inputTokens = num(outcome.input_tokens) || num(outcome.prompt_tokens);
    outputTokens = num(outcome.output_tokens) || num(outcome.completion_tokens);
    totalTokens =
      num(outcome.total_tokens) || num(outcome.tokens) || inputTokens + outputTokens;
  }
  if (totalTokens === 0) return null;

  const model = eventModel(e);
  const price = priceFor(model);
  const costUsd =
    inputTokens + outputTokens > 0
      ? (inputTokens / 1e6) * price.in + (outputTokens / 1e6) * price.out
      : (totalTokens / 1e6) * ((price.in + price.out) / 2);

  return { model, inputTokens, outputTokens, totalTokens, costUsd, priced: price.known };
}

/* ── Formatters ─────────────────────────────────────────────────────────── */

/** Compact USD: $1.23, $0.0123, $0.000123 — never scientific, never "$0.00". */
export function fmtUsd(n: number): string {
  if (n === 0) return "$0";
  if (n >= 1) return `$${n.toFixed(2)}`;
  if (n >= 0.01) return `$${n.toFixed(4)}`;
  return `$${n.toFixed(6)}`;
}

/** Axis-tick USD — a tick is a landmark, not a reading, so it gets at most two
 *  significant decimals: $12, $1.20, $0.80, $0.005. (fmtUsd's 4–6 decimals are
 *  for per-call amounts where the tail digits ARE the signal.) */
export function fmtUsdAxis(n: number): string {
  if (n === 0) return "$0";
  if (n >= 100) return `$${Math.round(n)}`;
  if (n >= 0.01) return `$${n.toFixed(2)}`;
  return `$${n.toFixed(3)}`;
}

/** Compact token count: 942, 1.2k, 3.4M. */
export function fmtTokens(n: number): string {
  if (n < 1000) return String(n);
  if (n < 1_000_000) return `${(n / 1000).toFixed(n < 10_000 ? 1 : 0)}k`;
  return `${(n / 1_000_000).toFixed(1)}M`;
}

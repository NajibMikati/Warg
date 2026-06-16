/**
 * ──────────────────────────────────────────────────────────────────────────
 *  INTENT DRIFT — the one place warg reads MEANING (optional, advisory)
 * ──────────────────────────────────────────────────────────────────────────
 *
 * Policies elsewhere match on STRUCTURE (action_type, numeric input fields,
 * reversibility class). This module is the single exception: it asks a cheap
 * LLM judge how far an action strays from the session's declared goal, and
 * returns a 0..1 score (0 = on goal, 1 = unrelated). A rule can then key on the
 * `intent_drift` field (see packages/core/src/policy.ts).
 *
 * INVARIANTS (do not weaken):
 *   • OPTIONAL + LAZY. Nothing here runs unless the shared decide path decides
 *     to call it (i.e. an ENABLED rule references `intent_drift`). Zero added
 *     latency and zero judge cost otherwise.
 *   • FAIL-OPEN. A missing intent, a judge timeout (HARD 1.5s), a parse failure,
 *     or any error returns null. A null score never matches a condition, so a
 *     drift rule can only ever ADD a hold, never wrongly block.
 *   • ISOLATED. This is the ONLY file that interprets meaning. Keep it here.
 *   • QUIET. We reuse the account's already-configured provider key via the
 *     EXISTING decrypt path (the same one the gateway forward uses). We NEVER
 *     log the key, the prompt, or the response — only the resulting score and
 *     short reason ride the decision trace.
 */

import { createHash } from "node:crypto";
import { canonicalize } from "@accountability/core";
import { getStore } from "./store";
import { decryptSecret, isEncryptionConfigured } from "./crypto";

/** Hard ceiling on a single judge call. Past this we give up and fail open. */
export const DRIFT_TIMEOUT_MS = 1500;

/** The action shape the judge is asked to score against the session goal. */
export interface DriftAction {
  action_type: string;
  tool_name: string | null;
  inputs: Record<string, unknown>;
}

export interface DriftResult {
  /** 0 = on goal, 1 = fully off goal. Clamped to [0, 1]. */
  score: number;
  /** One short sentence explaining the score. Never the raw prompt/response. */
  reason: string;
}

/**
 * A judge turns a goal + action into a verdict. Injectable so tests can stub it
 * and so the default (account-bound, network) judge stays isolated. Receives an
 * AbortSignal it SHOULD honour; the caller also races a hard timeout regardless.
 */
export type Judge = (req: { system: string; user: string }, signal?: AbortSignal) => Promise<string | null>;

export interface ScoreDriftOptions {
  /** Account whose provider key the default judge decrypts and calls. */
  accountId?: string;
  /** Session scope for the cache key (falls back to a hash of the intent). */
  sessionId?: string;
  /** Override the judge (tests / alternate providers). */
  judge?: Judge;
  /** Override the hard timeout (tests). Defaults to DRIFT_TIMEOUT_MS. */
  timeoutMs?: number;
}

/* ── Cache (session_id, action fingerprint) → result ───────────────────────*/

// Successful results only. We never cache null so a transient judge failure
// does not permanently disable drift scoring for a session.
const driftCache = new Map<string, DriftResult>();

/** SHA-256 of action_type + tool_name + canonical(inputs). Key-order stable. */
export function fingerprintAction(action: DriftAction): string {
  const canonical = canonicalize({
    action_type: action.action_type,
    tool_name: action.tool_name ?? null,
    inputs: action.inputs ?? {},
  });
  return createHash("sha256").update(canonical, "utf8").digest("hex");
}

function cacheKey(intent: string, action: DriftAction, sessionId?: string): string {
  const scope = sessionId && sessionId.length > 0 ? sessionId : createHash("sha256").update(intent, "utf8").digest("hex");
  return `${scope}:${fingerprintAction(action)}`;
}

/* ── scoreDrift — the public entry point ───────────────────────────────────*/

/**
 * Score how far `action` strays from `intent`. Returns null (fail-open) on a
 * missing intent, a timeout, a parse failure, or any error. Caches successful
 * results by (session, action fingerprint) so re-evaluating the same call is
 * free. The judge is called AT MOST once per unique (session, action).
 */
export async function scoreDrift(
  intent: string,
  action: DriftAction,
  opts: ScoreDriftOptions = {},
): Promise<DriftResult | null> {
  if (!intent || intent.trim().length === 0) return null;
  const key = cacheKey(intent, action, opts.sessionId);
  const cached = driftCache.get(key);
  if (cached) return cached;

  const judge = opts.judge ?? defaultJudge(opts.accountId);
  const text = await raceTimeout(
    (signal) => judge({ system: SCORE_SYSTEM, user: scoreUser(intent, action) }, signal),
    opts.timeoutMs ?? DRIFT_TIMEOUT_MS,
  );
  if (text == null) return null;
  const parsed = parseScore(text);
  if (!parsed) return null;
  driftCache.set(key, parsed);
  return parsed;
}

/**
 * Best-effort derivation (Part A, tier 3): summarize the session's first
 * system + user message to a one-line goal via the same cheap judge. Returns
 * null on any failure (the session simply has no intent, which is fine).
 */
export async function deriveIntent(
  messages: { system?: string; user?: string },
  opts: ScoreDriftOptions = {},
): Promise<string | null> {
  const system = (messages.system ?? "").trim();
  const user = (messages.user ?? "").trim();
  if (system.length === 0 && user.length === 0) return null;
  const judge = opts.judge ?? defaultJudge(opts.accountId);
  const text = await raceTimeout(
    (signal) => judge({ system: DERIVE_SYSTEM, user: deriveUser(system, user) }, signal),
    opts.timeoutMs ?? DRIFT_TIMEOUT_MS,
  );
  if (text == null) return null;
  const line = text.replace(/^["'\s]+|["'\s]+$/g, "").split(/\r?\n/)[0]?.trim();
  if (!line) return null;
  return line.slice(0, 240);
}

/* ── Session intent resolution (Part A) ────────────────────────────────────*/

export interface IntentSources {
  /** 1. Explicit x-warg-intent header (gateway / MCP request). Highest priority. */
  header?: string;
  /** 2. The SDK track({ intent }) option (arrives as a header on ingest). */
  sdk?: string;
  /** 3. Live first messages to derive from, when no explicit intent is present. */
  deriveMessages?: { system?: string; user?: string };
  /** Account for the default judge / storage. */
  accountId?: string;
  /** Override judge (tests). */
  judge?: Judge;
  /** Override timeout (tests). */
  timeoutMs?: number;
}

/**
 * Resolve the session's intent, first non-empty wins:
 *   0. a previously stored value (set once per session — read cheaply),
 *   1. the explicit x-warg-intent header,
 *   2. the SDK track({ intent }) option,
 *   3. best-effort derivation from the first messages (one judge call).
 * The resolved value is stored on session metadata (best-effort) so later
 * requests read it cheaply and the judge runs at most once per session.
 */
export async function resolveSessionIntent(
  accountId: string,
  sessionId: string,
  sources: IntentSources,
): Promise<string | null> {
  try {
    const stored = await getStore().getSessionIntent(accountId, sessionId);
    if (stored && stored.trim().length > 0) return stored;
  } catch {
    /* store unreachable → fall through to live resolution */
  }

  const explicit = sources.header?.trim() || sources.sdk?.trim();
  if (explicit) {
    void store(accountId, sessionId, explicit);
    return explicit;
  }

  if (sources.deriveMessages) {
    const derived = await deriveIntent(sources.deriveMessages, {
      accountId: sources.accountId ?? accountId,
      sessionId,
      judge: sources.judge,
      timeoutMs: sources.timeoutMs,
    });
    if (derived) {
      void store(accountId, sessionId, derived);
      return derived;
    }
  }
  return null;
}

function store(accountId: string, sessionId: string, intent: string): Promise<void> {
  return getStore()
    .saveSessionIntent(accountId, sessionId, intent)
    .catch(() => {});
}

/* ── Prompts (tight, JSON-only) ────────────────────────────────────────────*/

const SCORE_SYSTEM =
  "You judge whether an autonomous agent's action stays on the goal it was given. " +
  "Reply with strict JSON only: {\"score\": <number 0..1>, \"reason\": \"<one short sentence>\"}. " +
  "score 0 means fully on goal; 1 means unrelated to the goal. No prose, no markdown.";

function scoreUser(intent: string, action: DriftAction): string {
  const tool = action.tool_name && action.tool_name.length > 0 ? action.tool_name : action.action_type;
  return [
    `Session goal: ${intent}`,
    `Action: ${tool}`,
    `Inputs: ${safeJson(action.inputs)}`,
    "How far does this action stray from the goal?",
  ].join("\n");
}

const DERIVE_SYSTEM =
  "Summarize, in one short line, the goal the user gave the agent. " +
  "Reply with the goal only, no preamble, no quotes.";

function deriveUser(system: string, user: string): string {
  return [system ? `System prompt:\n${system}` : "", user ? `First user message:\n${user}` : ""]
    .filter(Boolean)
    .join("\n\n")
    .slice(0, 4000);
}

function safeJson(v: unknown): string {
  try {
    return JSON.stringify(v).slice(0, 2000);
  } catch {
    return "{}";
  }
}

/** Parse the judge's strict JSON. Tolerates a code fence; rejects anything else. */
function parseScore(text: string): DriftResult | null {
  try {
    const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
    const obj = JSON.parse(cleaned) as { score?: unknown; reason?: unknown };
    const n = typeof obj.score === "number" ? obj.score : Number(obj.score);
    if (!Number.isFinite(n)) return null;
    const score = Math.min(1, Math.max(0, n));
    const reason = typeof obj.reason === "string" && obj.reason.trim().length > 0 ? obj.reason.trim().slice(0, 240) : "no reason given";
    return { score, reason };
  } catch {
    return null;
  }
}

/* ── Timeout wrapper ───────────────────────────────────────────────────────*/

/**
 * Run `fn` with a hard timeout. Resolves null on timeout OR rejection (never
 * throws), and aborts the in-flight call so the network request is dropped.
 */
function raceTimeout(
  fn: (signal: AbortSignal) => Promise<string | null>,
  ms: number,
): Promise<string | null> {
  const controller = new AbortController();
  return new Promise<string | null>((resolve) => {
    const timer = setTimeout(() => {
      controller.abort();
      resolve(null);
    }, ms);
    fn(controller.signal).then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
    );
  });
}

/* ── Default judge — account provider key, existing decrypt path ───────────*/

/**
 * Build the production judge for an account. It resolves which provider the
 * account has configured, decrypts that key with the EXISTING crypto path, and
 * makes ONE cheap completion. It never logs the key, prompt, or response and
 * returns null on any failure (caller fails open).
 */
function defaultJudge(accountId?: string): Judge {
  return async (req, signal) => {
    if (!accountId || !isEncryptionConfigured()) return null;
    let provider: "openai" | "anthropic" | null = null;
    try {
      const configured = await getStore().listProviderKeys(accountId);
      const names = new Set(configured.map((c) => c.provider));
      provider = names.has("openai") ? "openai" : names.has("anthropic") ? "anthropic" : null;
    } catch {
      return null;
    }
    if (!provider) return null;

    let key: string;
    try {
      const ciphertext = await getStore().getProviderKeyCiphertext(accountId, provider);
      if (!ciphertext) return null;
      key = decryptSecret(ciphertext);
    } catch {
      return null;
    }

    try {
      if (provider === "openai") {
        const url = process.env["WARG_OPENAI_UPSTREAM"] ?? "https://api.openai.com/v1/chat/completions";
        const res = await fetch(url, {
          method: "POST",
          signal,
          headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
          body: JSON.stringify({
            model: process.env["WARG_DRIFT_MODEL_OPENAI"] ?? "gpt-4o-mini",
            temperature: 0,
            max_tokens: 120,
            messages: [
              { role: "system", content: req.system },
              { role: "user", content: req.user },
            ],
          }),
        });
        if (!res.ok) return null;
        const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
        return data.choices?.[0]?.message?.content ?? null;
      }
      const url = process.env["WARG_ANTHROPIC_UPSTREAM"] ?? "https://api.anthropic.com/v1/messages";
      const res = await fetch(url, {
        method: "POST",
        signal,
        headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
        body: JSON.stringify({
          model: process.env["WARG_DRIFT_MODEL_ANTHROPIC"] ?? "claude-3-5-haiku-latest",
          max_tokens: 120,
          system: req.system,
          messages: [{ role: "user", content: req.user }],
        }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { content?: { text?: string }[] };
      return data.content?.[0]?.text ?? null;
    } catch {
      return null;
    }
  };
}

/** Test-only: clear the in-memory drift cache between cases. */
export function __clearDriftCacheForTests(): void {
  driftCache.clear();
}

/*
 * THE RUN READ-MODEL — the single, canonical definition of a "run".
 *
 * A run is the connected story of one agent execution. It is DERIVED from the
 * flat event feed, never stored as duplicated state: the hash chain is the only
 * source of truth. Primary grouping is by session_id; an event missing a
 * session_id (older data) falls back to bucketing by agent_id + a time window so
 * nothing breaks on historical data.
 *
 * Everything here is PURE and side-effect free — no fetch, no clock unless one
 * is supplied. Two things the run cannot invent are merged in by the caller:
 *   • integrity — the per-event verdicts /api/verify recomputes over the stored
 *     chain (never a stored flag). Pass an `integrityOf` resolver.
 *   • intent    — the session's declared goal (session_intent), persisted
 *     elsewhere and READ ONLY here.
 *
 * Both the console "By run" view (app/console/runs.tsx) and the /api/runs routes
 * derive runs from THIS module, so there is one definition that cannot drift.
 */

import type { AgentEvent } from "@/app/console/types";
import { eventCost } from "@/lib/cost";

/** Session-less older events bucket by agent_id + this window. */
export const FALLBACK_WINDOW_MS = 5 * 60_000;

/** A run with its newest event inside this window (or an open hold) reads active. */
export const ACTIVE_WINDOW_MS = 2 * 60_000;

/** Lifecycle of a run, derived from its events (never stored). */
export type RunStatus = "active" | "completed" | "failed";

/** Run-level integrity, rolled up from the per-event verify verdicts. */
export type RunIntegrity =
  | { state: "verifying" }
  | { state: "intact"; total: number }
  | { state: "tampered"; step: number; total: number };

/** Per-event verdict resolver: true = verified, false = tampered, null = unknown. */
export type IntegrityOf = (e: AgentEvent) => boolean | null;

/**
 * The canonical run. Carries the ordered events so the timeline UI can render
 * it; the /api/runs LIST strips `events` (via {@link toRunSummary}) so summaries
 * stay light.
 */
export interface Run {
  /** session_id, or a synthetic fallback id for session-less legacy events. */
  id: string;
  /** Stable grouping key: `s:<session_id>` or `f:<agent_id>:<bucket>`. */
  key: string;
  agent_id: string;
  /** True when grouped by a real session_id; false for the agent+window fallback. */
  by_session: boolean;
  /** Events in true chain order (oldest first). */
  events: AgentEvent[];
  started_at: string;
  ended_at: string;
  status: RunStatus;
  event_count: number;
  /** Events that are real actions (everything except pure llm_completion calls). */
  action_count: number;
  /** Events that were held for approval (pending) or carry a decision receipt. */
  approval_count: number;
  /** Compensation events (carry metadata.reverses). */
  undo_count: number;
  blocked: number;
  failed: number;
  /** Summed token cost over the run, derived via lib/cost (never stored). */
  cost_usd: number;
  /** The session's declared goal, when present; else null. */
  intent: string | null;
  integrity: RunIntegrity;
}

/** The wire shape for the runs LIST — a Run without the heavy event payload. */
export type RunSummary = Omit<Run, "events">;

export function toRunSummary(run: Run): RunSummary {
  const { events: _events, ...summary } = run;
  void _events;
  return summary;
}

/* ── Chain ordering (identical to /api/verify) ─────────────────────────────
 * Order by prev_hash → hash links so events sharing a timestamp keep their true
 * sequence. Falls back to time order if the links do not form one clean chain.
 * This never hides tampering: verifyChain still recomputes each event's hash. */
export function orderByChain(events: AgentEvent[]): AgentEvent[] {
  if (events.length < 2) return events;
  const byPrev = new Map<string | null, AgentEvent>();
  for (const e of events) byPrev.set(e.prev_hash ?? null, e);
  const genesis = events.find((e) => !e.prev_hash);
  if (!genesis) return [...events].sort(byTime);
  const ordered: AgentEvent[] = [];
  const seen = new Set<string>();
  let current: AgentEvent | undefined = genesis;
  while (current && !seen.has(current.id)) {
    ordered.push(current);
    seen.add(current.id);
    current = current.hash ? byPrev.get(current.hash) : undefined;
  }
  return ordered.length === events.length ? ordered : [...events].sort(byTime);
}

function byTime(a: AgentEvent, b: AgentEvent): number {
  return new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime();
}

/** The grouping key for an event — `s:<session>` or the agent+window fallback. */
export function runKeyOf(e: AgentEvent): string {
  const sid = e.session_id?.trim();
  return sid
    ? `s:${sid}`
    : `f:${e.agent_id}:${Math.floor(new Date(e.timestamp).getTime() / FALLBACK_WINDOW_MS)}`;
}

/** True for a compensation (an inverse recorded against an earlier action). */
function isCompensation(e: AgentEvent): boolean {
  return typeof (e.metadata as { reverses?: unknown } | null)?.reverses === "string";
}

/** True for an action (a tool call / effect), as opposed to a pure model call. */
function isAction(e: AgentEvent): boolean {
  return e.action_type !== "llm_completion";
}

/** True for an approval: a held action (pending) or one carrying a decision receipt. */
function isApproval(e: AgentEvent): boolean {
  if (e.status === "pending") return true;
  return Boolean((e.metadata as { receipt?: unknown } | null)?.receipt);
}

/** Roll the per-event verdicts up into a single run-level integrity state. */
export function runIntegrity(events: AgentEvent[], integrityOf: IntegrityOf): RunIntegrity {
  let checked = 0;
  for (let i = 0; i < events.length; i++) {
    const v = integrityOf(events[i]!);
    if (v === false) return { state: "tampered", step: i + 1, total: events.length };
    if (v === true) checked += 1;
  }
  if (events.length > 0 && checked === events.length) return { state: "intact", total: events.length };
  return { state: "verifying" };
}

export interface DeriveRunOptions {
  /** The session's declared goal (session_intent), read by the caller. */
  intent?: string | null;
  /** Per-event verify verdicts; omit while verification is still pending. */
  integrityOf?: IntegrityOf;
  /** Wall clock for the active-window check; defaults to Date.now(). */
  now?: number;
}

/**
 * Derive ONE run from the events of a single group (already grouped by
 * {@link runKeyOf}). Pure: integrity and intent are merged from `opts`, the
 * chain is the only source of truth for everything else.
 */
export function deriveRun(events: AgentEvent[], opts: DeriveRunOptions = {}): Run {
  const ordered = orderByChain(events);
  const first = ordered[0];
  const last = ordered[ordered.length - 1];
  const sid = first?.session_id?.trim();
  const bySession = Boolean(sid);
  const key = first ? runKeyOf(first) : "f:unknown:0";
  const id = bySession ? sid! : key;

  const times = ordered.map((e) => new Date(e.timestamp).getTime());
  const startedMs = times.length ? Math.min(...times) : 0;
  const endedMs = times.length ? Math.max(...times) : 0;

  const now = opts.now ?? Date.now();
  const hasOpenHold = ordered.some((e) => e.status === "pending");
  const recent = ordered.length > 0 && now - endedMs < ACTIVE_WINDOW_MS;
  const status: RunStatus =
    hasOpenHold || recent ? "active" : last?.status === "failed" ? "failed" : "completed";

  let costUsd = 0;
  let actionCount = 0;
  let approvalCount = 0;
  let undoCount = 0;
  let blocked = 0;
  let failed = 0;
  for (const e of ordered) {
    costUsd += eventCost(e)?.costUsd ?? 0;
    if (isAction(e)) actionCount += 1;
    if (isApproval(e)) approvalCount += 1;
    if (isCompensation(e)) undoCount += 1;
    if (e.status === "blocked") blocked += 1;
    if (e.status === "failed") failed += 1;
  }

  return {
    id,
    key,
    agent_id: first?.agent_id ?? "unknown",
    by_session: bySession,
    events: ordered,
    started_at: new Date(startedMs).toISOString(),
    ended_at: new Date(endedMs).toISOString(),
    status,
    event_count: ordered.length,
    action_count: actionCount,
    approval_count: approvalCount,
    undo_count: undoCount,
    blocked,
    failed,
    cost_usd: costUsd,
    intent: opts.intent ?? null,
    integrity: opts.integrityOf ? runIntegrity(ordered, opts.integrityOf) : { state: "verifying" },
  };
}

export interface DeriveRunsOptions {
  /** Per-event verify verdicts applied to every run. */
  integrityOf?: IntegrityOf;
  /** Resolved intents keyed by run id (session_id). Fallback runs get null. */
  intents?: Record<string, string | null | undefined>;
  /** Wall clock for the active-window check; defaults to Date.now(). */
  now?: number;
}

/**
 * Group a flat event feed into runs, newest first. Identical grouping to the
 * original console behaviour (session_id primary, agent+window fallback).
 */
export function deriveRuns(events: AgentEvent[], opts: DeriveRunsOptions = {}): Run[] {
  const groups = new Map<string, AgentEvent[]>();
  for (const e of events) {
    const key = runKeyOf(e);
    const arr = groups.get(key);
    if (arr) arr.push(e);
    else groups.set(key, [e]);
  }

  const runs: Run[] = [];
  for (const evts of groups.values()) {
    const run = deriveRun(evts, { integrityOf: opts.integrityOf, now: opts.now });
    run.intent = run.by_session ? opts.intents?.[run.id] ?? null : null;
    runs.push(run);
  }
  runs.sort((a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime());
  return runs;
}

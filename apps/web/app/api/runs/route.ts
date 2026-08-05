/**
 * /api/runs — the run LIST, DERIVED on read.
 *
 * GET ?account_id&agent_id?&status?&cursor?&limit?
 *   Reads the most recent window of events for the account (optionally one
 *   agent), groups them into runs via lib/run (the SAME read-model the console
 *   "By run" view uses), and returns a page of run SUMMARIES — no per-event
 *   payloads. Newest first by started_at; cursor paginates by started_at like
 *   the events feed.
 *
 * A run is never stored: status, counts and cost are derived from the chain,
 * and integrity is the rolled-up /api/verify verdict recomputed over each run's
 * stored events — never a stored flag. Everything is scoped by account_id so no
 * cross-account events can leak.
 */

import { NextResponse } from "next/server";
import { verifyChain, type AgentEvent } from "@accountability/core";
import { getStore } from "@/lib/store";
import {
  deriveRun,
  deriveRuns,
  orderByChain,
  toRunSummary,
  type RunStatus,
  type RunSummary,
} from "@/lib/run";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** How many recent events the run read-model scans per request. */
const WINDOW = 2000;
/** Per-session event cap when re-reading a run for accurate verification. */
const SESSION_CAP = 1000;

const STATUSES: RunStatus[] = ["active", "completed", "failed"];

export async function GET(request: Request): Promise<NextResponse> {
  const params = new URL(request.url).searchParams;
  const accountId = params.get("account_id")?.trim();
  if (!accountId) {
    return NextResponse.json(
      { error: "missing_param", message: "account_id is required." },
      { status: 400 },
    );
  }

  const agentId = params.get("agent_id")?.trim() || undefined;
  const statusParam = params.get("status")?.trim();
  const status = STATUSES.includes(statusParam as RunStatus)
    ? (statusParam as RunStatus)
    : undefined;
  const limit = clampInt(params.get("limit"), 20, 1, 100);
  const cursorMs = parseCursor(params.get("cursor"));
  const now = Date.now();

  try {
    const store = getStore();

    // 1. Scan a window of recent account-scoped events and group into runs.
    const { events } = await store.query({
      account_id: accountId,
      agent_ids: agentId ? [agentId] : undefined,
      limit: WINDOW,
      offset: 0,
    });
    let runs = deriveRuns(events, { now });
    if (status) runs = runs.filter((r) => r.status === status);
    if (cursorMs !== null) {
      runs = runs.filter((r) => new Date(r.started_at).getTime() < cursorMs);
    }

    const page = runs.slice(0, limit);
    const hasMore = runs.length > limit;

    // 2. Hydrate the page: recompute each run from its full stored events so
    //    integrity, counts and cost are authoritative (not window-clipped).
    const summaries: RunSummary[] = await Promise.all(
      page.map(async (r) => {
        let full: AgentEvent[] = r.events;
        let intent: string | null = null;
        if (r.by_session) {
          const res = await store.query({
            account_id: accountId,
            session_id: r.id,
            limit: SESSION_CAP,
            offset: 0,
          });
          // query() returns newest-first; flip to chronological BEFORE chain
          // ordering so orderByChain's fallback (broken links) never verifies
          // a reversed chain and marks the whole run tampered.
          full = orderByChain(
            [...res.events].sort((a, b) => a.timestamp.localeCompare(b.timestamp)),
          );
          intent = await store.getSessionIntent(accountId, r.id).catch(() => null);
        }
        const verdict = await verifyChain(full);
        const byId = new Map(verdict.events.map((e) => [e.id, e.valid] as const));
        return toRunSummary(
          deriveRun(full, {
            now,
            intent,
            integrityOf: (e) => byId.get(e.id) ?? null,
          }),
        );
      }),
    );

    const nextCursor = hasMore && page.length > 0 ? page[page.length - 1]!.started_at : null;
    return NextResponse.json({ runs: summaries, nextCursor, limit });
  } catch (err) {
    return NextResponse.json({ error: "store_error", message: String(err) }, { status: 500 });
  }
}

function parseCursor(raw: string | null): number | null {
  if (!raw) return null;
  const ms = new Date(raw).getTime();
  return Number.isNaN(ms) ? null : ms;
}

function clampInt(raw: string | null, fallback: number, min: number, max: number): number {
  const n = raw == null ? NaN : Number.parseInt(raw, 10);
  if (Number.isNaN(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

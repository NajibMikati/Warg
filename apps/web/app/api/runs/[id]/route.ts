/**
 * /api/runs/[id] — one run, DERIVED on read.
 *
 * GET ?account_id  →  { run, events, verify }
 *   • run    — the run summary (lib/run read-model; no second source of truth).
 *   • events — the run's events in true chain order (the existing read path).
 *   • verify — the per-event verdicts recomputed by verifyChain over THIS run's
 *              stored events (same contract as /api/verify); integrity is never
 *              a stored flag.
 *
 * `id` is a session_id, or a synthetic `f:<agent_id>:<bucket>` id for the
 * session-less legacy fallback grouping. Everything is scoped by account_id so
 * a session belonging to another account is a 404, never a leak.
 */

import { NextResponse } from "next/server";
import { verifyChain, type AgentEvent } from "@accountability/core";
import { getStore } from "@/lib/store";
import { deriveRun, orderByChain, toRunSummary, FALLBACK_WINDOW_MS } from "@/lib/run";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SESSION_CAP = 2000;

export async function GET(
  request: Request,
  { params }: { params: { id: string } },
): Promise<NextResponse> {
  const accountId = new URL(request.url).searchParams.get("account_id")?.trim();
  if (!accountId) {
    return NextResponse.json(
      { error: "missing_param", message: "account_id is required." },
      { status: 400 },
    );
  }
  const id = decodeURIComponent(params.id);
  const now = Date.now();

  try {
    const store = getStore();
    const fallback = parseFallbackId(id);

    let events: AgentEvent[];
    let intent: string | null = null;
    if (fallback) {
      // Session-less legacy run: the agent's session-less events in this window.
      const fromMs = fallback.bucket * FALLBACK_WINDOW_MS;
      const res = await store.query({
        account_id: accountId,
        agent_ids: [fallback.agent_id],
        from: new Date(fromMs).toISOString(),
        to: new Date(fromMs + FALLBACK_WINDOW_MS - 1).toISOString(),
        limit: SESSION_CAP,
        offset: 0,
      });
      // query() returns newest-first; flip to chronological first so the
      // orderByChain fallback never hands verifyChain a reversed chain.
      events = orderByChain(
        res.events
          .filter((e) => !e.session_id?.trim())
          .sort((a, b) => a.timestamp.localeCompare(b.timestamp)),
      );
    } else {
      const res = await store.query({
        account_id: accountId,
        session_id: id,
        limit: SESSION_CAP,
        offset: 0,
      });
      events = orderByChain(
        [...res.events].sort((a, b) => a.timestamp.localeCompare(b.timestamp)),
      );
      intent = await store.getSessionIntent(accountId, id).catch(() => null);
    }

    if (events.length === 0) {
      return NextResponse.json(
        { error: "not_found", message: "No run found for that id in this account." },
        { status: 404 },
      );
    }

    const verdict = await verifyChain(events);
    const byId: Record<string, { valid: boolean; reason?: string }> = {};
    for (const e of verdict.events) byId[e.id] = { valid: e.valid, reason: e.reason };
    const integrityOf = (e: AgentEvent) => byId[e.id]?.valid ?? null;

    const run = deriveRun(events, { now, intent, integrityOf });

    return NextResponse.json({
      run: toRunSummary(run),
      events,
      verify: {
        valid: verdict.valid,
        brokenAt: verdict.brokenAt,
        count: events.length,
        byId,
      },
    });
  } catch (err) {
    return NextResponse.json({ error: "store_error", message: String(err) }, { status: 500 });
  }
}

/** Parse a synthetic fallback id `f:<agent_id>:<bucket>` (agent may contain colons). */
function parseFallbackId(id: string): { agent_id: string; bucket: number } | null {
  if (!id.startsWith("f:")) return null;
  const rest = id.slice(2);
  const lastColon = rest.lastIndexOf(":");
  if (lastColon <= 0) return null;
  const bucket = Number.parseInt(rest.slice(lastColon + 1), 10);
  if (Number.isNaN(bucket)) return null;
  return { agent_id: rest.slice(0, lastColon), bucket };
}

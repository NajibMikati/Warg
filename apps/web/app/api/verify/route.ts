/**
 * /api/verify — re-verify a session's hash chain on demand.
 *
 * GET ?session_id=...  → fetches all events for the session in chain order and
 * runs the integrity module's verifyChain over them. Returns per-event validity
 * and the first break point. This is the authoritative source for the console's
 * "Verified ✓ / Tampered ✗" integrity badges — verification is recomputed from
 * stored evidence, not trusted from a flag.
 */

import { NextResponse } from "next/server";
import { verifyChain, type AgentEvent } from "@accountability/core";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/*
 * Reconstruct true chain order by following prev_hash → hash links, rather than
 * trusting the stored sort. Seeded/batched events can share an identical
 * timestamp, which makes "ORDER BY timestamp" non-deterministic and would make
 * a perfectly valid chain look tampered. Ordering by the links is stable.
 *
 * This does NOT hide tampering: verifyChain still recomputes each event's hash
 * from its content, so any altered field is still detected. If the links don't
 * form a single clean chain, we fall back to the original order.
 */
function orderByChain(events: AgentEvent[]): AgentEvent[] {
  if (events.length < 2) return events;
  const byPrev = new Map<string | null, AgentEvent>();
  for (const e of events) byPrev.set(e.prev_hash ?? null, e);

  const genesis = events.find((e) => !e.prev_hash);
  if (!genesis) return events;

  const ordered: AgentEvent[] = [];
  const seen = new Set<string>();
  let current: AgentEvent | undefined = genesis;
  while (current && !seen.has(current.id)) {
    ordered.push(current);
    seen.add(current.id);
    current = current.hash ? byPrev.get(current.hash) : undefined;
  }

  return ordered.length === events.length ? ordered : events;
}

export async function GET(request: Request): Promise<NextResponse> {
  const sessionId = new URL(request.url).searchParams.get("session_id");
  if (!sessionId) {
    return NextResponse.json(
      { error: "missing_param", message: "session_id is required." },
      { status: 400 },
    );
  }

  try {
    const events = orderByChain(await getStore().bySession(sessionId));
    const result = await verifyChain(events);
    // Map per-event validity by id for easy lookup in the UI.
    const byId: Record<string, { valid: boolean; reason?: string }> = {};
    for (const e of result.events) {
      byId[e.id] = { valid: e.valid, reason: e.reason };
    }
    return NextResponse.json({
      session_id: sessionId,
      valid: result.valid,
      brokenAt: result.brokenAt,
      count: events.length,
      byId,
    });
  } catch (err) {
    return NextResponse.json(
      { error: "store_error", message: String(err) },
      { status: 500 },
    );
  }
}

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
import { verifyChain } from "@accountability/core";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse> {
  const sessionId = new URL(request.url).searchParams.get("session_id");
  if (!sessionId) {
    return NextResponse.json(
      { error: "missing_param", message: "session_id is required." },
      { status: 400 },
    );
  }

  try {
    const events = await getStore().bySession(sessionId);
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

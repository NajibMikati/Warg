/**
 * ──────────────────────────────────────────────────────────────────────────
 *  SESSION INTENT API — /api/session-intent
 * ──────────────────────────────────────────────────────────────────────────
 *
 * GET: the declared goal for one session (account_id + session_id), or null.
 * Read-only; the Evidence panel uses it to show "Goal: <intent>" at the top of
 * the run view. Intent is session metadata, never an event field.
 */

import { NextResponse } from "next/server";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const accountId = url.searchParams.get("account_id")?.trim();
  const sessionId = url.searchParams.get("session_id")?.trim();
  if (!accountId || !sessionId) {
    return NextResponse.json({ intent: null });
  }
  try {
    const intent = await getStore().getSessionIntent(accountId, sessionId);
    return NextResponse.json({ intent });
  } catch {
    return NextResponse.json({ intent: null });
  }
}

/**
 * GOVERNANCE ACTIVITY API — /api/governance/activity?account_id=
 *
 * Replays recent REAL events through every authored guardrail rule (the same
 * matching the gateway engine uses) and returns the flat firing log: every time
 * a rule caught an event, newest first. Observational analytics over real
 * evidence; it does not enforce. Each row links back to the triggering event.
 */

import { NextResponse } from "next/server";
import { replayFirings } from "@/lib/governance";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse> {
  const accountId =
    new URL(request.url).searchParams.get("account_id") ?? "default";
  try {
    const { firings } = await replayFirings(accountId);
    return NextResponse.json({ firings });
  } catch (err) {
    return NextResponse.json(
      { error: "store_error", message: String(err) },
      { status: 500 },
    );
  }
}

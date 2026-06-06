/**
 * GOVERNANCE ACTIVITY API — /api/governance/activity?account_id=
 *
 * Replays recent REAL events through each flow's compiled rules (the same
 * engine the gateway uses) and reports which flows fired on what. Observational
 * analytics over real evidence; it does not enforce.
 */

import { NextResponse } from "next/server";
import { flowActivity } from "@/lib/governance";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse> {
  const accountId =
    new URL(request.url).searchParams.get("account_id") ?? "default";
  try {
    const rows = await flowActivity(accountId);
    return NextResponse.json({ activity: rows });
  } catch (err) {
    return NextResponse.json(
      { error: "store_error", message: String(err) },
      { status: 500 },
    );
  }
}

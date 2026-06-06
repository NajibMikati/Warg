/**
 * /api/events/facets — distinct values that populate the events filter dropdowns.
 *
 * GET ?account_id=...  → { agents: string[], actionTypes: string[] }
 *
 * Agents come from the server-side GROUP BY roll-up (agent-count-agnostic);
 * action types are distinct over a bounded recent window. Both are scoped to the
 * account so the UI never has to fetch rows just to learn what to filter by.
 */

import { NextResponse } from "next/server";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse> {
  const accountId =
    new URL(request.url).searchParams.get("account_id") ?? "default";
  try {
    const facets = await getStore().facets(accountId);
    return NextResponse.json(facets);
  } catch (err) {
    return NextResponse.json(
      { error: "store_error", message: String(err) },
      { status: 500 },
    );
  }
}

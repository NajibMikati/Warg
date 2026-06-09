/**
 * SDK RUNTIME STATUS — GET /api/compensations/runtimes
 *
 * Read-only view for the Connectors page: which agents have live compensation
 * handlers (registered via registerCompensation and seen polling within the
 * TTL). Reads are open in v0, matching the rest of the console reads.
 */

import { NextResponse } from "next/server";
import { liveRuntimesDurable } from "@/lib/executors/runtime-registry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse> {
  const accountId = new URL(request.url).searchParams.get("account_id") ?? "default";
  return NextResponse.json({ runtimes: await liveRuntimesDurable(accountId) });
}

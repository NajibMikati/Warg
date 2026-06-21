/**
 * CONNECTION STATUS - GET /api/connectors/[id]/status?account_id=
 *
 * A liveness check for an OAuth connector: is the customer's Composio connection
 * actually ACTIVE right now? This is the honest answer to "will it work after I
 * connect?" - it asks Composio server-to-server (never the browser) and returns
 * only a non-secret status, never the token.
 *
 *   { ok: true,  active: true,  status: "ACTIVE" }   ready to execute
 *   { ok: true,  active: false, status: "..."    }   connected row exists but not active
 *   { ok: false, reason: "..." }                     not connectable / not configured
 */

import { NextResponse } from "next/server";
import { connectorById } from "@/lib/connectors/registry";
import {
  getConnection,
  isConnectableViaComposio,
  isOAuthConnector,
} from "@/lib/connectors/composio";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: { id: string } },
): Promise<NextResponse> {
  const accountId = new URL(request.url).searchParams.get("account_id") ?? "default";
  const connector = connectorById(params.id);
  if (!connector || !isOAuthConnector(connector)) {
    return NextResponse.json({ ok: false, reason: "unknown_connector" }, { status: 404 });
  }
  if (!isConnectableViaComposio(connector)) {
    return NextResponse.json({ ok: false, reason: "oauth_unconfigured" });
  }
  const connection = await getConnection({ connector, accountId });
  if (!connection) {
    return NextResponse.json({ ok: true, active: false, status: "none" });
  }
  const status = String(connection.status ?? "").toUpperCase() || "UNKNOWN";
  return NextResponse.json({ ok: true, active: status === "ACTIVE", status });
}

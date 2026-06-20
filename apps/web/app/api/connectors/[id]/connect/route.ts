/**
 * ONE-CLICK CONNECT — GET /api/connectors/[id]/connect?account_id=
 *
 * For an oauth2 connector (when Composio is configured) this 302-REDIRECTS the
 * browser STRAIGHT to the provider's consent screen — no warg interstitial, no
 * "you are about to connect" page. After consent Composio completes the exchange
 * and returns the browser to the sibling /callback route.
 *
 * For an api_key connector — or an oauth2 connector when Composio is NOT
 * configured — this redirects back to the connectors catalog with `?connect=<id>`,
 * which opens the API-key paste drawer. The fallback is graceful, never raw JSON.
 *
 * No secret is read or written here; it only initiates the connection and
 * forwards the browser to the URL Composio returns.
 */

import { NextResponse } from "next/server";
import { connectorById } from "@/lib/connectors/registry";
import {
  initiateConnection,
  isConnectableViaComposio,
} from "@/lib/connectors/composio";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: { id: string } },
): Promise<NextResponse> {
  const origin = new URL(request.url).origin;
  const accountId = new URL(request.url).searchParams.get("account_id") ?? "default";
  const keyPath = `${origin}/console/settings/connectors?connect=${encodeURIComponent(params.id)}`;

  const connector = connectorById(params.id);
  if (!connector) {
    return NextResponse.redirect(
      `${origin}/console/settings/connectors?error=unknown_connector`,
      302,
    );
  }

  // api_key connector, or oauth2 without a configured Composio: offer the paste path.
  if (!isConnectableViaComposio(connector)) {
    return NextResponse.redirect(keyPath, 302);
  }

  const callbackUrl = `${origin}/api/connectors/${encodeURIComponent(
    params.id,
  )}/callback?account_id=${encodeURIComponent(accountId)}`;
  const started = await initiateConnection({ connector, accountId, callbackUrl });

  // If Composio could not start the flow, never dead-end: fall back to the paste path.
  if (!started) return NextResponse.redirect(keyPath, 302);
  return NextResponse.redirect(started.redirectUrl, 302);
}

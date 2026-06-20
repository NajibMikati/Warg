/**
 * ONE-CLICK CONNECT — GET /api/connectors/[id]/connect?account_id=
 *
 * For an oauth2 connector (when Nango is configured) this 302-REDIRECTS the
 * browser STRAIGHT to the provider's consent screen — no warg interstitial, no
 * "you are about to connect" page. After consent Nango returns the browser to
 * the sibling /callback route.
 *
 * For an api_key connector — or an oauth2 connector when Nango is NOT configured —
 * this redirects back to the connectors catalog with `?connect=<id>`, which opens
 * the API-key paste drawer. The fallback is graceful and never shows raw JSON.
 *
 * No secret is read or written here; it only builds a redirect URL.
 */

import { NextResponse } from "next/server";
import { connectorById } from "@/lib/connectors/registry";
import {
  buildConnectUrl,
  connectionIdFor,
  isNangoConfigured,
  isOAuthConnector,
} from "@/lib/connectors/nango";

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

  // api_key connector, or oauth2 without a configured Nango: offer the paste path.
  if (!isOAuthConnector(connector) || !isNangoConfigured()) {
    return NextResponse.redirect(keyPath, 302);
  }

  const callbackUrl = `${origin}/api/connectors/${encodeURIComponent(
    params.id,
  )}/callback?account_id=${encodeURIComponent(accountId)}`;
  const url = buildConnectUrl({
    providerConfigKey: connector.auth!.provider!,
    connectionId: connectionIdFor(accountId, params.id),
    callbackUrl,
    scopes: connector.auth!.scopes,
  });
  return NextResponse.redirect(url, 302);
}

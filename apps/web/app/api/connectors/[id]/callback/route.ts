/**
 * OAUTH CALLBACK — GET /api/connectors/[id]/callback?account_id=
 *
 * Composio has completed the authorization-code exchange and holds the token.
 * warg reads that connection server-to-server (never from a URL), maps it onto
 * the connector's EXISTING credentialKeys, encrypts the blob with the SAME
 * encryptSecret used by the paste path, and writes it into the same per-account
 * connector config `resolveCredentials` reads. The execute path cannot tell an
 * OAuth-granted key from a pasted one — that is the design.
 *
 * Tokens never appear in a redirect query param and are never logged. On success
 * the browser returns to the catalog card showing "Connected"; on any failure it
 * returns with a non-sensitive `?error` code and the api_key paste path remains.
 */

import { NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import { encryptSecret, isEncryptionConfigured } from "@/lib/crypto";
import { connectorById } from "@/lib/connectors/registry";
import { resolveCredentials } from "@/lib/connectors/credentials";
import {
  getConnection,
  isConnectableViaComposio,
  isOAuthConnector,
  mapConnectionToConfig,
} from "@/lib/connectors/composio";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** A non-secret hint for the console (the shop domain, or last 4 of a token). */
function oauthHint(connectorId: string, config: Record<string, string>): string {
  if (connectorId === "shopify" && config.shop) return config.shop;
  if (config.token) return config.token.slice(-4);
  if (config.access_token) return config.access_token.slice(-4);
  // Composio-executed connectors (Gmail, Sheets) store no token; the live
  // connection is held by Composio, so the hint just reflects how it connected.
  return "connected via OAuth";
}

export async function GET(
  request: Request,
  { params }: { params: { id: string } },
): Promise<NextResponse> {
  const origin = new URL(request.url).origin;
  const accountId = new URL(request.url).searchParams.get("account_id") ?? "default";
  const card = `${origin}/console/settings/connectors`;
  const fail = (code: string) =>
    NextResponse.redirect(`${card}?error=${encodeURIComponent(code)}`, 302);

  const connector = connectorById(params.id);
  if (!connector || !isOAuthConnector(connector)) return fail("unknown_connector");
  if (!isConnectableViaComposio(connector)) return fail("oauth_unconfigured");
  if (!isEncryptionConfigured()) return fail("encryption_unconfigured");

  const connection = await getConnection({ connector, accountId });
  if (!connection) return fail("oauth_failed");

  // Pure: token → the connector's credentialKeys, exactly as a paste would fill.
  const config = mapConnectionToConfig(connector.auth!, connection);
  const resolved = resolveCredentials(connector, config);
  if (!resolved.ok) return fail("missing_scope");

  // A Composio-executed connector (no credentialKeys) stores an EMPTY marker —
  // the live connection is held by Composio. If a richer row already exists for
  // this provider (e.g. Slack's approvals blob: bot_token/signing_secret/channel
  // shares the "slack" provider), do not clobber it with the empty marker; the
  // OAuth connection still works (execution uses the Composio entity), and the
  // existing setup is preserved.
  if (Object.keys(config).length === 0) {
    try {
      const existing = await getStore().getConnectorCiphertext(accountId, connector.id);
      if (existing) {
        return NextResponse.redirect(`${card}?connected=${encodeURIComponent(connector.id)}`, 302);
      }
    } catch {
      /* store unreachable — fall through to the normal save attempt */
    }
  }

  try {
    const saved = await getStore().saveConnector({
      accountSlug: accountId,
      provider: connector.id,
      encryptedCredentials: encryptSecret(JSON.stringify(config)),
      keyHint: oauthHint(connector.id, config),
    });
    if (!saved) return fail("unknown_account");
  } catch {
    return fail("store_error");
  }

  // No token in the URL — only a success flag the catalog reads.
  return NextResponse.redirect(`${card}?connected=${encodeURIComponent(connector.id)}`, 302);
}

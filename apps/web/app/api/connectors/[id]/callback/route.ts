/**
 * OAUTH CALLBACK — GET /api/connectors/[id]/callback?account_id=
 *
 * Nango has completed the authorization-code exchange and stored the token. warg
 * reads that token server-to-server (never from a URL), maps it onto the
 * connector's EXISTING credentialKeys, encrypts the blob with the SAME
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
  connectionIdFor,
  getNangoConnection,
  isNangoConfigured,
  isOAuthConnector,
  mapConnectionToConfig,
} from "@/lib/connectors/nango";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** A non-secret hint for the console (last 4 of a token, or the shop domain). */
function oauthHint(connectorId: string, config: Record<string, string>): string {
  if (connectorId === "shopify" && config.shop) return config.shop;
  if (config.token) return config.token.slice(-4);
  if (config.access_token) return config.access_token.slice(-4);
  return "oauth";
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
  if (!isNangoConfigured()) return fail("oauth_unconfigured");
  if (!isEncryptionConfigured()) return fail("encryption_unconfigured");

  const connection = await getNangoConnection({
    providerConfigKey: connector.auth!.provider!,
    connectionId: connectionIdFor(accountId, params.id),
  });
  if (!connection) return fail("oauth_failed");

  // Pure: token → the connector's credentialKeys, exactly as a paste would fill.
  const config = mapConnectionToConfig(connector.auth!, connection);
  const resolved = resolveCredentials(connector, config);
  if (!resolved.ok) return fail("missing_scope");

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

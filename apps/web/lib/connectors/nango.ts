/**
 * NANGO — the unified OAuth layer (HOW a connector authenticates).
 *
 * warg does not hand-roll an authorization-code dance per provider. Nango
 * (open-source, self-hostable) runs the OAuth flow and refreshes tokens; warg
 * keeps the connector descriptor (WHAT it reverses) and the credential-resolution
 * contract. The two are orthogonal.
 *
 * SELF-HOSTED ON PURPOSE: warg is a security/governance product, so the customer's
 * OAuth tokens stay in OUR infrastructure. Nango is configured via env:
 *   • NANGO_SECRET_KEY  — server key, used ONLY server-to-server to read a token.
 *   • NANGO_HOST        — the Nango instance (defaults to the managed host).
 *   • NANGO_PUBLIC_KEY  — public key for the browser-facing OAuth connect URL.
 *
 * When NANGO_SECRET_KEY is absent, oauth2 connectors gracefully fall back to the
 * api_key paste path — nothing breaks, the one-click button just isn't offered.
 *
 * This module performs NO token logging. A token only ever lives in memory inside
 * the callback, long enough to be mapped onto credentialKeys and encrypted.
 */

import type { Connector, ConnectorAuth } from "./types";

export interface NangoConnection {
  credentials?: Record<string, unknown>;
  connection_config?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
  [k: string]: unknown;
}

export function isNangoConfigured(): boolean {
  return !!process.env.NANGO_SECRET_KEY?.trim();
}

export function nangoHost(): string {
  return process.env.NANGO_HOST?.trim() || "https://api.nango.dev";
}

/** A connector that authenticates via OAuth. */
export function isOAuthConnector(connector: Connector | null): boolean {
  return connector?.auth?.kind === "oauth2" && !!connector.auth.provider;
}

/**
 * A stable Nango connection id for one (account, connector). The secret key is
 * required to read a connection, so a predictable id leaks nothing.
 */
export function connectionIdFor(accountId: string, connectorId: string): string {
  return `${accountId}::${connectorId}`;
}

/**
 * The browser-facing OAuth connect URL. Hitting it 302-redirects STRAIGHT to the
 * provider's consent screen (no warg interstitial). After consent Nango exchanges
 * and stores the token, then returns the browser to `callbackUrl`.
 */
export function buildConnectUrl(opts: {
  providerConfigKey: string;
  connectionId: string;
  callbackUrl: string;
  scopes?: string[];
  params?: Record<string, string>;
}): string {
  const u = new URL(`${nangoHost()}/oauth/connect/${encodeURIComponent(opts.providerConfigKey)}`);
  u.searchParams.set("connection_id", opts.connectionId);
  const publicKey = process.env.NANGO_PUBLIC_KEY?.trim();
  if (publicKey) u.searchParams.set("public_key", publicKey);
  // Where Nango returns the browser after the exchange completes.
  u.searchParams.set("redirect_uri", opts.callbackUrl);
  if (opts.scopes?.length) u.searchParams.set("scopes", opts.scopes.join(","));
  for (const [k, v] of Object.entries(opts.params ?? {})) {
    u.searchParams.set(`params[${k}]`, v);
  }
  return u.toString();
}

/**
 * Read a stored connection (its token) from Nango, server-to-server with the
 * secret key. Returns null when Nango is unconfigured or the connection is
 * absent. The token is returned to the caller in memory only; never logged here.
 */
export async function getNangoConnection(opts: {
  providerConfigKey: string;
  connectionId: string;
  fetchImpl?: typeof fetch;
}): Promise<NangoConnection | null> {
  const secret = process.env.NANGO_SECRET_KEY?.trim();
  if (!secret) return null;
  const fetchImpl = opts.fetchImpl ?? fetch;
  const u = new URL(`${nangoHost()}/connection/${encodeURIComponent(opts.connectionId)}`);
  u.searchParams.set("provider_config_key", opts.providerConfigKey);
  try {
    const res = await fetchImpl(u.toString(), {
      headers: { authorization: `Bearer ${secret}` },
    });
    if (!res.ok) return null;
    return (await res.json()) as NangoConnection;
  } catch {
    return null;
  }
}

/** Read a dotted path (e.g. "credentials.access_token") off a connection object. */
function readPath(source: NangoConnection, path: string): unknown {
  return path.split(".").reduce<unknown>((acc, key) => {
    if (acc && typeof acc === "object") return (acc as Record<string, unknown>)[key];
    return undefined;
  }, source);
}

/**
 * PURE: map a granted connection onto the connector's credentialKeys exactly as
 * a paste would fill them, then apply the descriptor's optional normalize(). The
 * result is the SAME shape `resolveCredentials` reads — that is the whole point.
 */
export function mapConnectionToConfig(
  auth: ConnectorAuth,
  connection: NangoConnection,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [credKey, path] of Object.entries(auth.tokenMapping ?? {})) {
    const value = readPath(connection, path);
    if (typeof value === "string" && value.length > 0) out[credKey] = value;
  }
  return auth.normalize ? auth.normalize(out) : out;
}

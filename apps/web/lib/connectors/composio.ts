/**
 * COMPOSIO — the unified OAuth layer (HOW a connector authenticates).
 *
 * warg does not hand-roll an authorization-code dance per provider. Composio is
 * agent-native (first-class LangChain / CrewAI / AutoGen / LlamaIndex support —
 * the exact frameworks warg already tracks): it runs the OAuth flow and refreshes
 * the customer's tokens. warg keeps the connector descriptor (WHAT it reverses)
 * and the credential-resolution contract; Composio only handles HOW it connects.
 * The two are orthogonal.
 *
 * Configured via env:
 *   • COMPOSIO_API_KEY                 — server key, used ONLY server-to-server.
 *   • COMPOSIO_BASE_URL                — API base (defaults to the managed host).
 *   • COMPOSIO_<APP>_AUTH_CONFIG_ID    — the dashboard auth config (ac_…) per app,
 *                                        e.g. COMPOSIO_GITHUB_AUTH_CONFIG_ID.
 *
 * When COMPOSIO_API_KEY (or an app's auth config id) is absent, oauth2 connectors
 * gracefully fall back to the api_key paste path — nothing breaks, the one-click
 * button simply isn't offered.
 *
 * Per-account isolation: each warg account maps to its own Composio user_id
 * (the "entity"), so customers' tokens never mix. This module performs NO token
 * logging; a token only ever lives in memory inside the callback, long enough to
 * be mapped onto credentialKeys and encrypted.
 */

import type { Connector, ConnectorAuth } from "./types";

/** A Composio connected account (its credentials live under one of a few keys). */
export interface ComposioConnection {
  id?: string;
  status?: string;
  data?: Record<string, unknown>;
  params?: Record<string, unknown>;
  state?: { val?: Record<string, unknown>; [k: string]: unknown };
  connectionParams?: Record<string, unknown>;
  [k: string]: unknown;
}

export function isComposioConfigured(): boolean {
  return !!process.env.COMPOSIO_API_KEY?.trim();
}

export function composioBase(): string {
  return process.env.COMPOSIO_BASE_URL?.trim() || "https://backend.composio.dev";
}

/** A connector that authenticates via OAuth (declares an app to connect through). */
export function isOAuthConnector(connector: Connector | null): boolean {
  return connector?.auth?.kind === "oauth2" && !!connector.auth.composioApp;
}

/**
 * The dashboard-created auth config id (ac_…) for an app, read from env. This is
 * deployment-specific (you create the OAuth app once in Composio), so it lives in
 * config, not in the descriptor.
 */
export function authConfigIdFor(app: string): string | undefined {
  const key = `COMPOSIO_${app.toUpperCase()}_AUTH_CONFIG_ID`;
  return process.env[key]?.trim() || undefined;
}

/** Fully connectable right now: oauth2 descriptor + key + this app's auth config. */
export function isConnectableViaComposio(connector: Connector | null): boolean {
  if (!isOAuthConnector(connector) || !isComposioConfigured()) return false;
  return !!authConfigIdFor(connector!.auth!.composioApp!);
}

/**
 * The Composio user_id (entity) for one warg account. Tokens are scoped to it, so
 * account A can never read account B's connection. Namespaced to avoid collisions.
 */
export function userIdFor(accountId: string): string {
  return `warg:${accountId}`;
}

function headers(): Record<string, string> {
  return {
    "x-api-key": process.env.COMPOSIO_API_KEY?.trim() ?? "",
    "content-type": "application/json",
  };
}

/**
 * Begin a Composio-managed OAuth connection for (account, connector) and return
 * the provider consent URL to 302 the browser straight to. Uses the recommended
 * link endpoint (the legacy create-connected-account path is being retired for
 * managed OAuth). Returns null when unconfigured or on any non-OK response.
 */
export async function initiateConnection(opts: {
  connector: Connector;
  accountId: string;
  callbackUrl: string;
  fetchImpl?: typeof fetch;
}): Promise<{ redirectUrl: string } | null> {
  if (!isConnectableViaComposio(opts.connector)) return null;
  const authConfigId = authConfigIdFor(opts.connector.auth!.composioApp!)!;
  const fetchImpl = opts.fetchImpl ?? fetch;
  try {
    const res = await fetchImpl(`${composioBase()}/api/v3/connected_accounts/link`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        auth_config_id: authConfigId,
        user_id: userIdFor(opts.accountId),
        callback_url: opts.callbackUrl,
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Record<string, unknown>;
    const redirectUrl = (data.redirect_url ?? data.redirectUrl) as string | undefined;
    if (!redirectUrl || typeof redirectUrl !== "string") return null;
    return { redirectUrl };
  } catch {
    return null;
  }
}

/**
 * Read the connection Composio stored for (account, connector), server-to-server.
 * Lists the account's connected accounts for this app's auth config, picks the
 * most recent active one, and fetches its full record (where the token lives).
 * Returns null when unconfigured or absent. Never logs the token.
 */
export async function getConnection(opts: {
  connector: Connector;
  accountId: string;
  fetchImpl?: typeof fetch;
}): Promise<ComposioConnection | null> {
  if (!isConnectableViaComposio(opts.connector)) return null;
  const authConfigId = authConfigIdFor(opts.connector.auth!.composioApp!)!;
  const fetchImpl = opts.fetchImpl ?? fetch;
  try {
    const list = new URL(`${composioBase()}/api/v3/connected_accounts`);
    list.searchParams.set("user_ids", userIdFor(opts.accountId));
    list.searchParams.set("auth_config_ids", authConfigId);
    list.searchParams.set("statuses", "ACTIVE");
    const listRes = await fetchImpl(list.toString(), { headers: headers() });
    if (!listRes.ok) return null;
    const listed = (await listRes.json()) as Record<string, unknown>;
    const items = (listed.items ?? listed.data ?? []) as ComposioConnection[];
    if (!Array.isArray(items) || items.length === 0) return null;
    const active =
      items.find((i) => String(i.status ?? "").toUpperCase() === "ACTIVE") ?? items[0];

    // If the listing already carries credentials, use it; else fetch by id.
    if (Object.keys(credentialsOf(active)).length > 0) return active;
    if (!active.id) return active;
    const oneRes = await fetchImpl(
      `${composioBase()}/api/v3/connected_accounts/${encodeURIComponent(String(active.id))}`,
      { headers: headers() },
    );
    if (!oneRes.ok) return active;
    return (await oneRes.json()) as ComposioConnection;
  } catch {
    return null;
  }
}

/** Flatten the candidate credential containers Composio may return into one bag. */
function credentialsOf(connection: ComposioConnection): Record<string, unknown> {
  const containers: Array<Record<string, unknown> | undefined> = [
    connection.data,
    connection.params,
    connection.connectionParams,
    connection.state?.val,
    connection.val as Record<string, unknown> | undefined,
  ];
  const out: Record<string, unknown> = {};
  for (const c of containers) {
    if (c && typeof c === "object") Object.assign(out, c);
  }
  return out;
}

/**
 * PURE: map a granted connection onto the connector's credentialKeys exactly as a
 * paste would fill them, then apply the descriptor's optional normalize(). The
 * result is the SAME shape `resolveCredentials` reads — that is the whole point.
 */
export function mapConnectionToConfig(
  auth: ConnectorAuth,
  connection: ComposioConnection,
): Record<string, string> {
  const creds = credentialsOf(connection);
  const out: Record<string, string> = {};
  for (const [credKey, field] of Object.entries(auth.tokenMapping ?? {})) {
    const value = creds[field];
    if (typeof value === "string" && value.length > 0) out[credKey] = value;
  }
  return auth.normalize ? auth.normalize(out) : out;
}

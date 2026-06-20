/**
 * CONNECTOR CREDENTIALS — always the CUSTOMER's own, never warg's.
 *
 * In production a connector acts with the customer's credentials (their Stripe
 * restricted key, their GitHub token, their DB connection string). Those are
 * stored encrypted per-account and decrypted only inside the execute path; this
 * module reads ONLY the keys a connector declares from that decrypted config.
 * It never falls back to a global/hardcoded warg key — a missing key surfaces
 * as `missing`, and the connector simply does not act.
 *
 * The API base is resolved separately: a dev/test sandbox override (apiBaseEnv)
 * wins, otherwise the connector's production default.
 */

import type { Connector } from "./types";

export type CredentialResolution =
  | { ok: true; credentials: Record<string, string> }
  | { ok: false; missing: string[] };

/**
 * Read the connector's declared credential keys from the customer's config.
 * `config` is the decrypted per-account connector blob (or null when none is
 * saved). Only declared keys are read; nothing is invented or defaulted.
 */
export function resolveCredentials(
  connector: Connector,
  config: Record<string, unknown> | null,
): CredentialResolution {
  const credentials: Record<string, string> = {};
  const missing: string[] = [];
  for (const key of connector.credentialKeys) {
    const value = config ? config[key] : undefined;
    if (typeof value === "string" && value.length > 0) {
      credentials[key] = value;
    } else {
      missing.push(key);
    }
  }
  if (missing.length > 0) return { ok: false, missing };
  return { ok: true, credentials };
}

/**
 * Effective API base for a connector. A sandbox override via apiBaseEnv (read
 * from the runtime environment, never inlined) wins so dev/test points at a
 * mock or test DB; otherwise the production default. Returns "" when neither
 * is known (e.g. Shopify, whose base is built per-shop inside perform()).
 */
export function apiBaseFor(
  connector: Connector,
  opts: { override?: string; env?: Record<string, string | undefined> } = {},
): string {
  const env = opts.env ?? process.env;
  const fromEnv = connector.apiBaseEnv ? env[connector.apiBaseEnv] : undefined;
  return opts.override ?? fromEnv ?? connector.apiBase ?? "";
}

/**
 * Shared-secret gate for WRITE endpoints (ingest + policy creation).
 *
 * v0 has NO user auth / multi-tenant accounts. Instead, an optional single
 * shared secret (INGEST_SECRET) protects writes:
 *   • If INGEST_SECRET is UNSET → accept all writes (dev mode).
 *   • If SET → require `Authorization: Bearer <secret>` to match.
 *
 * Reads (GET) are open in v0 so the console works without credentials in the
 * browser. This is a deliberate, documented v0 trade-off; real auth/tenancy is
 * the next layer (account_id is already threaded through to make it additive).
 */

export interface SecretCheck {
  ok: boolean;
  /** True when no secret is configured (dev mode); useful for diagnostics. */
  devMode: boolean;
}

export function checkSecret(request: Request): SecretCheck {
  const expected = process.env.INGEST_SECRET;
  if (!expected) return { ok: true, devMode: true };

  const header = request.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ")
    ? header.slice(7).trim()
    : "";
  return { ok: token === expected, devMode: false };
}

import { getStore } from "./store";
import { bearerToken, hashApiKey } from "./api-key";

export interface IngestAuth {
  ok: boolean;
  /** Account slug to attribute events to (when ok). */
  accountId?: string;
  /** The matched key id, so the caller can update last_used_at. */
  keyId?: string;
}

/**
 * Resolve the account an ingest request writes to:
 *
 *   • Bearer = a valid, non-revoked API key  → that key's account.
 *   • Bearer = the legacy INGEST_SECRET       → 'default' (back-compat).
 *   • No Bearer + INGEST_SECRET unset         → 'default' (dev open ingest).
 *   • Anything else                           → rejected (401).
 *
 * Attribution is BY ACCOUNT only — a single key may carry events for any number
 * of distinct agent_ids; we never inspect or limit the agent count here.
 */
export async function resolveIngestAccount(request: Request): Promise<IngestAuth> {
  const token = bearerToken(request);
  const expected = process.env.INGEST_SECRET;

  if (token) {
    try {
      const key = await getStore().resolveApiKey(await hashApiKey(token));
      if (key) return { ok: true, accountId: key.account_slug, keyId: key.key_id };
    } catch {
      // Fall through to legacy/secret handling on store errors.
    }
    if (expected && token === expected) return { ok: true, accountId: "default" };
    return { ok: false };
  }

  if (!expected) return { ok: true, accountId: "default" };
  return { ok: false };
}

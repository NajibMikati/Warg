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

/**
 * API KEY generation + hashing.
 *
 * A raw key looks like `warg_sk_<48 hex chars>`. We NEVER persist the raw key —
 * only its SHA-256 hash (for lookup) and a short, non-secret prefix (for
 * display). The raw key is returned to the caller exactly once at creation.
 */

import { sha256Hex } from "@accountability/core";

const KEY_PREFIX = "warg_sk_";

/** SHA-256 hex of a presented key — the value we look up in api_keys.key_hash. */
export function hashApiKey(raw: string): Promise<string> {
  return sha256Hex(raw.trim());
}

/**
 * Generate a fresh key. Returns the RAW key (show once), its hash (store), and a
 * short display prefix. The prefix keeps the leading `warg_sk_` plus the first
 * random nibbles so operators can tell keys apart without exposing the secret.
 */
export async function generateApiKey(): Promise<{
  raw: string;
  hash: string;
  prefix: string;
}> {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  let hex = "";
  for (const b of bytes) hex += b.toString(16).padStart(2, "0");

  const raw = `${KEY_PREFIX}${hex}`;
  const hash = await sha256Hex(raw);
  // Display prefix: `warg_sk_` + 4 random chars (e.g. warg_sk_a3f9…).
  const prefix = raw.slice(0, KEY_PREFIX.length + 4);
  return { raw, hash, prefix };
}

/** Extract the Bearer token from a request, or null. */
export function bearerToken(request: Request): string | null {
  const header = request.headers.get("authorization") ?? "";
  if (!header.toLowerCase().startsWith("bearer ")) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

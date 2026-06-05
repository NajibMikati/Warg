/**
 * ──────────────────────────────────────────────────────────────────────────
 *  INTEGRITY MODULE — tamper-evident hash chaining
 * ──────────────────────────────────────────────────────────────────────────
 *
 * This module is what makes "verifiable, tamper-evident evidence" REAL. It is
 * intentionally isolated, dependency-free (beyond the schema + Web Crypto), and
 * independently unit-tested (see test/integrity.test.ts).
 *
 * THE MODEL — a hash chain (a minimal blockchain-style append-only log):
 *
 *   Each event carries:
 *     • prev_hash : the hash of the previous event in the same session
 *     • hash      : SHA-256 over this event's canonical content + prev_hash
 *
 *   Because each event's hash depends on the previous event's hash, the events
 *   form a linked chain:
 *
 *       e0.hash = H( canonical(e0) , prev=null )
 *       e1.hash = H( canonical(e1) , prev=e0.hash )
 *       e2.hash = H( canonical(e2) , prev=e1.hash )
 *
 *   To tamper with any field of any past event, an attacker would have to
 *   recompute that event's hash AND every subsequent event's hash. Verification
 *   recomputes the whole chain and flags the FIRST point where the stored hash
 *   disagrees with the recomputed hash, or where the linkage is broken.
 *
 * WHY CANONICAL SERIALIZATION MATTERS:
 *
 *   `{"a":1,"b":2}` and `{"b":2,"a":1}` are the same object but different bytes.
 *   A hash is over bytes, so we MUST serialize deterministically: fixed top-level
 *   key order (HASHABLE_EVENT_KEYS) and recursively sorted object keys inside
 *   the JSON fields. This guarantees that the SAME logical event always produces
 *   the SAME hash — in TypeScript today and in the future Python SDK.
 */

import { HASHABLE_EVENT_KEYS, type AgentEvent } from "./schema.js";

/**
 * Recursively produce a canonical, deterministic JSON string for any JSON value.
 * Object keys are sorted lexicographically at every level. Arrays preserve order
 * (order is meaningful). This is the cross-language serialization contract.
 */
export function canonicalize(value: unknown): string {
  return JSON.stringify(sortValue(value));
}

function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortValue);
  }
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      out[key] = sortValue((value as Record<string, unknown>)[key]);
    }
    return out;
  }
  // primitives (string | number | boolean | null) serialize as-is
  return value;
}

/**
 * Build the exact byte string that gets hashed for a single event.
 *
 * It is an array (NOT an object) of [key, canonicalValue] pairs in the FIXED
 * HASHABLE_EVENT_KEYS order. Using a fixed-order array — rather than relying on
 * object key order — removes any ambiguity about field ordering and makes the
 * contract trivial to reproduce in another language.
 *
 * `prev_hash` is taken from the explicit argument, NOT from event.prev_hash, so
 * the caller controls linkage and we can verify a chain by re-deriving prev_hash
 * from the actual predecessor.
 */
export function serializeForHash(
  event: AgentEvent,
  prevHash: string | null,
): string {
  const ordered = HASHABLE_EVENT_KEYS.map((key) => {
    if (key === "prev_hash") {
      return [key, prevHash];
    }
    return [key, (event as Record<string, unknown>)[key] ?? null];
  });
  return canonicalize(ordered);
}

/**
 * Low-level SHA-256 hex digest of a string, using Web Crypto (available in
 * modern Node, browsers, Deno, and edge runtimes — no Node-only `crypto`).
 */
export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return bufferToHex(digest);
}

function bufferToHex(buffer: ArrayBuffer): string {
  const view = new Uint8Array(buffer);
  let hex = "";
  for (let i = 0; i < view.length; i++) {
    hex += view[i]!.toString(16).padStart(2, "0");
  }
  return hex;
}

/**
 * computeHash — the canonical hash for an event given its predecessor's hash.
 *
 *   hash = SHA-256( serializeForHash(event, prevHash) )
 *
 * The returned hash does NOT depend on event.hash (excluded) and DOES depend on
 * prevHash (included), so it both fingerprints the event content and binds it to
 * its position in the chain.
 */
export async function computeHash(
  event: AgentEvent,
  prevHash: string | null,
): Promise<string> {
  return sha256Hex(serializeForHash(event, prevHash));
}

/**
 * Per-event verification result.
 */
export interface EventVerification {
  id: string;
  /** True iff the stored hash matches the recomputed hash AND linkage is intact. */
  valid: boolean;
  /** Human-readable reason when invalid. */
  reason?: string;
}

/**
 * Whole-chain verification result.
 */
export interface ChainVerification {
  /** True iff every event in the chain is valid. */
  valid: boolean;
  /** Per-event results, in input order. */
  events: EventVerification[];
  /**
   * Index of the FIRST broken event, or null if the chain is fully valid.
   * This is the "break point" — evidence after this point is suspect.
   */
  brokenAt: number | null;
}

/**
 * verifyChain — recompute the entire chain and report validity per event plus
 * the first break point.
 *
 * The events MUST be supplied in chain order (oldest first). For each event we:
 *
 *   1. Check linkage: event.prev_hash must equal the previous event's stored
 *      hash (or null for the first event). A mismatch means the chain was
 *      reordered, an event was inserted/removed, or prev_hash was altered.
 *
 *   2. Recompute the hash from the event's content + the EXPECTED prev_hash and
 *      compare it to the stored event.hash. A mismatch means a field was tampered
 *      with (or the hash itself was edited).
 *
 * NOTE: We verify linkage against the EXPECTED prev hash (the actual
 * predecessor's stored hash), so editing prev_hash to "cover up" a reorder still
 * fails the linkage check.
 */
export async function verifyChain(
  events: AgentEvent[],
): Promise<ChainVerification> {
  const results: EventVerification[] = [];
  let brokenAt: number | null = null;
  let expectedPrevHash: string | null = null;

  for (let i = 0; i < events.length; i++) {
    const event = events[i]!;
    let valid = true;
    let reason: string | undefined;

    // (1) Linkage check.
    if ((event.prev_hash ?? null) !== expectedPrevHash) {
      valid = false;
      reason = `broken linkage: prev_hash=${String(
        event.prev_hash,
      )} but expected ${String(expectedPrevHash)}`;
    }

    // (2) Content/hash check — recompute against the EXPECTED prev hash.
    if (valid) {
      const recomputed = await computeHash(event, expectedPrevHash);
      if (recomputed !== event.hash) {
        valid = false;
        reason = `hash mismatch: a field was tampered (stored=${String(
          event.hash,
        )}, recomputed=${recomputed})`;
      }
    }

    results.push({ id: event.id, valid, reason });
    if (!valid && brokenAt === null) {
      brokenAt = i;
    }

    // Advance linkage using the event's STORED hash. Even if this event is
    // invalid, subsequent events were chained off its stored hash, so we keep
    // following the stored chain to surface the true first break point.
    expectedPrevHash = event.hash;
  }

  return {
    valid: brokenAt === null,
    events: results,
    brokenAt,
  };
}

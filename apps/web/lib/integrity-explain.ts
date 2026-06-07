/**
 * Turn a raw verifyChain `reason` into a plain-English explanation of HOW an
 * event is tampered, instead of showing a bare hash. verifyChain emits two
 * shapes (see packages/core/src/integrity.ts):
 *
 *   "broken linkage: prev_hash=<stored> but expected <expected>"
 *   "hash mismatch: a field was tampered (stored=<stored>, recomputed=<recomputed>)"
 *
 * We keep the exact hashes available elsewhere (the Hash chain block shows
 * stored vs recomputed); this is the human sentence that leads the verdict.
 */

export type TamperKind = "linkage" | "content" | "unknown";

export interface IntegrityExplanation {
  kind: TamperKind;
  /** One short clause for the verdict line. */
  headline: string;
  /** A couple of sentences: what it means and what could have caused it. */
  body: string;
  /**
   * For a linkage break: the FULL hashes to compare (this event's recorded
   * predecessor vs the actual predecessor the chain expects). Lets the UI show
   * the meaningful comparison instead of stored-vs-recomputed, which for a
   * linkage break can look identical because the content is intact.
   */
  linkage?: { recorded: string; expected: string };
}

const SHORT = (h: string | null | undefined): string => {
  if (!h || h === "null") return "genesis";
  return h.length > 14 ? `${h.slice(0, 8)}…${h.slice(-4)}` : h;
};

/** Pull `key=value` out of a reason fragment (value runs to the next " " token). */
function field(reason: string, key: string): string | null {
  const m = reason.match(new RegExp(`${key}=([^\\s,)]+)`));
  return m ? m[1]! : null;
}

export function explainIntegrity(
  reason: string | undefined,
  valid: boolean | null,
): IntegrityExplanation {
  if (valid !== false) {
    return {
      kind: "unknown",
      headline: valid === null ? "Recomputing the hash chain" : "Hash chain intact",
      body:
        valid === null
          ? "Re-deriving every hash from the stored content to confirm nothing changed."
          : "The stored hash for this event matches a fresh recomputation, and it links cleanly to the event before it. Nothing was altered after recording.",
    };
  }

  const r = reason ?? "";

  if (r.startsWith("broken linkage")) {
    const recordedRaw = field(r, "prev_hash");
    const expectedRaw = r.match(/expected (\S+)/)?.[1] ?? null;
    const stored = SHORT(recordedRaw);
    const expected = SHORT(expectedRaw);
    return {
      kind: "linkage",
      headline: "This event does not link to the one before it",
      body:
        `Every event is sealed to the previous event's fingerprint. This event points back to ${stored}, ` +
        `but the actual previous event in the session has fingerprint ${expected}. ` +
        "That gap means an earlier event was changed, removed, or reordered, or two actions were recorded at the same instant and split the chain into two branches. The content itself may be fine; it is the position in the chain that no longer adds up.",
      linkage: {
        recorded: recordedRaw && recordedRaw !== "null" ? recordedRaw : "genesis",
        expected: expectedRaw && expectedRaw !== "null" ? expectedRaw : "genesis",
      },
    };
  }

  if (r.startsWith("hash mismatch")) {
    return {
      kind: "content",
      headline: "A field in this event was changed after it was recorded",
      body:
        "When the event was recorded, its fields were hashed into the fingerprint stored with it. " +
        "Re-hashing the content now produces a different fingerprint, which means one of the fields (the inputs, outcome, status, reasoning, or another) was edited after the fact. The original, sealed version no longer matches what is stored.",
    };
  }

  return {
    kind: "unknown",
    headline: "Hash chain broken",
    body:
      "The fingerprint recomputed from this event's stored content does not match what was sealed with it, so the event cannot be trusted as-is. Compare the stored and recomputed hashes below to see where it diverges.",
  };
}

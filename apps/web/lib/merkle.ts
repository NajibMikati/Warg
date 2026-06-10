/**
 * ──────────────────────────────────────────────────────────────────────────
 *  MERKLE ROOT — minimal, root only (v1: no inclusion proofs)
 * ──────────────────────────────────────────────────────────────────────────
 *
 * Checkpoints commit to the whole account with ONE hash: the Merkle root over
 * the latest event hash of every session (sorted by session_id by the caller
 * for determinism). Changing any session head — or removing or adding a
 * session — changes the root.
 *
 * Construction (deterministic, documented so a verifier can reproduce it):
 *   - leaf_i  = sha256("warg-leaf:" + value_i)
 *   - parent  = sha256("warg-node:" + left + right)   (hex strings concatenated)
 *   - an odd node at the end of a level is carried up unchanged
 *   - the empty set hashes to sha256("warg-empty")
 *
 * Domain-separated prefixes prevent a leaf value from being confused with an
 * interior node. Uses the same sha256Hex as the event chain.
 */

import { sha256Hex } from "@accountability/core";

export async function merkleRoot(values: string[]): Promise<string> {
  if (values.length === 0) return sha256Hex("warg-empty");
  let level = await Promise.all(values.map((v) => sha256Hex(`warg-leaf:${v}`)));
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      if (i + 1 < level.length) {
        next.push(await sha256Hex(`warg-node:${level[i]}${level[i + 1]}`));
      } else {
        next.push(level[i]!); // odd node carried up unchanged
      }
    }
    level = next;
  }
  return level[0]!;
}

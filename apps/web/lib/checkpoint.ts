/**
 * ──────────────────────────────────────────────────────────────────────────
 *  INTEGRITY CHECKPOINTS — signed snapshots, optionally anchored externally
 * ──────────────────────────────────────────────────────────────────────────
 *
 * A checkpoint freezes the account's whole evidence state into one signed
 * statement: the Merkle root over every session's chain head. Rewriting any
 * past event after a checkpoint would change a session head, change the
 * root, and disagree with the signed (and possibly externally anchored)
 * checkpoint.
 *
 * HONESTY: a checkpoint stored only in warg's own database proves internal
 * consistency, not independence. Independence comes from WARG_ANCHOR_URL:
 * the signed checkpoint JSON is POSTed to an external append-only location
 * the operator controls (a webhook, a repo, a timestamping service). The
 * anchor call is fire-and-forget and its outcome is recorded honestly in
 * publish_status.
 *
 * Created by the 6-hourly cron (/api/cron/checkpoint) and the console's
 * "Checkpoint now" button — both call createCheckpoint().
 */

import { canonicalize } from "@accountability/core";
import { getStore, type StoredCheckpoint } from "./store";
import { merkleRoot } from "./merkle";
import { signCanonical } from "./signing";

/** The exact payload the signature covers (canonicalized). */
export interface CheckpointPayload {
  account_id: string;
  created_at: string;
  root_hash: string;
  session_count: number;
  event_count: number;
}

export async function createCheckpoint(accountId: string): Promise<StoredCheckpoint> {
  const store = getStore();

  // Sorted by session_id so the same set of sessions always yields the same
  // leaf order and therefore the same root.
  const heads = (await store.sessionHeads(accountId)).sort((a, b) =>
    a.session_id.localeCompare(b.session_id),
  );
  const root = await merkleRoot(heads.map((h) => h.head_hash));

  const payload: CheckpointPayload = {
    account_id: accountId,
    created_at: new Date().toISOString(),
    root_hash: root,
    session_count: heads.length,
    event_count: heads.reduce((n, h) => n + h.event_count, 0),
  };
  const receipt = await signCanonical(canonicalize(payload));

  const row = await store.insertCheckpoint({
    account_id: accountId,
    created_at: payload.created_at, // the signature covers this exact timestamp
    root_hash: root,
    session_count: payload.session_count,
    event_count: payload.event_count,
    key_id: receipt.key_id,
    sig: receipt.sig,
    published: false,
    publish_status: process.env.WARG_ANCHOR_URL ? null : "no anchor configured",
  });

  // External anchoring: fire-and-forget, outcome recorded, never blocks.
  const anchorUrl = process.env.WARG_ANCHOR_URL;
  if (anchorUrl) {
    void (async () => {
      let status: string;
      let published = false;
      try {
        const res = await fetch(anchorUrl, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ...payload, key_id: receipt.key_id, sig: receipt.sig }),
        });
        published = res.ok;
        status = `HTTP ${res.status}`;
      } catch {
        status = "unreachable";
      }
      await store.setCheckpointPublishStatus(row.id, published, status).catch(() => {});
    })();
  }

  return row;
}

/**
 * The verify.mjs template shipped INSIDE every evidence bundle. This script
 * is the "verify without trusting warg" claim made literal: zero
 * dependencies, plain node, commented for an auditor who has never seen
 * warg. The deployment's public key is embedded at generation time so the
 * bundle is self-contained.
 *
 * Kept as a template string (not a .mjs file on disk) so the export path can
 * interpolate the key without a filesystem read at request time.
 */

export function renderVerifyScript(publicKeyB64: string): string {
  return `#!/usr/bin/env node
/*
 * verify.mjs — independent verification of a warg evidence bundle.
 *
 * Run from inside the unzipped bundle:   node verify.mjs
 * Requires only Node.js 18+ (no packages, no network, no warg).
 *
 * Three checks, in order:
 *   1. FILE HASHES    — every file listed in manifest.json hashes (SHA-256)
 *                       to exactly the value the manifest records.
 *   2. MANIFEST SIG   — the manifest itself carries an Ed25519 signature
 *                       over its canonical JSON form. It is verified against
 *                       the public key EMBEDDED in this script (printed
 *                       below), so a tamperer would have to alter this very
 *                       script in a way you can read and diff.
 *   3. HASH CHAINS    — every event in events.jsonl is re-hashed and linked
 *                       to its predecessor. Editing any field of any past
 *                       event breaks the chain at that exact event.
 *
 * Exit code 0 = everything verified. 1 = at least one check failed.
 */

import { createHash, createPublicKey, verify as edVerify } from "node:crypto";
import { readFileSync } from "node:fs";

/* The deployment's Ed25519 public key (base64, raw 32 bytes), embedded at
 * export time. Compare it out-of-band with GET /api/integrity/public-key on
 * the deployment, or with the key your organization has on file. */
const PUBLIC_KEY_B64 = "${publicKeyB64}";

/* The fixed key order of the hashing contract. An event's hash is SHA-256
 * over a canonical array of [key, value] pairs in THIS order, with object
 * keys sorted recursively. "hash" is excluded (a value cannot contain its
 * own hash); "prev_hash" is included (chain linkage). */
const HASHABLE_KEYS = [
  "id", "timestamp", "agent_id", "session_id", "action_type", "tool_name",
  "inputs", "reasoning", "authority", "outcome", "status", "metadata",
  "prev_hash",
];

/* ── canonical JSON: object keys sorted at every level, arrays in order ── */
function sortValue(v) {
  if (Array.isArray(v)) return v.map(sortValue);
  if (v !== null && typeof v === "object") {
    const out = {};
    for (const k of Object.keys(v).sort()) out[k] = sortValue(v[k]);
    return out;
  }
  return v;
}
const canonicalize = (v) => JSON.stringify(sortValue(v));

function serializeForHash(event, prevHash) {
  const ordered = HASHABLE_KEYS.map((k) =>
    k === "prev_hash" ? [k, prevHash] : [k, event[k] ?? null],
  );
  return canonicalize(ordered);
}

const sha256Hex = (s) => createHash("sha256").update(s).digest("hex");

function verifySignature(canonical, sigB64) {
  // Raw Ed25519 public keys are wrapped in the fixed SPKI DER prefix
  // (RFC 8410) so node:crypto can load them.
  const spkiPrefix = Buffer.from("302a300506032b6570032100", "hex");
  const key = createPublicKey({
    key: Buffer.concat([spkiPrefix, Buffer.from(PUBLIC_KEY_B64, "base64")]),
    format: "der",
    type: "spki",
  });
  return edVerify(null, Buffer.from(canonical, "utf8"), key, Buffer.from(sigB64, "base64"));
}

let failed = false;
const ok = (msg) => console.log("  ok    " + msg);
const bad = (msg) => { failed = true; console.log("  FAIL  " + msg); };

/* ── 1. Every file hashes to what the manifest recorded ────────────────── */
console.log("1. file hashes (manifest.json)");
const manifest = JSON.parse(readFileSync("manifest.json", "utf8"));
for (const [name, expected] of Object.entries(manifest.files)) {
  let actual;
  try {
    actual = createHash("sha256").update(readFileSync(name)).digest("hex");
  } catch {
    bad(name + ": file missing");
    continue;
  }
  if (actual === expected) ok(name);
  else bad(name + ": hash mismatch (file was altered after export)");
}

/* ── 2. The manifest signature verifies against the embedded key ───────── */
console.log("2. manifest signature (Ed25519, key_id " + manifest.key_id + ")");
if (manifest.public_key !== PUBLIC_KEY_B64) {
  bad("manifest public_key differs from the key embedded in this script");
} else {
  const { sig, ...unsigned } = manifest;
  if (verifySignature(canonicalize(unsigned), sig)) ok("signature valid");
  else bad("signature INVALID: the manifest does not match the deployment key");
}

/* ── 3. Recompute every session's hash chain from events.jsonl ─────────── */
console.log("3. hash chains (events.jsonl)");
const sessions = new Map(); // session_id -> events in file (= chain) order
for (const line of readFileSync("events.jsonl", "utf8").split("\\n")) {
  if (!line.trim()) continue;
  const e = JSON.parse(line);
  if (!sessions.has(e.session_id)) sessions.set(e.session_id, []);
  sessions.get(e.session_id).push(e);
}
let chainsOk = 0;
for (const [sessionId, events] of sessions) {
  let prev = null; // the first event of a session chains from null
  let broken = null;
  for (const e of events) {
    if ((e.prev_hash ?? null) !== prev) {
      broken = { id: e.id, why: "broken linkage (an event was inserted, removed, or reordered)" };
      break;
    }
    if (sha256Hex(serializeForHash(e, prev)) !== e.hash) {
      broken = { id: e.id, why: "hash mismatch (a field of this event was tampered with)" };
      break;
    }
    prev = e.hash;
  }
  if (broken) bad("session " + sessionId + " breaks at event " + broken.id + ": " + broken.why);
  else chainsOk++;
}
ok(chainsOk + " of " + sessions.size + " session chains fully valid");

console.log(failed ? "\\nRESULT: FAILED — this bundle is not trustworthy as-is." :
  "\\nRESULT: VERIFIED — file hashes, manifest signature, and hash chains all check out.");
process.exit(failed ? 1 : 0);
`;
}

/**
 * ──────────────────────────────────────────────────────────────────────────
 *  DEPLOYMENT SIGNING — Ed25519 receipts, checkpoints, export manifests
 * ──────────────────────────────────────────────────────────────────────────
 *
 * The hash chain proves order and integrity; a signature proves ORIGIN. One
 * Ed25519 keypair per deployment signs:
 *
 *   - receipts on approval_decision and compensation events
 *     (metadata.receipt = { key_id, sig }),
 *   - integrity checkpoints (lib/checkpoint.ts),
 *   - export-bundle manifests (/api/export).
 *
 * Every signature is over the JCS-style canonical form (canonicalize /
 * serializeForHash from @accountability/core) — NEVER plain JSON.stringify —
 * so a verifier in any language reproduces the exact signed bytes.
 *
 * KEY MATERIAL:
 *   - WARG_SIGNING_KEY (base64 of the 32-byte seed) wins when set.
 *   - Otherwise the key is generated once and persisted in signing_keys with
 *     the seed AES-256-GCM encrypted, so it survives serverless instances.
 *   - Without APP_ENCRYPTION_KEY (bare dev), an ephemeral per-process key is
 *     used and a warning logged: signatures still verify within the process
 *     but do not survive restarts.
 *
 * The seed is NEVER logged or returned; only key_id and the public key leave
 * the server (the public key is not a secret — verifiers need it).
 */

import {
  createPrivateKey,
  createPublicKey,
  createHash,
  generateKeyPairSync,
  sign as edSign,
  verify as edVerify,
  type KeyObject,
} from "node:crypto";
import {
  serializeForHash,
  type AgentEvent,
} from "@accountability/core";
import { getStore } from "./store";
import { encryptSecret, decryptSecret, isEncryptionConfigured } from "./crypto";

/* DER prefixes for raw Ed25519 key material (RFC 8410). */
const PKCS8_PREFIX = Buffer.from("302e020100300506032b657004220420", "hex");
const SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex");

export interface SigningKeypair {
  key_id: string;
  /** base64 raw 32-byte public key. */
  public_key: string;
  privateKey: KeyObject;
}

export interface Receipt {
  key_id: string;
  /** base64 Ed25519 signature. */
  sig: string;
}

function privateKeyFromSeed(seed: Buffer): KeyObject {
  return createPrivateKey({
    key: Buffer.concat([PKCS8_PREFIX, seed]),
    format: "der",
    type: "pkcs8",
  });
}

function rawPublicKey(privateKey: KeyObject): Buffer {
  const spki = createPublicKey(privateKey).export({ format: "der", type: "spki" });
  return Buffer.from(spki.subarray(spki.length - 32));
}

function keyIdOf(rawPub: Buffer): string {
  return `wk_${createHash("sha256").update(rawPub).digest("hex").slice(0, 16)}`;
}

function keypairFromSeed(seed: Buffer): SigningKeypair {
  if (seed.length !== 32) {
    throw new Error("Ed25519 seed must be exactly 32 bytes.");
  }
  const privateKey = privateKeyFromSeed(seed);
  const pub = rawPublicKey(privateKey);
  return { key_id: keyIdOf(pub), public_key: pub.toString("base64"), privateKey };
}

/** Extract the 32-byte seed from a generated key (last 32 bytes of PKCS8). */
function seedOf(privateKey: KeyObject): Buffer {
  const der = privateKey.export({ format: "der", type: "pkcs8" });
  return Buffer.from(der.subarray(der.length - 32));
}

let cached: SigningKeypair | null = null;

/**
 * The deployment keypair: env seed, then the persisted (encrypted) key, then
 * generate-and-persist. Cached per process.
 */
export async function getSigningKeypair(): Promise<SigningKeypair> {
  if (cached) return cached;

  const envSeed = process.env.WARG_SIGNING_KEY?.trim();
  if (envSeed) {
    cached = keypairFromSeed(Buffer.from(envSeed, "base64"));
    return cached;
  }

  if (!isEncryptionConfigured()) {
    // Bare dev: no way to persist the seed safely. Ephemeral per process.
    console.warn(
      "[warg:signing] APP_ENCRYPTION_KEY unset — using an ephemeral signing key (set WARG_SIGNING_KEY for stable signatures).",
    );
    cached = keypairFromSeed(seedOf(generateKeyPairSync("ed25519").privateKey));
    return cached;
  }

  const store = getStore();
  const existing = await store.getSigningKey();
  if (existing) {
    cached = keypairFromSeed(Buffer.from(decryptSecret(existing.encrypted_seed), "base64"));
    return cached;
  }

  // First boot: generate once and persist the ENCRYPTED seed.
  const seed = seedOf(generateKeyPairSync("ed25519").privateKey);
  const fresh = keypairFromSeed(seed);
  await store.insertSigningKey({
    keyId: fresh.key_id,
    encryptedSeed: encryptSecret(seed.toString("base64")),
    publicKey: fresh.public_key,
  });
  cached = fresh;
  return fresh;
}

/** Sign an already-canonicalized string. */
export async function signCanonical(canonical: string): Promise<Receipt> {
  const kp = await getSigningKeypair();
  const sig = edSign(null, Buffer.from(canonical, "utf8"), kp.privateKey);
  return { key_id: kp.key_id, sig: sig.toString("base64") };
}

/** Verify a signature over a canonical string against a base64 raw public key. */
export function verifyCanonical(
  canonical: string,
  sigB64: string,
  publicKeyB64: string,
): boolean {
  try {
    const pub = createPublicKey({
      key: Buffer.concat([SPKI_PREFIX, Buffer.from(publicKeyB64, "base64")]),
      format: "der",
      type: "spki",
    });
    return edVerify(
      null,
      Buffer.from(canonical, "utf8"),
      pub,
      Buffer.from(sigB64, "base64"),
    );
  } catch {
    return false;
  }
}

/**
 * Sign an event draft BEFORE sealing: the signature covers the same HASHABLE
 * keys via serializeForHash, with metadata.receipt absent (you cannot sign a
 * value that contains its own signature). The caller then puts the receipt
 * INSIDE metadata, so the event hash covers the receipt too.
 */
export async function signEventReceipt(
  draft: AgentEvent,
  prevHash: string | null,
): Promise<Receipt> {
  return signCanonical(serializeForHash(draft, prevHash));
}

/**
 * Verify a sealed event's metadata.receipt: strip the receipt, rebuild the
 * signed canonical form with the event's own prev_hash, and check the sig.
 */
export function verifyEventReceipt(event: AgentEvent, publicKeyB64: string): boolean {
  const meta = (event.metadata ?? {}) as Record<string, unknown>;
  const receipt = meta.receipt as Receipt | undefined;
  if (!receipt?.sig) return false;
  const { receipt: _omitted, ...rest } = meta;
  const unsigned = { ...event, metadata: rest } as AgentEvent;
  return verifyCanonical(
    serializeForHash(unsigned, event.prev_hash ?? null),
    receipt.sig,
    publicKeyB64,
  );
}

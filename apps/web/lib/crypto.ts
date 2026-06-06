/**
 * ──────────────────────────────────────────────────────────────────────────
 *  PROVIDER-KEY ENCRYPTION — AES-256-GCM (authenticated encryption)
 * ──────────────────────────────────────────────────────────────────────────
 *
 * Customers paste their real OpenAI/Anthropic keys so the gateway can forward
 * calls on their behalf. Those keys are SECRETS and must be encrypted at rest —
 * never stored or logged in plaintext.
 *
 * HOW IT WORKS:
 *   • App key: we derive a 32-byte key from the env var APP_ENCRYPTION_KEY by
 *     SHA-256 hashing it. This lets any sufficiently-random secret string work as
 *     the key regardless of its encoding/length. (A KMS-managed data key would be
 *     the next step up; this is a solid app-level scheme and the key never leaves
 *     the server's env.)
 *   • Cipher: AES-256-GCM. GCM is AEAD — it provides confidentiality AND
 *     integrity. If the stored ciphertext is tampered with, decryption FAILS
 *     (the auth tag won't verify) rather than returning garbage.
 *   • Stored format (base64 of): [12-byte random IV][16-byte GCM tag][ciphertext].
 *     A fresh random IV per encryption means encrypting the same key twice yields
 *     different ciphertext (no leakage of equality).
 *
 * Plaintext provider keys exist only transiently in memory at save time and at
 * forward time. They are NEVER written to logs, responses, or the DB.
 */

import crypto from "node:crypto";

const ALGO = "aes-256-gcm";
const IV_LEN = 12; // 96-bit IV is the GCM standard
const TAG_LEN = 16;

function appKey(): Buffer {
  const secret = process.env.APP_ENCRYPTION_KEY;
  if (!secret || secret.trim().length === 0) {
    throw new Error(
      "APP_ENCRYPTION_KEY is not set — cannot encrypt/decrypt provider keys.",
    );
  }
  // Derive a deterministic 32-byte key from the configured secret.
  return crypto.createHash("sha256").update(secret).digest();
}

export function isEncryptionConfigured(): boolean {
  return !!process.env.APP_ENCRYPTION_KEY?.trim();
}

/** Encrypt a plaintext secret. Returns base64(IV | tag | ciphertext). */
export function encryptSecret(plaintext: string): string {
  const iv = crypto.randomBytes(IV_LEN);
  const cipher = crypto.createCipheriv(ALGO, appKey(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, ciphertext]).toString("base64");
}

/** Decrypt a value produced by {@link encryptSecret}. Throws if tampered. */
export function decryptSecret(stored: string): string {
  const buf = Buffer.from(stored, "base64");
  const iv = buf.subarray(0, IV_LEN);
  const tag = buf.subarray(IV_LEN, IV_LEN + TAG_LEN);
  const ciphertext = buf.subarray(IV_LEN + TAG_LEN);
  const decipher = crypto.createDecipheriv(ALGO, appKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString(
    "utf8",
  );
}

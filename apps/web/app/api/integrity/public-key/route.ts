/**
 * PUBLIC SIGNING KEY — GET /api/integrity/public-key
 *
 * The deployment's Ed25519 public key, for verifying receipts, checkpoints,
 * and export manifests without trusting warg. Public by design: a verifier
 * needs it, and it is not a secret. The seed never leaves the server.
 */

import { NextResponse } from "next/server";
import { getSigningKeypair } from "@/lib/signing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  try {
    const kp = await getSigningKeypair();
    return NextResponse.json({
      key_id: kp.key_id,
      public_key: kp.public_key,
      algorithm: "Ed25519",
      encoding: "base64 raw 32-byte key; signatures are over the canonicalized payload",
    });
  } catch (err) {
    return NextResponse.json({ error: "signing_error", message: String(err) }, { status: 500 });
  }
}

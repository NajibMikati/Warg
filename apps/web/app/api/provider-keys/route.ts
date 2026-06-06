/**
 * PROVIDER KEYS API — /api/provider-keys
 *
 * Lets a workspace store the real OpenAI/Anthropic key the gateway forwards
 * with. The raw key is ENCRYPTED (AES-256-GCM) before it ever touches storage
 * and is NEVER returned or logged. GET only reports which providers are
 * configured (masked), never the key material.
 *
 * Admin-gated by the shared secret (no-op in dev when INGEST_SECRET is unset).
 */

import { NextResponse } from "next/server";
import { z } from "zod";
import { getStore } from "@/lib/store";
import { checkSecret } from "@/lib/auth";
import { encryptSecret, isEncryptionConfigured } from "@/lib/crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  account_id: z.string().min(1),
  provider: z.enum(["openai", "anthropic"]),
  key: z.string().min(8),
});

export async function GET(request: Request): Promise<NextResponse> {
  const accountId = new URL(request.url).searchParams.get("account_id") ?? "default";
  try {
    const configured = await getStore().listProviderKeys(accountId);
    return NextResponse.json({ providers: configured });
  } catch (err) {
    return NextResponse.json({ error: "store_error", message: String(err) }, { status: 500 });
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  if (!checkSecret(request).ok) {
    return NextResponse.json(
      { error: "unauthorized", message: "Invalid or missing Bearer secret." },
      { status: 401 },
    );
  }
  if (!isEncryptionConfigured()) {
    return NextResponse.json(
      {
        error: "encryption_unconfigured",
        message:
          "Secure key storage is not configured for this deployment. Set APP_ENCRYPTION_KEY.",
      },
      { status: 500 },
    );
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "validation_failed", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const { account_id, provider, key } = parsed.data;
  try {
    // Encrypt BEFORE persisting; the plaintext key never leaves this scope.
    const encryptedKey = encryptSecret(key.trim());
    const ok = await getStore().saveProviderKey({
      accountSlug: account_id,
      provider,
      encryptedKey,
    });
    if (!ok) {
      return NextResponse.json({ error: "unknown_account" }, { status: 404 });
    }
    return NextResponse.json({ ok: true, provider, saved: true }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: "store_error", message: String(err) }, { status: 500 });
  }
}

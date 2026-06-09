/**
 * COMPENSATION WEBHOOK CONFIG — /api/compensation-endpoints
 *
 * GET  ?account_id=                  → current config (URL + last-4 hint only).
 * POST { account_id?, url }          → save the endpoint. The signing secret is
 *                                      GENERATED server-side, encrypted at rest,
 *                                      and returned in plaintext EXACTLY ONCE.
 * POST { account_id?, enabled }      → toggle without re-issuing the secret.
 *
 * The decrypted secret only ever exists transiently inside the execute/test
 * paths. Writes guarded by the console admin gate (INGEST_SECRET; open in dev).
 */

import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getStore } from "@/lib/store";
import { checkSecret } from "@/lib/auth";
import { encryptSecret, isEncryptionConfigured } from "@/lib/crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse> {
  const accountId = new URL(request.url).searchParams.get("account_id") ?? "default";
  try {
    const endpoint = await getStore().getCompensationEndpoint(accountId);
    if (!endpoint) return NextResponse.json({ endpoint: null });
    // Never return the ciphertext (or anything derived from the secret).
    const { encrypted_signing_secret: _s, ...pub } = endpoint;
    return NextResponse.json({ endpoint: pub });
  } catch (err) {
    return NextResponse.json({ error: "store_error", message: String(err) }, { status: 500 });
  }
}

const Body = z
  .object({
    account_id: z.string().min(1).optional(),
    url: z.string().url().max(500).optional(),
    enabled: z.boolean().optional(),
  })
  .refine((b) => b.url !== undefined || b.enabled !== undefined, {
    message: "Provide url (save) or enabled (toggle).",
  });

export async function POST(request: Request): Promise<NextResponse> {
  if (!checkSecret(request).ok) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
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
      { error: "invalid_body", issues: parsed.error.issues },
      { status: 400 },
    );
  }
  const accountSlug = parsed.data.account_id ?? "default";
  const store = getStore();

  try {
    // Toggle-only: keep the existing URL + secret.
    if (parsed.data.url === undefined) {
      const ok = await store.setCompensationEndpointEnabled(accountSlug, parsed.data.enabled!);
      if (!ok) return NextResponse.json({ error: "not_found" }, { status: 404 });
      return NextResponse.json({ ok: true, enabled: parsed.data.enabled });
    }

    // Save: generate a fresh signing secret server-side.
    if (!isEncryptionConfigured()) {
      return NextResponse.json(
        { error: "encryption_unconfigured", message: "APP_ENCRYPTION_KEY is not set." },
        { status: 503 },
      );
    }
    const secret = `whsec_${randomBytes(24).toString("hex")}`;
    const endpoint = await store.saveCompensationEndpoint({
      accountSlug,
      url: parsed.data.url,
      encryptedSigningSecret: encryptSecret(secret),
      secretHint: secret.slice(-4),
      enabled: parsed.data.enabled ?? true,
    });
    if (!endpoint) {
      return NextResponse.json(
        { error: "unknown_account", message: `No account "${accountSlug}".` },
        { status: 404 },
      );
    }
    // The plaintext secret is returned exactly once here and never persisted.
    return NextResponse.json({ ok: true, endpoint, signing_secret: secret }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: "store_error", message: String(err) }, { status: 500 });
  }
}

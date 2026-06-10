/**
 * CONNECTOR CREDENTIALS — /api/connectors
 *
 * GET  ?account_id=        → list connectors (provider + last-4 hint only).
 * POST { account_id?, provider, key } → save a connector credential.
 *
 * The key is encrypted with AES-256-GCM (encryptSecret) before it touches the
 * store; only a last-4 hint is ever returned. Decryption happens exclusively
 * inside the execute path (lib/executors/registry.ts). Writes are guarded by
 * the same admin gate as the rest of the console (INGEST_SECRET; open in dev).
 */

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
    const connectors = await getStore().listConnectors(accountId);
    return NextResponse.json({ connectors });
  } catch (err) {
    return NextResponse.json({ error: "store_error", message: String(err) }, { status: 500 });
  }
}

/*
 * Two credential shapes:
 *   stripe — a single restricted key, hint = last 4.
 *   slack  — { bot_token, signing_secret, channel_id } encrypted as ONE JSON
 *            blob; hint = channel_id (an identifier, not secret material).
 */
const SaveBody = z.discriminatedUnion("provider", [
  z.object({
    account_id: z.string().min(1).optional(),
    provider: z.literal("stripe"),
    key: z.string().min(8).max(300),
  }),
  z.object({
    account_id: z.string().min(1).optional(),
    provider: z.literal("slack"),
    slack: z.object({
      bot_token: z.string().min(8).max(300).startsWith("xoxb-"),
      signing_secret: z.string().min(8).max(200),
      channel_id: z.string().min(4).max(60),
    }),
  }),
]);

export async function POST(request: Request): Promise<NextResponse> {
  if (!checkSecret(request).ok) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!isEncryptionConfigured()) {
    return NextResponse.json(
      { error: "encryption_unconfigured", message: "APP_ENCRYPTION_KEY is not set." },
      { status: 503 },
    );
  }
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const parsed = SaveBody.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_body", issues: parsed.error.issues },
      { status: 400 },
    );
  }
  const accountSlug = parsed.data.account_id ?? "default";
  const { provider } = parsed.data;
  const plaintext =
    parsed.data.provider === "stripe" ? parsed.data.key : JSON.stringify(parsed.data.slack);
  // Stripe hint = last 4 of the key; Slack hint = the channel id (never secret).
  const keyHint =
    parsed.data.provider === "stripe" ? parsed.data.key.slice(-4) : parsed.data.slack.channel_id;
  try {
    const connector = await getStore().saveConnector({
      accountSlug,
      provider,
      encryptedCredentials: encryptSecret(plaintext),
      keyHint,
    });
    if (!connector) {
      return NextResponse.json(
        { error: "unknown_account", message: `No account "${accountSlug}".` },
        { status: 404 },
      );
    }
    // Hint only — the raw key is never echoed back or logged.
    return NextResponse.json({ ok: true, connector }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: "store_error", message: String(err) }, { status: 500 });
  }
}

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
 * Credential shapes. Each connector persists ONLY its own declared keys, all
 * the CUSTOMER's own, encrypted as one blob (single key for Stripe; a JSON map
 * for the rest). The hint is always a non-secret identifier.
 *   stripe   — a single restricted key, hint = last 4.
 *   slack    — { bot_token, signing_secret, channel_id }, hint = channel_id.
 *   github   — { token }, hint = last 4 of the token.
 *   shopify  — { shop, access_token }, hint = shop domain.
 *   postgres — { connection_string }, hint = host (never the password).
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
  z.object({
    account_id: z.string().min(1).optional(),
    provider: z.literal("github"),
    config: z.object({ token: z.string().min(8).max(300) }),
  }),
  z.object({
    account_id: z.string().min(1).optional(),
    provider: z.literal("shopify"),
    config: z.object({
      shop: z.string().min(4).max(120),
      access_token: z.string().min(8).max(300),
    }),
  }),
  z.object({
    account_id: z.string().min(1).optional(),
    provider: z.literal("postgres"),
    config: z.object({ connection_string: z.string().min(12).max(500) }),
  }),
]);

/** A non-secret hint for a native connector blob (never password material). */
function nativeHint(data: { provider: string; config: Record<string, string> }): string {
  if (data.provider === "github") return data.config.token.slice(-4);
  if (data.provider === "shopify") return data.config.shop;
  if (data.provider === "postgres") {
    const m = /@([^/:]+)/.exec(data.config.connection_string);
    return m ? m[1]! : "database";
  }
  return "";
}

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
  let plaintext: string;
  let keyHint: string;
  if (parsed.data.provider === "stripe") {
    plaintext = parsed.data.key;
    keyHint = parsed.data.key.slice(-4); // last 4 of the key
  } else if (parsed.data.provider === "slack") {
    plaintext = JSON.stringify(parsed.data.slack);
    keyHint = parsed.data.slack.channel_id; // the channel id (never secret)
  } else {
    plaintext = JSON.stringify(parsed.data.config);
    keyHint = nativeHint(parsed.data);
  }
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

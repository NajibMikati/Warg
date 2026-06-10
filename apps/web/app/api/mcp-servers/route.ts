/**
 * MCP SERVERS — /api/mcp-servers
 *
 * GET  ?account_id=  → list registered MCP servers (auth hint only).
 * POST { ... }       → register or update a server (upsert by account + slug).
 *
 * Upstream auth (bearer token or JSON header map) is encrypted with
 * AES-256-GCM before it touches the store; only a last-4 hint is ever
 * returned. Decryption happens exclusively in the proxy's forward path
 * (lib/mcp.ts). Writes are guarded by the console admin gate.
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
    const servers = await getStore().listMcpServers(accountId);
    return NextResponse.json({ servers });
  } catch (err) {
    return NextResponse.json({ error: "store_error", message: String(err) }, { status: 500 });
  }
}

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,62}$/;

const SaveBody = z.object({
  account_id: z.string().min(1).optional(),
  slug: z.string().regex(SLUG_RE, "Slug must be lowercase letters, digits, and dashes."),
  name: z.string().min(1).max(120),
  upstream_url: z.string().url(),
  /** Bearer token or a JSON header map; omitted = keep the stored auth. */
  auth: z.string().min(1).max(4000).nullish(),
  /** Explicitly clear the stored auth. */
  clear_auth: z.boolean().optional(),
  default_agent_id: z.string().max(120).nullish(),
  record_full_traffic: z.boolean().optional(),
  // The proxy route runs with maxDuration = 60; holds past 50s would be
  // killed mid-hold by the platform, so 50 is the hard ceiling.
  hold_window_seconds: z.number().int().min(5).max(50).optional(),
  enabled: z.boolean().optional(),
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
  const parsed = SaveBody.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_body", issues: parsed.error.issues },
      { status: 400 },
    );
  }
  const b = parsed.data;
  const accountSlug = b.account_id ?? "default";

  // Only touch stored auth when the caller sent it (or asked to clear it).
  let encryptedAuth: string | null | undefined = undefined;
  let authHint: string | null | undefined = undefined;
  if (b.clear_auth) {
    encryptedAuth = null;
    authHint = null;
  } else if (typeof b.auth === "string" && b.auth.trim().length > 0) {
    if (!isEncryptionConfigured()) {
      return NextResponse.json(
        { error: "encryption_unconfigured", message: "APP_ENCRYPTION_KEY is not set." },
        { status: 503 },
      );
    }
    const trimmed = b.auth.trim();
    encryptedAuth = encryptSecret(trimmed);
    authHint = trimmed.slice(-4);
  }

  try {
    const server = await getStore().saveMcpServer({
      accountSlug,
      slug: b.slug,
      name: b.name,
      upstreamUrl: b.upstream_url,
      encryptedAuth,
      authHint,
      defaultAgentId: b.default_agent_id ?? null,
      recordFullTraffic: b.record_full_traffic ?? false,
      holdWindowSeconds: b.hold_window_seconds ?? 50,
      enabled: b.enabled ?? true,
    });
    // Hint only — the raw auth is never echoed back or logged.
    return NextResponse.json({ ok: true, server }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: "store_error", message: String(err) }, { status: 500 });
  }
}

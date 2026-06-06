/**
 * API KEYS — /api/keys  (per-account workspace keys)
 *
 * GET    ?account_id=<slug>  → list an account's keys (prefix/label/usage only;
 *                              never the hash or raw key).
 * POST   { account_id?, label? } → create a key. Returns the RAW key ONCE.
 * DELETE ?id=&account_id=    → revoke a key.
 *
 * Guarded by the existing admin gate (INGEST_SECRET). In dev (secret unset) the
 * gate is a no-op so the console can manage keys without credentials — matching
 * the project's open-ingest v0 posture. Raw keys are shown once and never stored.
 */

import { NextResponse } from "next/server";
import { z } from "zod";
import { getStore } from "@/lib/store";
import { checkSecret } from "@/lib/auth";
import { generateApiKey } from "@/lib/api-key";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function adminGate(request: Request): boolean {
  return checkSecret(request).ok;
}

export async function GET(request: Request): Promise<NextResponse> {
  if (!adminGate(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const accountId = new URL(request.url).searchParams.get("account_id") ?? "default";
  try {
    const keys = await getStore().listApiKeys(accountId);
    return NextResponse.json({ keys });
  } catch (err) {
    return NextResponse.json({ error: "store_error", message: String(err) }, { status: 500 });
  }
}

const CreateBody = z.object({
  account_id: z.string().min(1).optional(),
  label: z.string().max(120).optional(),
});

export async function POST(request: Request): Promise<NextResponse> {
  if (!adminGate(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let json: unknown = {};
  try {
    json = await request.json();
  } catch {
    /* empty body is fine — defaults apply */
  }
  const parsed = CreateBody.safeParse(json ?? {});
  if (!parsed.success) {
    return NextResponse.json(
      { error: "validation_failed", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const accountSlug = parsed.data.account_id ?? "default";
  try {
    const { raw, hash, prefix } = await generateApiKey();
    const stored = await getStore().createApiKey({
      accountSlug,
      keyHash: hash,
      keyPrefix: prefix,
      label: parsed.data.label ?? null,
    });
    if (!stored) {
      return NextResponse.json(
        { error: "unknown_account", message: `No account "${accountSlug}".` },
        { status: 404 },
      );
    }
    // The RAW key is returned exactly once here and never persisted.
    return NextResponse.json({ ok: true, key: { ...stored, raw } }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: "store_error", message: String(err) }, { status: 500 });
  }
}

export async function DELETE(request: Request): Promise<NextResponse> {
  if (!adminGate(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  const accountId = url.searchParams.get("account_id") ?? "default";
  if (!id) {
    return NextResponse.json({ error: "missing_param", message: "id is required." }, { status: 400 });
  }
  try {
    const ok = await getStore().revokeApiKey(id, accountId);
    if (!ok) return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: "store_error", message: String(err) }, { status: 500 });
  }
}

/**
 * INTEGRITY CHECKPOINTS — /api/checkpoints
 *
 * GET  ?account_id=   → recent checkpoints (newest first).
 * POST { account_id? } → "Checkpoint now": create one signed checkpoint.
 *
 * The checkpoint is the Merkle root over every session's chain head, signed
 * with the deployment key (lib/checkpoint.ts). With WARG_ANCHOR_URL set the
 * signed JSON is also POSTed to the external anchor, fire-and-forget.
 */

import { NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import { checkSecret } from "@/lib/auth";
import { createCheckpoint } from "@/lib/checkpoint";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse> {
  const accountId = new URL(request.url).searchParams.get("account_id") ?? "default";
  try {
    const checkpoints = await getStore().listCheckpoints(accountId, 20);
    return NextResponse.json({
      checkpoints,
      anchor_configured: Boolean(process.env.WARG_ANCHOR_URL),
    });
  } catch (err) {
    return NextResponse.json({ error: "store_error", message: String(err) }, { status: 500 });
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  if (!checkSecret(request).ok) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  let accountId = "default";
  try {
    const body = (await request.json()) as { account_id?: string };
    if (body?.account_id) accountId = body.account_id;
  } catch {
    /* empty body is fine */
  }
  try {
    const checkpoint = await createCheckpoint(accountId);
    return NextResponse.json({ ok: true, checkpoint }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: "checkpoint_failed", message: String(err) }, { status: 500 });
  }
}

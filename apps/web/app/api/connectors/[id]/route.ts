/**
 * CONNECTOR CREDENTIALS — DELETE /api/connectors/[id]
 *
 * Removes one connector credential (scoped to its account). Guarded by the
 * console admin gate (INGEST_SECRET; open in dev).
 */

import { NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import { checkSecret } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(
  request: Request,
  { params }: { params: { id: string } },
): Promise<NextResponse> {
  if (!checkSecret(request).ok) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const accountId = new URL(request.url).searchParams.get("account_id") ?? "default";
  try {
    const removed = await getStore().deleteConnector(params.id, accountId);
    if (!removed) return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: "store_error", message: String(err) }, { status: 500 });
  }
}

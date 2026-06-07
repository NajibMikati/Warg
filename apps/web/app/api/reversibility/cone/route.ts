import { NextResponse } from "next/server";
import { buildUndoCone } from "@/lib/reversibility";

export const dynamic = "force-dynamic";

/**
 * GET — the causal cone for one event: the action plus exactly the downstream
 * actions that depend on it, in reverse causal (undo) order. Read-only preview
 * shown before an undo is executed.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const accountId = url.searchParams.get("account_id") ?? "default";
  const eventId = url.searchParams.get("event_id");
  if (!eventId) {
    return NextResponse.json({ error: "missing_event_id" }, { status: 400 });
  }
  try {
    const cone = await buildUndoCone(accountId, eventId);
    if (!cone) return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.json(cone);
  } catch (err) {
    return NextResponse.json(
      { error: "cone_failed", message: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}

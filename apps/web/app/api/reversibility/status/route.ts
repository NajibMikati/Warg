import { NextResponse } from "next/server";
import { eventReversibility } from "@/lib/reversibility";

export const dynamic = "force-dynamic";

/** GET — reversibility status for one event (badge + undo affordance + links). */
export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const accountId = url.searchParams.get("account_id") ?? "default";
  const eventId = url.searchParams.get("event_id");
  if (!eventId) return NextResponse.json({ error: "missing_event_id" }, { status: 400 });
  try {
    const status = await eventReversibility(accountId, eventId);
    if (!status) return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.json(status);
  } catch (err) {
    return NextResponse.json(
      { error: "status_failed", message: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}

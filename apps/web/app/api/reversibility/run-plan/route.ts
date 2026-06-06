import { NextResponse } from "next/server";
import { buildRunPlan } from "@/lib/reversibility";

export const dynamic = "force-dynamic";

/** GET — the ordered reverse-run plan for a session (for the confirm drawer). */
export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const accountId = url.searchParams.get("account_id") ?? "default";
  const sessionId = url.searchParams.get("session_id");
  if (!sessionId) return NextResponse.json({ error: "missing_session_id" }, { status: 400 });
  try {
    const plan = await buildRunPlan(accountId, sessionId);
    return NextResponse.json(plan);
  } catch (err) {
    return NextResponse.json(
      { error: "plan_failed", message: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}

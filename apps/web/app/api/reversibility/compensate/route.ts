import { NextResponse } from "next/server";
import { z } from "zod";
import { checkSecret } from "@/lib/auth";
import { compensateEvent } from "@/lib/reversibility";

export const dynamic = "force-dynamic";

const Body = z.object({
  account_id: z.string().min(1).default("default"),
  event_id: z.string().min(1),
  /** Optional manual compensation note for irreversible actions. */
  note: z.string().optional(),
});

/**
 * POST — compensate a single event. Idempotent + retryable: a completed/pending
 * compensation short-circuits. The reversal runs through the policy engine and
 * is recorded as a linked, hash-chained event.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const gate = checkSecret(request);
  if (!gate.ok) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body", issues: parsed.error.issues }, { status: 400 });
  }
  try {
    const result = await compensateEvent(parsed.data.account_id, parsed.data.event_id, {
      manualNote: parsed.data.note,
    });
    const code = result.status === "not_found" ? 404 : result.status === "not_compensable" ? 400 : 200;
    return NextResponse.json(result, { status: code });
  } catch (err) {
    return NextResponse.json(
      { error: "compensate_failed", message: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}

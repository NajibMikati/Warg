import { NextResponse } from "next/server";
import { z } from "zod";
import { checkSecret } from "@/lib/auth";
import { reverseCone } from "@/lib/reversibility";

export const dynamic = "force-dynamic";

const Body = z.object({
  account_id: z.string().min(1).default("default"),
  event_id: z.string().min(1),
});

/**
 * POST — causal-consistent rollback of one action's cone: undo each dependent in
 * reverse causal order, then the action itself. Each compensation is governed,
 * idempotent, and hash-chained; the rollback stops safely at the first failed or
 * hard-blocked step (never a half-undone cone).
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
    const result = await reverseCone(parsed.data.account_id, parsed.data.event_id);
    if (!result) return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: "reverse_failed", message: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}

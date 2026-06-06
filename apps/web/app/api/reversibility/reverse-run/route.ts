import { NextResponse } from "next/server";
import { z } from "zod";
import { checkSecret } from "@/lib/auth";
import { reverseRun } from "@/lib/reversibility";

export const dynamic = "force-dynamic";

const Body = z.object({
  account_id: z.string().min(1).default("default"),
  session_id: z.string().min(1),
});

/**
 * POST — reverse a whole run: compensate undoable steps in reverse causal order,
 * stopping at the pivot. Each compensation is idempotent and recorded.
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
    const result = await reverseRun(parsed.data.account_id, parsed.data.session_id);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: "reverse_failed", message: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}

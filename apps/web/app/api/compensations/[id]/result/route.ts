/**
 * SDK COMPENSATION RESULT — POST /api/compensations/[id]/result
 *
 * The SDK reports the outcome of a claimed job. The server settles the job
 * (idempotently: only the first report wins), records the compensation or a
 * compensation_failed event through the same recordCompensation ->
 * appendToSession path as every other write, and RESUMES the paused cone on
 * success (or stops it on failure, consistent with stop-at-first-failure).
 */

import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveIngestAccount } from "@/lib/auth";
import { completeSdkJob } from "@/lib/reversibility";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  executed: z.boolean(),
  outcome: z.record(z.unknown()).optional(),
  error: z.string().max(2000).optional(),
});

export async function POST(
  request: Request,
  { params }: { params: { id: string } },
): Promise<NextResponse> {
  const auth = await resolveIngestAccount(request);
  if (!auth.ok || !auth.accountId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_body", issues: parsed.error.issues },
      { status: 400 },
    );
  }
  try {
    const result = await completeSdkJob(auth.accountId, params.id, parsed.data);
    if (!result.ok && result.status === "not_found") {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    return NextResponse.json({
      ok: result.ok,
      status: result.status,
      ...(result.resumed
        ? {
            cone: {
              stopped: result.resumed.stopped,
              waiting: result.resumed.waiting ?? false,
              compensated: result.resumed.compensated.length,
            },
          }
        : {}),
    });
  } catch (err) {
    return NextResponse.json(
      { error: "result_failed", message: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}

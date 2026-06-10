/**
 * EVIDENCE EXPORT — POST /api/export
 *
 * Body: { account_id?, agent_ids?, from, to } (ISO timestamps, inclusive).
 * Returns the zip bundle built by lib/export-bundle.ts: full sessions in
 * chain order, recomputed verification, decision and reversal logs, the
 * policy snapshot, checkpoints, a printable report, a signed manifest, and
 * the zero-dependency verify.mjs. Read-only: export never mutates events.
 * Capped at 50k events with a clear 413 above it.
 */

import { NextResponse } from "next/server";
import { z } from "zod";
import { checkSecret } from "@/lib/auth";
import { buildEvidenceBundle, ExportTooLargeError } from "@/lib/export-bundle";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const Body = z.object({
  account_id: z.string().min(1).optional(),
  agent_ids: z.array(z.string().min(1)).max(50).optional(),
  from: z.string().datetime({ offset: true }),
  to: z.string().datetime({ offset: true }),
});

export async function POST(request: Request): Promise<Response> {
  if (!checkSecret(request).ok) {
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
  const { from, to } = parsed.data;
  if (from > to) {
    return NextResponse.json(
      { error: "invalid_range", message: "from must be before to." },
      { status: 400 },
    );
  }

  try {
    const bundle = await buildEvidenceBundle({
      accountId: parsed.data.account_id ?? "default",
      agentIds: parsed.data.agent_ids,
      from,
      to,
    });
    return new Response(new Uint8Array(bundle.zip), {
      status: 200,
      headers: {
        "content-type": "application/zip",
        "content-disposition": `attachment; filename="${bundle.filename}"`,
        "x-warg-events": String(bundle.totals.events),
        "x-warg-sessions": String(bundle.totals.sessions),
      },
    });
  } catch (err) {
    if (err instanceof ExportTooLargeError) {
      return NextResponse.json({ error: "export_too_large", message: err.message }, { status: 413 });
    }
    return NextResponse.json({ error: "export_failed", message: String(err) }, { status: 500 });
  }
}

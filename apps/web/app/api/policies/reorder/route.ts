/**
 * POLICIES REORDER — /api/policies/reorder
 *
 * Rules are evaluated top-down (first match wins), so order matters. The Rules
 * list lets you drag rows; on drop it sends the full ordered list of ids and we
 * persist `priority = index`. Protected by the shared secret like other writes.
 */

import { NextResponse } from "next/server";
import { z } from "zod";
import { getStore } from "@/lib/store";
import { checkSecret } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  account_id: z.string().min(1).optional(),
  order: z.array(z.string().min(1)).min(1),
});

export async function POST(request: Request): Promise<NextResponse> {
  if (!checkSecret(request).ok) {
    return NextResponse.json(
      { error: "unauthorized", message: "Invalid or missing Bearer secret." },
      { status: 401 },
    );
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json(
      { error: "invalid_json", message: "Request body is not valid JSON." },
      { status: 400 },
    );
  }

  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "validation_failed", message: "Reorder failed validation.", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const accountId = parsed.data.account_id ?? "default";
  try {
    const store = getStore();
    // Sequential: the local-file store rewrites the whole file per update, so
    // parallel writes would race and lose updates. Supabase is per-row, so this
    // is correct and cheap for both backends.
    let i = 0;
    for (const id of parsed.data.order) {
      await store.updatePolicy(id, accountId, { priority: i });
      i += 1;
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: "store_error", message: String(err) }, { status: 500 });
  }
}

/**
 * CHECKPOINT CRON — GET /api/cron/checkpoint  (vercel.json: every 6 hours)
 *
 * Creates one signed integrity checkpoint per account. Vercel cron invokes
 * this with GET and, when CRON_SECRET is set, an Authorization: Bearer
 * header — verified here so the endpoint cannot be triggered by strangers.
 */

import { NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import { createCheckpoint } from "@/lib/checkpoint";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request): Promise<NextResponse> {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  try {
    const accounts = await getStore().listAccounts();
    const slugs = accounts.length > 0 ? accounts.map((a) => a.slug) : ["default"];
    const results: { account: string; root_hash: string }[] = [];
    for (const slug of slugs) {
      const cp = await createCheckpoint(slug);
      results.push({ account: slug, root_hash: cp.root_hash });
    }
    return NextResponse.json({ ok: true, checkpoints: results });
  } catch (err) {
    return NextResponse.json({ error: "checkpoint_failed", message: String(err) }, { status: 500 });
  }
}

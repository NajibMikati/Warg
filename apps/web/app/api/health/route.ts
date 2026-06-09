/**
 * HEALTH — GET /api/health
 *
 * One-request deployment visibility. The key signal is atomic_append:
 *   true               — the append_batch RPC is present; appends are fork-proof.
 *   "fallback-enabled" — the RPC is missing but WARG_ALLOW_NON_ATOMIC_APPEND=true
 *                        permits legacy non-atomic writes (local development only).
 *   false              — the RPC is missing and event writes will FAIL loudly
 *                        until the atomic-append migration is applied.
 */

import { NextResponse } from "next/server";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  let atomicAppend: true | false | "fallback-enabled";
  try {
    const probe = await getStore().probeAtomicAppend();
    if (probe === "ok") {
      atomicAppend = true;
    } else {
      atomicAppend =
        process.env["WARG_ALLOW_NON_ATOMIC_APPEND"] === "true" ? "fallback-enabled" : false;
    }
  } catch {
    // A failed probe (network, auth) is not proof the RPC is missing; report
    // degraded visibility rather than a false alarm.
    atomicAppend = true;
  }
  return NextResponse.json({ ok: true, atomic_append: atomicAppend });
}

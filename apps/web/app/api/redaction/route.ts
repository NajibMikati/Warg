/**
 * REDACTION CONFIG API — /api/redaction
 *
 * GET ?account_id=  → the account's RedactionConfig, merged over the built-in
 *   defaults so the console always renders every detector with a real state.
 * PUT { account_id, config } → replace the config. Protected by the shared
 *   secret (when INGEST_SECRET is set), like the policies and trust writers.
 *
 * Redaction is applied in the recording helper BEFORE hashing; this endpoint
 * only stores configuration. There is never any raw value to read here.
 */

import { NextResponse } from "next/server";
import { z } from "zod";
import { DEFAULT_REDACTION_CONFIG, BUILTIN_DETECTORS, type RedactionConfig } from "@accountability/core";
import { getStore } from "@/lib/store";
import { checkSecret } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DetectorKey = z.enum(BUILTIN_DETECTORS as [string, ...string[]]);
const ConfigSchema = z.object({
  detectors: z.record(DetectorKey, z.boolean()).default({}),
  custom: z
    .array(
      z.object({
        name: z.string().min(1).max(60),
        target: z.string().max(200).optional(),
        pattern: z.string().max(400).optional(),
      }),
    )
    .default([]),
});

/** Merge a stored config over the defaults so every detector has a state. */
function withDefaults(config: RedactionConfig | null): RedactionConfig {
  return {
    detectors: { ...DEFAULT_REDACTION_CONFIG.detectors, ...(config?.detectors ?? {}) },
    custom: config?.custom ?? [],
  };
}

export async function GET(request: Request): Promise<NextResponse> {
  const accountId = new URL(request.url).searchParams.get("account_id") ?? "default";
  try {
    const stored = await getStore().getRedactionConfig(accountId);
    return NextResponse.json({ config: withDefaults(stored), defaulted: stored === null });
  } catch (err) {
    return NextResponse.json({ error: "store_error", message: String(err) }, { status: 500 });
  }
}

const Body = z.object({
  account_id: z.string().min(1).default("default"),
  config: ConfigSchema,
});

export async function PUT(request: Request): Promise<NextResponse> {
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
    return NextResponse.json({ error: "invalid_body", issues: parsed.error.issues }, { status: 400 });
  }
  try {
    await getStore().saveRedactionConfig(parsed.data.account_id, parsed.data.config as RedactionConfig);
    return NextResponse.json({ ok: true, config: withDefaults(parsed.data.config as RedactionConfig) });
  } catch (err) {
    return NextResponse.json({ error: "store_error", message: String(err) }, { status: 500 });
  }
}

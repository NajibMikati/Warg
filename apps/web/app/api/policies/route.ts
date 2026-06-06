/**
 * POLICIES API — /api/policies
 *
 * GET ?account_id=default  → list active rules for an account. The SDK fetches
 *   this to populate its in-memory PolicyEngine; the console renders it too.
 *   Open (read-only) in v0 so the browser console works without credentials.
 *
 * POST  → create a rule (define interception without a UI). Protected by the
 *   shared secret (when INGEST_SECRET is set). Body matches the Policy shape.
 */

import { NextResponse } from "next/server";
import { z } from "zod";
import { getStore } from "@/lib/store";
import { checkSecret } from "@/lib/auth";
import { compiledFlowRules } from "@/lib/governance";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PolicyBody = z.object({
  account_id: z.string().min(1).optional(),
  action_type: z.string().min(1),
  field: z.string().min(1),
  operator: z.enum([">", ">=", "<", "<=", "==", "!="]),
  threshold: z.number().finite(),
  mode: z.enum(["block", "require_approval"]).optional().default("block"),
  enabled: z.boolean().optional().default(true),
});

export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const accountId = url.searchParams.get("account_id") ?? "default";
  // The console's Policies management page passes authored=1 to see ONLY
  // hand-authored rules. Enforcement consumers (the SDK PolicyEngine) omit it,
  // so they also receive rules compiled from enabled governance flows.
  const authoredOnly = url.searchParams.get("authored") === "1";
  try {
    const authored = await getStore().listPolicies(accountId);
    if (authoredOnly) {
      return NextResponse.json({ policies: authored });
    }
    const compiled = await compiledFlowRules(accountId);
    return NextResponse.json({ policies: [...compiled, ...authored] });
  } catch (err) {
    return NextResponse.json(
      { error: "store_error", message: String(err) },
      { status: 500 },
    );
  }
}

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

  const parsed = PolicyBody.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "validation_failed",
        message: "Policy failed validation.",
        issues: parsed.error.issues,
      },
      { status: 400 },
    );
  }

  try {
    const policy = await getStore().insertPolicy({
      account_id: parsed.data.account_id ?? "default",
      action_type: parsed.data.action_type,
      field: parsed.data.field,
      operator: parsed.data.operator,
      threshold: parsed.data.threshold,
      mode: parsed.data.mode,
      enabled: parsed.data.enabled,
    });
    return NextResponse.json({ ok: true, policy }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: "store_error", message: String(err) },
      { status: 500 },
    );
  }
}

const PolicyPatch = z.object({
  id: z.string().min(1),
  account_id: z.string().min(1).optional(),
  action_type: z.string().min(1).optional(),
  field: z.string().min(1).optional(),
  operator: z.enum([">", ">=", "<", "<=", "==", "!="]).optional(),
  threshold: z.number().finite().optional(),
  mode: z.enum(["block", "require_approval"]).optional(),
  enabled: z.boolean().optional(),
});

export async function PATCH(request: Request): Promise<NextResponse> {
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

  const parsed = PolicyPatch.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "validation_failed", message: "Patch failed validation.", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const { id, account_id, ...patch } = parsed.data;
  try {
    const policy = await getStore().updatePolicy(id, account_id ?? "default", patch);
    if (!policy) {
      return NextResponse.json({ error: "not_found", message: "No such policy." }, { status: 404 });
    }
    return NextResponse.json({ ok: true, policy });
  } catch (err) {
    return NextResponse.json({ error: "store_error", message: String(err) }, { status: 500 });
  }
}

export async function DELETE(request: Request): Promise<NextResponse> {
  if (!checkSecret(request).ok) {
    return NextResponse.json(
      { error: "unauthorized", message: "Invalid or missing Bearer secret." },
      { status: 401 },
    );
  }

  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  const accountId = url.searchParams.get("account_id") ?? "default";
  if (!id) {
    return NextResponse.json(
      { error: "missing_param", message: "id is required." },
      { status: 400 },
    );
  }
  try {
    const removed = await getStore().deletePolicy(id, accountId);
    if (!removed) {
      return NextResponse.json({ error: "not_found", message: "No such policy." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: "store_error", message: String(err) }, { status: 500 });
  }
}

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
import { ruleStats } from "@/lib/governance";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const OPERATOR = z.enum([">", ">=", "<", "<=", "==", "!="]);
const OUTCOME = z.enum(["block", "require_approval", "alert", "log", "allow"]);
const Condition = z.object({
  field: z.string().min(1),
  operator: OPERATOR,
  // Numeric threshold (default 0 for a class condition, which compares `value`).
  threshold: z.number().finite().optional().default(0),
  // String comparand for the reserved `reversibility_class` field.
  value: z.string().optional(),
});

const PolicyBody = z.object({
  account_id: z.string().min(1).optional(),
  action_type: z.string().min(1),
  // Empty field = "no condition" (fires on every matching action).
  field: z.string().optional().default(""),
  operator: OPERATOR.optional().default(">"),
  threshold: z.number().finite().optional().default(0),
  outcome: OUTCOME.optional().default("block"),
  enabled: z.boolean().optional().default(true),
  agent_id: z.string().min(1).nullable().optional(),
  all: z.array(Condition).optional(),
  priority: z.number().int().optional(),
  label: z.string().optional(),
  // Per-rule fail-closed opt-in: "closed" blocks if THIS rule's eval throws.
  on_error: z.enum(["open", "closed"]).optional(),
});

export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const accountId = url.searchParams.get("account_id") ?? "default";
  const withStats = url.searchParams.get("stats") === "1";
  try {
    const policies = await getStore().listPolicies(accountId);
    if (withStats) {
      const stats = await ruleStats(accountId).catch(() => ({}));
      return NextResponse.json({ policies, stats });
    }
    return NextResponse.json({ policies });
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
    const d = parsed.data;
    const policy = await getStore().insertPolicy({
      account_id: d.account_id ?? "default",
      action_type: d.action_type,
      field: d.field,
      operator: d.operator,
      threshold: d.threshold,
      mode: d.outcome === "require_approval" ? "require_approval" : "block",
      outcome: d.outcome,
      enabled: d.enabled,
      agent_id: d.agent_id ?? null,
      all: d.all,
      priority: d.priority,
      label: d.label,
      on_error: d.on_error,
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
  field: z.string().optional(),
  operator: OPERATOR.optional(),
  threshold: z.number().finite().optional(),
  outcome: OUTCOME.optional(),
  enabled: z.boolean().optional(),
  agent_id: z.string().min(1).nullable().optional(),
  all: z.array(Condition).optional(),
  priority: z.number().int().optional(),
  label: z.string().optional(),
  on_error: z.enum(["open", "closed"]).optional(),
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

import { NextResponse } from "next/server";
import { z } from "zod";
import { getStore } from "@/lib/store";
import { checkSecret } from "@/lib/auth";
import { listRules } from "@/lib/reversibility";
import { executionModesFor } from "@/lib/executors/registry";

export const dynamic = "force-dynamic";

const RuleBody = z.object({
  account_id: z.string().min(1).default("default"),
  action_type: z.string().min(1),
  classification: z.enum(["idempotent", "reversible", "compensable", "pivot", "irreversible"]),
  inverse_action: z.string().nullish(),
  note: z.string().nullish(),
  // MCP inverse: run the inverse as a tool call on a registered server.
  inverse_tool: z
    .object({
      server: z.string().min(1),
      tool: z.string().min(1),
      argsTemplate: z.record(z.unknown()).optional(),
    })
    .nullish(),
});

// Classes that name an inverse (compensating) action.
const NEEDS_INVERSE = new Set(["compensable", "reversible"]);

/** GET — the merged rule set (defaults ← table) for the Settings tab. */
export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const accountId = url.searchParams.get("account_id") ?? "default";
  try {
    const rules = await listRules(accountId);
    // Annotate each rule with the executor that would act on its inverse, for
    // the Reversibility page's execution coverage panel and mode labels.
    const lookups = rules
      .filter((r) => r.inverse_action)
      .map((r) => ({
        key: r.action_type,
        actionType: r.inverse_action as string,
        inverseTool: r.inverse_tool ?? null,
      }));
    const modes = await executionModesFor(accountId, lookups);
    const annotated = rules.map((r) => ({
      ...r,
      execution_mode: r.inverse_action ? (modes.get(r.action_type) ?? null) : null,
    }));
    return NextResponse.json({ rules: annotated });
  } catch (err) {
    return NextResponse.json(
      { error: "list_failed", message: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}

/** POST/PATCH — create or update a rule (upsert by account_id + action_type). */
export async function POST(request: Request): Promise<NextResponse> {
  const gate = checkSecret(request);
  if (!gate.ok) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const parsed = RuleBody.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body", issues: parsed.error.issues }, { status: 400 });
  }
  const b = parsed.data;
  // Compensable and reversible rules must name an inverse (compensating) action.
  if (NEEDS_INVERSE.has(b.classification) && !b.inverse_action) {
    return NextResponse.json(
      { error: "invalid_body", message: `${b.classification} rules require an inverse_action.` },
      { status: 400 },
    );
  }
  try {
    const rule = await getStore().upsertReversibilityRule({
      account_id: b.account_id,
      action_type: b.action_type,
      classification: b.classification,
      inverse_action: NEEDS_INVERSE.has(b.classification) ? (b.inverse_action ?? null) : null,
      note: b.note ?? null,
      inverse_tool: NEEDS_INVERSE.has(b.classification) ? (b.inverse_tool ?? null) : null,
    });
    return NextResponse.json({ rule }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: "upsert_failed", message: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}

export const PATCH = POST;

/** DELETE — remove a rule (falls back to the code default afterwards). */
export async function DELETE(request: Request): Promise<NextResponse> {
  const gate = checkSecret(request);
  if (!gate.ok) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const url = new URL(request.url);
  const accountId = url.searchParams.get("account_id") ?? "default";
  const actionType = url.searchParams.get("action_type");
  if (!actionType) {
    return NextResponse.json({ error: "missing_action_type" }, { status: 400 });
  }
  try {
    const removed = await getStore().deleteReversibilityRule(accountId, actionType);
    return NextResponse.json({ ok: true, removed });
  } catch (err) {
    return NextResponse.json(
      { error: "delete_failed", message: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}

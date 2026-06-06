/**
 * GOVERNANCE FLOWS API — /api/governance/flows
 *
 * GET    ?account_id=&id=   → one flow ({ flow }) when id is given, else { flows }.
 *                             With ?compile=1 (and id), also returns the compiled
 *                             rules + validation diagnostics for that flow.
 * POST   { account_id?, name?, enabled?, graph? }      → create ({ flow }).
 * PATCH  { id, account_id?, name?, enabled?, graph? }  → update ({ flow }) or 404.
 * DELETE ?id=&account_id=                              → { ok } or 404.
 *
 * Flows are authoring state. Enforcement happens elsewhere: enabled flows are
 * compiled into the existing policy engine (see lib/governance.ts). Writes are
 * open in v0 (like the other console APIs) and scoped by account_id.
 */

import { NextResponse } from "next/server";
import { z } from "zod";
import { getStore, type FlowGraphJSON } from "@/lib/store";
import { asGraph, compileFlow } from "@/lib/governance-compile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const GraphSchema = z
  .object({ nodes: z.array(z.any()), edges: z.array(z.any()) })
  .partial()
  .transform((g) => ({ nodes: g.nodes ?? [], edges: g.edges ?? [] }) as FlowGraphJSON);

const CreateBody = z.object({
  account_id: z.string().min(1).optional(),
  name: z.string().min(1).max(120).optional(),
  enabled: z.boolean().optional(),
  graph: GraphSchema.optional(),
});

const PatchBody = z.object({
  id: z.string().min(1),
  account_id: z.string().min(1).optional(),
  name: z.string().min(1).max(120).optional(),
  enabled: z.boolean().optional(),
  graph: GraphSchema.optional(),
});

export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const accountId = url.searchParams.get("account_id") ?? "default";
  const id = url.searchParams.get("id");
  try {
    if (id) {
      const flow = await getStore().getGovernanceFlow(id, accountId);
      if (!flow) {
        return NextResponse.json({ error: "not_found" }, { status: 404 });
      }
      if (url.searchParams.get("compile") === "1") {
        const { rules, diagnostics } = compileFlow(asGraph(flow.graph), {
          flowId: flow.id,
          flowName: flow.name,
        });
        return NextResponse.json({ flow, rules, diagnostics });
      }
      return NextResponse.json({ flow });
    }
    const flows = await getStore().listGovernanceFlows(accountId);
    return NextResponse.json({ flows });
  } catch (err) {
    return NextResponse.json(
      { error: "store_error", message: String(err) },
      { status: 500 },
    );
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  const parsed = await parse(request, CreateBody);
  if ("error" in parsed) return parsed.error;
  const { account_id, name, enabled, graph } = parsed.data;
  try {
    const flow = await getStore().insertGovernanceFlow({
      account_id: account_id ?? "default",
      name: name ?? "Untitled flow",
      enabled: enabled ?? false,
      graph: graph ?? { nodes: [], edges: [] },
    });
    return NextResponse.json({ ok: true, flow }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: "store_error", message: String(err) },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request): Promise<NextResponse> {
  const parsed = await parse(request, PatchBody);
  if ("error" in parsed) return parsed.error;
  const { id, account_id, ...patch } = parsed.data;
  try {
    const flow = await getStore().updateGovernanceFlow(id, account_id ?? "default", patch);
    if (!flow) return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.json({ ok: true, flow });
  } catch (err) {
    return NextResponse.json(
      { error: "store_error", message: String(err) },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  const accountId = url.searchParams.get("account_id") ?? "default";
  if (!id) {
    return NextResponse.json({ error: "missing_param", message: "id is required." }, { status: 400 });
  }
  try {
    const removed = await getStore().deleteGovernanceFlow(id, accountId);
    if (!removed) return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: "store_error", message: String(err) },
      { status: 500 },
    );
  }
}

async function parse<T extends z.ZodTypeAny>(
  request: Request,
  schema: T,
): Promise<{ data: z.infer<T> } | { error: NextResponse }> {
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return {
      error: NextResponse.json(
        { error: "invalid_json", message: "Request body is not valid JSON." },
        { status: 400 },
      ),
    };
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    return {
      error: NextResponse.json(
        { error: "validation_failed", issues: parsed.error.issues },
        { status: 400 },
      ),
    };
  }
  return { data: parsed.data };
}

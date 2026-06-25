/**
 * APPROVALS API — /api/approvals  (human-in-the-loop for require_approval rules)
 *
 * GET ?account_id  → pending actions awaiting a decision. A "pending" event is
 *   one the SDK held (status='pending') because it matched a require_approval
 *   rule. We hide any pending event that has already been resolved by a later
 *   decision event.
 *
 * POST { event_id, decision: "approve"|"deny", decided_by? }
 *   Records the human decision. IMPORTANT: we do NOT rewrite the held event —
 *   its status/metadata are part of the tamper-evident hash, so mutating it
 *   would (correctly) read as tampering and break the chain. Instead we APPEND a
 *   new hash-chained "approval_decision" event (status 'completed' on approve,
 *   'blocked' on deny) that records who decided and when. The decision is itself
 *   verifiable evidence, and verifyChain stays intact.
 *
 * Write is gated by the shared secret (no-op in dev when INGEST_SECRET unset).
 */

import { NextResponse } from "next/server";
import { z } from "zod";
import { getStore } from "@/lib/store";
import { checkSecret } from "@/lib/auth";
import { decideApproval } from "@/lib/approval-decision";
import {
  loadRules,
  classifyEvent,
  buildInverse,
  previewCall,
  actionKey,
  isUndoableClass,
} from "@/lib/reversibility";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DECISION_ACTION = "approval_decision";

interface MatchedRule {
  field?: string;
  operator?: string;
  threshold?: number;
  mode?: string;
  observed?: number;
}

export async function GET(request: Request): Promise<NextResponse> {
  const accountId = new URL(request.url).searchParams.get("account_id") ?? "default";
  try {
    const store = getStore();
    const [{ events: pending }, { events: decisions }] = await Promise.all([
      store.query({ account_id: accountId, status: "pending", limit: 500, offset: 0 }),
      store.query({ account_id: accountId, action_type: DECISION_ACTION, limit: 500, offset: 0 }),
    ]);

    const resolved = new Set<string>();
    for (const d of decisions) {
      const pid = (d.metadata as { pending_event_id?: string })?.pending_event_id;
      if (typeof pid === "string") resolved.add(pid);
    }

    // Read-only enrichment: the cost-of-being-wrong for each held action. We load
    // the account's reversibility rule map ONCE and classify each pending item in
    // memory (no per-item query). This is purely the dashboard read path — it is
    // never on the SDK/gateway path and changes no decision semantics. It lets the
    // reviewer see "compensable · inverse charge(…)" vs "irreversible" before
    // deciding, which is the whole point of an approval.
    const rules = await loadRules(accountId);

    const approvals = pending
      .filter((e) => !resolved.has(e.id))
      .map((e) => {
        const policy = (e.outcome as { policy?: MatchedRule })?.policy ?? {};
        const rule = classifyEvent(e, rules);
        const inverse = isUndoableClass(rule.classification)
          ? buildInverse(actionKey(e), e.inputs, rule)
          : null;
        return {
          id: e.id,
          timestamp: e.timestamp,
          agent_id: e.agent_id,
          session_id: e.session_id,
          action_type: e.action_type,
          tool_name: e.tool_name,
          inputs: e.inputs,
          reasoning: e.reasoning,
          authority: e.authority,
          rule: policy,
          reversibility: {
            classification: rule.classification,
            inverse_action: rule.inverse_action,
            inverse_preview: inverse ? previewCall(inverse.name, inverse.inputs) : null,
            note: rule.note,
          },
        };
      });

    // Recently decided rows so the queue can show decisions made elsewhere
    // (e.g. via Slack) with their retry-grant state. Newest first, capped.
    const recent = decisions.slice(0, 15);
    const decided = await Promise.all(
      recent.map(async (d) => {
        const m = d.metadata as {
          pending_event_id?: string;
          decision?: string;
          approved_via?: string;
          approver?: Record<string, string>;
        };
        const approvedHere = m.decision === "approved";
        const grant =
          approvedHere && m.pending_event_id
            ? await store.getApprovalGrant(m.pending_event_id).catch(() => null)
            : null;
        return {
          id: m.pending_event_id ?? d.id,
          decided_at: d.timestamp,
          agent_id: d.agent_id,
          action_type: String((d.outcome as { resolves?: string })?.resolves ?? d.tool_name ?? ""),
          decision: approvedHere ? ("approved" as const) : ("denied" as const),
          via: m.approved_via ?? "console",
          decided_by: d.authority,
          grant: grant ? { status: grant.status, expires_at: grant.expires_at } : null,
        };
      }),
    );

    return NextResponse.json({ approvals, decided });
  } catch (err) {
    return NextResponse.json({ error: "store_error", message: String(err) }, { status: 500 });
  }
}

const DecisionBody = z.object({
  event_id: z.string().min(1),
  decision: z.enum(["approve", "deny"]),
  decided_by: z.string().min(1).optional(),
  /** Account the held action belongs to; the decision is attributed here too. */
  account_id: z.string().min(1).optional(),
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

  const parsed = DecisionBody.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "validation_failed", message: "Decision failed validation.", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const { event_id, decision, decided_by, account_id } = parsed.data;

  try {
    // The single shared decision writer (lib/approval-decision.ts) — the same
    // path the Slack interactions route uses. Records the hash-chained
    // approval_decision event and arms the retry grant on approve.
    const result = await decideApproval({
      accountId: account_id,
      eventId: event_id,
      decision,
      identity: { via: "console", decided_by: decided_by?.trim() || "console:reviewer" },
    });

    if (!result.ok) {
      return result.error === "not_found"
        ? NextResponse.json({ error: "not_found", message: "No such event." }, { status: 404 })
        : NextResponse.json(
            { error: "not_pending", message: "Event is not awaiting approval." },
            { status: 409 },
          );
    }

    return NextResponse.json(
      {
        ok: true,
        decision: result.decision,
        already_decided: result.already,
        event: result.event,
        grant: result.grant
          ? { status: result.grant.status, expires_at: result.grant.expires_at }
          : null,
      },
      { status: result.already ? 200 : 201 },
    );
  } catch (err) {
    return NextResponse.json({ error: "store_error", message: String(err) }, { status: 500 });
  }
}

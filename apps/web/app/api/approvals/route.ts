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
import { computeHash, type AgentEvent, type SealedEvent } from "@accountability/core";
import { getStore, appendToSession } from "@/lib/store";
import { checkSecret } from "@/lib/auth";
import { armGrantForApproval } from "@/lib/approval-grants";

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

    const approvals = pending
      .filter((e) => !resolved.has(e.id))
      .map((e) => {
        const policy = (e.outcome as { policy?: MatchedRule })?.policy ?? {};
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
        };
      });

    return NextResponse.json({ approvals });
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
  const store = getStore();

  try {
    const original = await store.getById(event_id);
    if (!original) {
      return NextResponse.json({ error: "not_found", message: "No such event." }, { status: 404 });
    }
    if (original.status !== "pending") {
      return NextResponse.json(
        { error: "not_pending", message: "Event is not awaiting approval." },
        { status: 409 },
      );
    }

    // Attribute the decision to the SAME account the held action was scoped to.
    // The Approvals list is account-scoped, so the client passes the account it
    // is viewing; fall back to the event's metadata account, then 'default'.
    const accountId =
      account_id ??
      (original.metadata as { account_id?: string })?.account_id ??
      "default";
    const reviewer = decided_by?.trim() || "console:reviewer";
    const decidedAt = new Date().toISOString();
    const approved = decision === "approve";

    // Append a new hash-chained decision event onto the session head. Atomic so
    // a concurrent write to the same session cannot fork the chain.
    const sealed = await appendToSession(
      store,
      original.session_id,
      async (prevHash) => {
        const draft: AgentEvent = {
          id: crypto.randomUUID(),
          timestamp: decidedAt,
          agent_id: original.agent_id,
          session_id: original.session_id,
          action_type: DECISION_ACTION,
          tool_name: original.tool_name,
          inputs: original.inputs,
          reasoning: `Human ${approved ? "approval" : "denial"} of held action "${original.action_type}".`,
          authority: reviewer,
          outcome: {
            resolves: original.action_type,
            pending_event_id: original.id,
            decision: approved ? "approved" : "denied",
            policy: (original.outcome as { policy?: unknown })?.policy ?? null,
          },
          status: approved ? "completed" : "blocked",
          metadata: {
            account_id: accountId,
            decision: approved ? "approved" : "denied",
            decided_by: reviewer,
            decided_at: decidedAt,
            pending_event_id: original.id,
          },
          prev_hash: prevHash,
          hash: null,
        };
        const hash = await computeHash(draft, prevHash);
        return { ...draft, hash } as SealedEvent;
      },
      accountId,
    );

    // Approval ARMS a one-shot retry grant for this exact call (same tool +
    // arguments + agent); it never re-executes the action itself. The agent
    // retries through any door (gateway, MCP, SDK) and the grant lets that
    // single call through the require_approval rule. Denial arms nothing.
    const grant = approved
      ? await armGrantForApproval(accountId, {
          id: original.id,
          agent_id: original.agent_id,
          action_type: original.action_type,
          tool_name: original.tool_name,
          inputs: (original.inputs ?? {}) as Record<string, unknown>,
        })
      : null;

    return NextResponse.json(
      {
        ok: true,
        decision: approved ? "approved" : "denied",
        event: sealed,
        grant: grant
          ? { status: grant.status, expires_at: grant.expires_at }
          : null,
      },
      { status: 201 },
    );
  } catch (err) {
    return NextResponse.json({ error: "store_error", message: String(err) }, { status: 500 });
  }
}

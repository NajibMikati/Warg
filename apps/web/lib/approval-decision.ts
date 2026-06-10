/**
 * ──────────────────────────────────────────────────────────────────────────
 *  APPROVAL DECISIONS — one writer for every surface that can decide
 * ──────────────────────────────────────────────────────────────────────────
 *
 * The console's Approvals queue and the Slack buttons resolve a held action
 * through this single path: append a hash-chained approval_decision event
 * (the held event is NEVER rewritten — its content is part of the tamper
 * evidence), and on approve, arm the one-shot retry grant. Slack is a remote
 * control for the same decision, not a second decision system.
 *
 * Idempotent: a pending event can be decided exactly once. The existing
 * decision is found by an exact, bounded lookup (grant row first — it is
 * armed atomically at decision time — then a bounded scan of decision events
 * to catch denials), so a double click or a replayed interaction records
 * nothing and reports the original decision.
 */

import { computeHash, type AgentEvent, type SealedEvent } from "@accountability/core";
import { getStore, appendToSession, type StoredApprovalGrant } from "./store";
import { armGrantForApproval } from "./approval-grants";
import { signEventReceipt } from "./signing";

const DECISION_ACTION = "approval_decision";
const SCAN_PAGE = 200;
const SCAN_MAX_PAGES = 5;

/** Who decided, and through which surface. */
export interface ApproverIdentity {
  /** "console" | "slack" — feeds the export trail. */
  via: string;
  /** Authority string recorded on the decision event. */
  decided_by: string;
  /** Surface-specific identity (e.g. { slack_user_id, slack_user_name }). */
  approver?: Record<string, string>;
}

export interface ExistingDecision {
  decision: "approved" | "denied";
  event: AgentEvent;
}

/**
 * Find the decision that already resolved a pending event, if any. Grant
 * lookup first (exact and O(1) — approvals always arm one), bounded paging
 * over decision events for denials.
 */
export async function findDecision(
  accountId: string,
  pendingEventId: string,
): Promise<ExistingDecision | null> {
  const store = getStore();
  for (let page = 0; page < SCAN_MAX_PAGES; page++) {
    const { events } = await store.query({
      account_id: accountId,
      action_type: DECISION_ACTION,
      limit: SCAN_PAGE,
      offset: page * SCAN_PAGE,
    });
    for (const e of events) {
      const m = e.metadata as { pending_event_id?: string; decision?: string };
      if (m?.pending_event_id === pendingEventId) {
        return { decision: m.decision === "approved" ? "approved" : "denied", event: e };
      }
    }
    if (events.length < SCAN_PAGE) break;
  }
  return null;
}

export type DecideResult =
  | {
      ok: true;
      decision: "approved" | "denied";
      event: AgentEvent;
      grant: StoredApprovalGrant | null;
      /** True when the event was already decided and nothing was written. */
      already: boolean;
    }
  | { ok: false; error: "not_found" | "not_pending" };

/**
 * Decide one held event. Appends the approval_decision event atomically onto
 * the session chain and arms the retry grant on approve (denial arms
 * nothing). Safe to call twice: the second call writes nothing and returns
 * the original decision with already: true.
 */
export async function decideApproval(args: {
  /** Falls back to the held event's own account, then "default". */
  accountId?: string;
  eventId: string;
  decision: "approve" | "deny";
  identity: ApproverIdentity;
}): Promise<DecideResult> {
  const store = getStore();
  const original = await store.getById(args.eventId);
  if (!original) return { ok: false, error: "not_found" };
  if (original.status !== "pending") return { ok: false, error: "not_pending" };

  const accountId =
    args.accountId ??
    (original.metadata as { account_id?: string })?.account_id ??
    "default";

  // Idempotency: one decision per held event, no matter the surface or how
  // many times a button is clicked.
  const existing = await findDecision(accountId, args.eventId);
  if (existing) {
    const grant =
      existing.decision === "approved" ? await store.getApprovalGrant(args.eventId) : null;
    return { ok: true, decision: existing.decision, event: existing.event, grant, already: true };
  }

  const approved = args.decision === "approve";
  const decidedAt = new Date().toISOString();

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
        authority: args.identity.decided_by,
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
          decided_by: args.identity.decided_by,
          decided_at: decidedAt,
          pending_event_id: original.id,
          approved_via: args.identity.via,
          ...(args.identity.approver ? { approver: args.identity.approver } : {}),
        },
        prev_hash: prevHash,
        hash: null,
      };
      // Ed25519 receipt over the canonical (pre-receipt) payload. It rides
      // INSIDE metadata so the event hash covers it. Best-effort: a signing
      // failure never blocks the decision itself.
      try {
        const receipt = await signEventReceipt(draft, prevHash);
        draft.metadata = { ...draft.metadata, receipt };
      } catch (err) {
        console.error("[warg:signing] decision receipt failed (decision still recorded)", err);
      }
      const hash = await computeHash(draft, prevHash);
      return { ...draft, hash } as SealedEvent;
    },
    accountId,
  );

  // Approval ARMS a one-shot retry grant for this exact call (same tool +
  // arguments + agent); it never re-executes the action itself. Denial arms
  // nothing.
  const grant = approved
    ? await armGrantForApproval(accountId, {
        id: original.id,
        agent_id: original.agent_id,
        action_type: original.action_type,
        tool_name: original.tool_name,
        inputs: (original.inputs ?? {}) as Record<string, unknown>,
      })
    : null;

  return {
    ok: true,
    decision: approved ? "approved" : "denied",
    event: sealed,
    grant,
    already: false,
  };
}

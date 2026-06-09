/**
 * ──────────────────────────────────────────────────────────────────────────
 *  APPROVE-THEN-RETRY GRANTS — approval arms a retry; it never re-executes
 * ──────────────────────────────────────────────────────────────────────────
 *
 * warg never owns the agent, so approving a held action cannot run it. What
 * approval CAN do is arm a one-shot grant: when the agent retries the same
 * call (same tool name + arguments + agent, hashed into a fingerprint), the
 * door consumes the grant atomically and lets that single call through the
 * require_approval rule. Every door (gateway, MCP, SDK ingest) shares this
 * one mechanism.
 *
 *   - Fingerprint: SHA-256 of the canonicalized { tool, arguments, agent }.
 *     Canonicalization reuses the hash chain's primitive, so key order never
 *     changes the fingerprint.
 *   - One grant per approval (UNIQUE on approval_event_id).
 *   - Consumption is a single atomic armed -> consumed transition: two
 *     concurrent retries get exactly one winner.
 *   - TTL 10 minutes. Denial arms nothing.
 */

import { createHash } from "node:crypto";
import { canonicalize } from "@accountability/core";
import { getStore, type StoredApprovalGrant } from "./store";

/** How long an armed grant stays consumable. */
export const GRANT_TTL_MS = 10 * 60 * 1000;

/** Stable fingerprint of one held call (tool + arguments + acting agent). */
export function fingerprintCall(
  toolName: string,
  args: Record<string, unknown>,
  agentId: string,
): string {
  const canonical = canonicalize({ tool: toolName, arguments: args, agent: agentId });
  return createHash("sha256").update(canonical, "utf8").digest("hex");
}

/**
 * Arm a grant for an approved held event. Idempotent per approval event;
 * best-effort (an unreachable grants table never blocks the decision write).
 */
export async function armGrantForApproval(
  accountId: string,
  held: {
    id: string;
    agent_id: string;
    action_type: string;
    tool_name: string | null;
    inputs: Record<string, unknown> | null;
  },
): Promise<StoredApprovalGrant | null> {
  const tool = held.tool_name && held.tool_name.length > 0 ? held.tool_name : held.action_type;
  try {
    return await getStore().armApprovalGrant({
      accountId,
      approvalEventId: held.id,
      agentId: held.agent_id,
      fingerprint: fingerprintCall(tool, held.inputs ?? {}, held.agent_id),
      ttlMs: GRANT_TTL_MS,
    });
  } catch {
    return null;
  }
}

/**
 * Try to consume a grant matching this exact call. Returns the consumed grant
 * (the caller bypasses the require_approval rule ONCE and links the executed
 * event via metadata.approval_id) or null (normal hold path). Never throws.
 */
export async function tryConsumeGrant(
  accountId: string,
  agentId: string,
  toolName: string,
  args: Record<string, unknown>,
  consumedEventId?: string | null,
): Promise<StoredApprovalGrant | null> {
  try {
    return await getStore().consumeApprovalGrant(
      accountId,
      agentId,
      fingerprintCall(toolName, args, agentId),
      consumedEventId ?? null,
    );
  } catch {
    return null;
  }
}

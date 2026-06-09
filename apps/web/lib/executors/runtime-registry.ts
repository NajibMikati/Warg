/**
 * ──────────────────────────────────────────────────────────────────────────
 *  SDK RUNTIME REGISTRY — which agents have live compensation handlers
 * ──────────────────────────────────────────────────────────────────────────
 *
 * The SDK poller announces its registered action types on every pending poll
 * (GET /api/compensations/pending?action_types=...). The DURABLE source of
 * truth is the sdk_runtimes table (upserted on every poll): on serverless
 * deployments the poll and the undo may land on different instances, so a
 * runtime is "live" when its table row was seen within RUNTIME_LIVE_WINDOW_MS.
 *
 * The in-memory map below is ONLY a same-instance fast path (skips a store
 * read when the poller and the undo share an instance). It is never the
 * source of truth: a memory miss falls through to the table, and a table
 * miss degrades to recorded mode, never to a wrong "executed" label.
 */

import { getStore } from "@/lib/store";

export interface RuntimeRegistration {
  agent_id: string;
  action_types: string[];
  last_seen: string; // ISO timestamp
}

/** A runtime is live when it polled within this window (30s vs a 5s interval). */
export const RUNTIME_LIVE_WINDOW_MS = 30_000;

const TTL_MS = RUNTIME_LIVE_WINDOW_MS;

/** account slug -> agent id -> registration */
const REGISTRY = new Map<string, Map<string, RuntimeRegistration>>();

/** Record a poll from an agent's compensation poller. */
export function touchRuntime(accountId: string, agentId: string, actionTypes: string[]): void {
  let agents = REGISTRY.get(accountId);
  if (!agents) {
    agents = new Map();
    REGISTRY.set(accountId, agents);
  }
  agents.set(agentId, {
    agent_id: agentId,
    action_types: actionTypes,
    last_seen: new Date().toISOString(),
  });
}

/** Registrations seen within the TTL, for the Connectors page. */
export function liveRuntimes(accountId: string): RuntimeRegistration[] {
  const agents = REGISTRY.get(accountId);
  if (!agents) return [];
  const cutoff = Date.now() - TTL_MS;
  const live: RuntimeRegistration[] = [];
  for (const [agentId, reg] of agents) {
    if (new Date(reg.last_seen).getTime() < cutoff) {
      agents.delete(agentId);
    } else {
      live.push(reg);
    }
  }
  return live.sort((a, b) => a.agent_id.localeCompare(b.agent_id));
}

/** Same-instance fast path only — see runtimeCoversDurable for the truth. */
export function runtimeCovers(accountId: string, actionType: string): boolean {
  return liveRuntimes(accountId).some((r) => r.action_types.includes(actionType));
}

/* ── Durable presence (sdk_runtimes table; Phase 2 Part 0) ────────────────── */

/** Record a poll: memory fast path + durable upsert (best-effort, never throws). */
export async function recordRuntimePoll(
  accountId: string,
  agentId: string,
  actionTypes: string[],
): Promise<void> {
  touchRuntime(accountId, agentId, actionTypes);
  try {
    await getStore().upsertSdkRuntime(accountId, agentId, actionTypes);
  } catch {
    // Table unreachable (migration not applied): the memory fast path still
    // works same-instance; cross-instance matching degrades to recorded mode.
  }
}

/** Live runtimes from the durable table, memory as fallback when unreadable. */
export async function liveRuntimesDurable(accountId: string): Promise<RuntimeRegistration[]> {
  try {
    const rows = await getStore().listSdkRuntimes(accountId, RUNTIME_LIVE_WINDOW_MS);
    return rows.map((r) => ({
      agent_id: r.agent_id,
      action_types: r.action_types,
      last_seen: r.last_seen_at,
    }));
  } catch {
    return liveRuntimes(accountId);
  }
}

/** Durable liveness check: memory fast path first, then the table. */
export async function runtimeCoversDurable(
  accountId: string,
  actionType: string,
): Promise<boolean> {
  if (runtimeCovers(accountId, actionType)) return true;
  const rows = await liveRuntimesDurable(accountId);
  return rows.some((r) => r.action_types.includes(actionType));
}

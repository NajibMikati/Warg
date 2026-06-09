/**
 * ──────────────────────────────────────────────────────────────────────────
 *  SDK RUNTIME REGISTRY — which agents have live compensation handlers
 * ──────────────────────────────────────────────────────────────────────────
 *
 * The SDK poller announces its registered action types on every pending poll
 * (GET /api/compensations/pending?action_types=...). We keep that announcement
 * in memory with a short TTL so the executor registry and the Connectors page
 * can answer "is a runtime listening for this action type right now?".
 *
 * In-memory by design: a registration is only useful while the poller is
 * actually polling, and the TTL (90s vs a 5s poll interval) absorbs gaps. On
 * serverless deployments each warm instance keeps its own view; a cold
 * instance simply reports no runtime until the next poll lands (within 5s),
 * which degrades to recorded mode, never to a wrong "executed" label.
 */

export interface RuntimeRegistration {
  agent_id: string;
  action_types: string[];
  last_seen: string; // ISO timestamp
}

const TTL_MS = 90_000;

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

/** Is some live runtime registered to execute this compensating action type? */
export function runtimeCovers(accountId: string, actionType: string): boolean {
  return liveRuntimes(accountId).some((r) => r.action_types.includes(actionType));
}

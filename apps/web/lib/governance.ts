/**
 * GOVERNANCE (server) — turn saved flows into rules the REAL engine enforces.
 *
 * `loadEnforcementRules` is the single rule source for enforcement: the account's
 * hand-authored policies PLUS the rules compiled from every ENABLED governance
 * flow, returned as plain `Policy[]`. The gateway and the SDK's `/api/policies`
 * feed both consume it, so a flow drawn on the canvas enforces through the exact
 * same `PolicyEngine` — no parallel engine.
 *
 * Everything here fails open: if the governance_flows table is missing (e.g.
 * the migration hasn't applied yet) or anything throws, we fall back to the
 * authored policies alone and never break the agent path.
 */

import { PolicyEngine, type Policy } from "@accountability/core";
import { getStore } from "./store";
import { asGraph, compileFlow, type CompiledRule } from "./governance-compile";

/** Compile every enabled flow for an account into rules. Never throws. */
export async function compiledFlowRules(accountId: string): Promise<CompiledRule[]> {
  try {
    const flows = await getStore().listGovernanceFlows(accountId);
    const out: CompiledRule[] = [];
    for (const f of flows) {
      if (!f.enabled) continue;
      const { rules } = compileFlow(asGraph(f.graph), { flowId: f.id, flowName: f.name });
      out.push(...rules);
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * The full enforcement rule set: compiled flow rules (block-first) followed by
 * the account's hand-authored policies. Plain `Policy[]` — the engine treats
 * them identically.
 */
export async function loadEnforcementRules(accountId: string): Promise<Policy[]> {
  const [authored, compiled] = await Promise.all([
    getStore()
      .listPolicies(accountId)
      .catch(() => [] as Policy[]),
    compiledFlowRules(accountId),
  ]);
  return [...compiled, ...authored];
}

/* ── Activity: which flows fired on which real events ────────────────────────*/

export interface FlowActivityEvent {
  event_id: string;
  agent_id: string;
  action_type: string;
  outcome: "block" | "require_approval";
  field: string;
  operator: string;
  threshold: number;
  observed?: number;
  timestamp: string;
}

export interface FlowActivityRow {
  flow_id: string;
  flow_name: string;
  enabled: boolean;
  rules: number;
  fired: number;
  blocked: number;
  approvals: number;
  last_fired: string | null;
  recent: FlowActivityEvent[];
}

/**
 * Replay recent real events through each flow's compiled rules using the REAL
 * engine, and report which flows fired on what. This is observational analytics
 * over real evidence — it does not itself enforce.
 */
export async function flowActivity(
  accountId: string,
  opts: { limit?: number; recentPerFlow?: number } = {},
): Promise<FlowActivityRow[]> {
  const limit = opts.limit ?? 1000;
  const recentPerFlow = opts.recentPerFlow ?? 25;
  const store = getStore();
  const flows = await store.listGovernanceFlows(accountId);
  const { events } = await store.query({ account_id: accountId, limit, offset: 0 });

  const rows: FlowActivityRow[] = [];
  for (const f of flows) {
    const { rules } = compileFlow(asGraph(f.graph), { flowId: f.id, flowName: f.name });
    const engine = new PolicyEngine({ rules });
    const recent: FlowActivityEvent[] = [];
    let blocked = 0;
    let approvals = 0;
    let lastFired: string | null = null;

    for (const ev of events) {
      // Match on the specific tool name when present (gateway records the tool
      // in tool_name with action_type = "tool_call").
      const name = ev.tool_name && ev.tool_name.length > 0 ? ev.tool_name : ev.action_type;
      const d = engine.evaluate(name, ev.inputs ?? {}, { agentId: ev.agent_id });
      if (d.decision === "allow" || !d.rule) continue;
      if (d.decision === "block") blocked += 1;
      else approvals += 1;
      if (!lastFired || ev.timestamp > lastFired) lastFired = ev.timestamp;
      if (recent.length < recentPerFlow) {
        recent.push({
          event_id: ev.id,
          agent_id: ev.agent_id,
          action_type: name,
          outcome: d.decision,
          field: d.rule.field,
          operator: d.rule.operator,
          threshold: d.rule.threshold,
          observed: d.observed,
          timestamp: ev.timestamp,
        });
      }
    }

    rows.push({
      flow_id: f.id,
      flow_name: f.name,
      enabled: f.enabled,
      rules: rules.length,
      fired: blocked + approvals,
      blocked,
      approvals,
      last_fired: lastFired,
      recent,
    });
  }

  // Most active first.
  rows.sort((a, b) => b.fired - a.fired);
  return rows;
}

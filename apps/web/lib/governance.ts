/**
 * GOVERNANCE (server) — the guardrail ruleset the REAL engine enforces.
 *
 * Warg does not build or orchestrate agents; it sets RULES that JUDGE actions
 * that already happen. A rule is a plain `Policy` row: a condition + a verdict
 * (block / require_approval / alert / log / allow), evaluated top-down by the
 * single `PolicyEngine`. The gateway and the SDK's `/api/policies` feed both
 * consume `loadEnforcementRules`, so there is no parallel engine.
 *
 * Everything here fails open: if the store is unreachable we return an empty
 * rule set and never break the agent path.
 */

import {
  ruleMatches,
  resolveOutcome,
  type Policy,
  type PolicyOutcome,
} from "@accountability/core";
import { getStore } from "./store";

/** The full enforcement rule set for an account (already priority-ordered). */
export async function loadEnforcementRules(accountId: string): Promise<Policy[]> {
  try {
    return await getStore().listPolicies(accountId);
  } catch {
    return [];
  }
}

/* ── Activity: which rules caught which real events ──────────────────────────
 *
 * We replay recent real events through every authored rule using the SAME
 * matching logic the engine uses. This is observational analytics over real
 * evidence — it does not itself enforce. Each (rule, event) match is a FIRING.
 */

export interface RuleFiring {
  event_id: string;
  rule_id: string;
  rule_label: string;
  agent_id: string;
  action: string;
  outcome: PolicyOutcome;
  field: string | null;
  operator: string | null;
  threshold: number | null;
  observed?: number;
  timestamp: string;
}

/** Per-rule enforcement stats (the Radar-style "caught N this week" column). */
export interface RuleStats {
  /** Firings in the trailing 7 days. */
  week: number;
  /** Firings over the whole replay window. */
  total: number;
  /** Most recent firing timestamp, or null. */
  last_fired: string | null;
  /** Last 7-day daily counts (oldest→newest) for a sparkline. */
  spark: number[];
}

const matchName = (ev: { tool_name: string | null; action_type: string }): string =>
  ev.tool_name && ev.tool_name.length > 0 ? ev.tool_name : ev.action_type;

const ruleLabel = (r: Policy): string => {
  if (r.label && r.label.length > 0) return r.label;
  const cond =
    r.field && r.field.length > 0 ? `${r.field} ${r.operator} ${r.threshold}` : r.action_type;
  return cond;
};

/**
 * Replay recent events through the rules. Returns the flat firing log (newest
 * first) plus per-rule stats keyed by rule id. A single event can match more
 * than one rule — each match is its own firing (honest, like Radar).
 */
export async function replayFirings(
  accountId: string,
  opts: { limit?: number; firingLimit?: number } = {},
): Promise<{ firings: RuleFiring[]; stats: Record<string, RuleStats> }> {
  const limit = opts.limit ?? 1000;
  const firingLimit = opts.firingLimit ?? 200;
  const store = getStore();
  const rules = await store.listPolicies(accountId);
  const { events } = await store.query({ account_id: accountId, limit, offset: 0 });

  const now = Date.now();
  const weekAgo = now - 7 * 24 * 60 * 60 * 1000;
  const firings: RuleFiring[] = [];
  const stats: Record<string, RuleStats> = {};
  for (const r of rules) {
    if (r.id) stats[r.id] = { week: 0, total: 0, last_fired: null, spark: [0, 0, 0, 0, 0, 0, 0] };
  }

  for (const ev of events) {
    // Never let a compensation/reversal event count as fresh agent traffic.
    if (ev.action_type === "compensation") continue;
    const name = matchName(ev);
    for (const r of rules) {
      if (!ruleMatches(r, name, ev.inputs ?? {}, { agentId: ev.agent_id })) continue;
      const outcome = resolveOutcome(r);
      const raw = r.field ? (ev.inputs ?? {})[r.field] : undefined;
      const observed = typeof raw === "number" ? raw : Number(raw);
      const ts = new Date(ev.timestamp).getTime();

      if (r.id) {
        const s = stats[r.id]!;
        s.total += 1;
        if (ts >= weekAgo) {
          s.week += 1;
          const dayIdx = 6 - Math.min(6, Math.floor((now - ts) / (24 * 60 * 60 * 1000)));
          if (dayIdx >= 0 && dayIdx < 7) s.spark[dayIdx]! += 1;
        }
        if (!s.last_fired || ev.timestamp > s.last_fired) s.last_fired = ev.timestamp;
      }

      if (firings.length < firingLimit) {
        firings.push({
          event_id: ev.id,
          rule_id: r.id ?? "",
          rule_label: ruleLabel(r),
          agent_id: ev.agent_id,
          action: name,
          outcome,
          field: r.field && r.field.length > 0 ? r.field : null,
          operator: r.field && r.field.length > 0 ? r.operator : null,
          threshold: r.field && r.field.length > 0 ? r.threshold : null,
          observed: Number.isFinite(observed) ? observed : undefined,
          timestamp: ev.timestamp,
        });
      }
    }
  }

  firings.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  return { firings, stats };
}

/** Per-rule enforcement stats only (for the Rules list). */
export async function ruleStats(accountId: string): Promise<Record<string, RuleStats>> {
  const { stats } = await replayFirings(accountId, { firingLimit: 0 });
  return stats;
}

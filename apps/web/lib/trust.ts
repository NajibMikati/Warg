/**
 * ──────────────────────────────────────────────────────────────────────────
 *  TRUST TIERS — graduated, earned autonomy
 * ──────────────────────────────────────────────────────────────────────────
 *
 * Grounded in the CSA Agentic Trust Framework and Gartner's finding that uniform
 * governance fails: autonomy should be GRADUATED and EARNED. warg is uniquely
 * able to grade trust because it holds the tamper-evident record of what each
 * agent actually did.
 *
 * Every monitored agent sits in one tier. Each tier carries an inherited baseline
 * policy (you govern by tier, not by hand-writing a rule per agent):
 *
 *   observed    everything logged; no autonomous action without approval
 *   supervised  acts within guardrails; high-impact actions need approval
 *   trusted     autonomous in-domain; only edge cases (irreversible) escalate
 *   principal   full autonomy, continuously monitored
 *
 * Trust is EARNED (promotion suggested from clean history) and REVOKED (a circuit
 * breaker demotes or suspends an agent that trips violations in a window).
 *
 * Tier changes are themselves recorded as accountable, hash-chained events, so
 * the trust ladder is as auditable as everything else warg watches.
 */

export type Tier = "observed" | "supervised" | "trusted" | "principal";

export const TIER_ORDER: Tier[] = ["observed", "supervised", "trusted", "principal"];

/**
 * Unassigned agents are autonomous by default so existing behavior is preserved;
 * tier enforcement is opt-in (it engages once an operator assigns a lower tier).
 */
export const DEFAULT_TIER: Tier = "trusted";

/** Agent id + session used to store tier changes as governance events. */
export const GOV_AGENT = "__governance__";
export const TRUST_ACTION = "trust_assignment";
export const TRUST_SESSION = "governance:trust";

export interface TierDef {
  id: Tier;
  label: string;
  summary: string;
  /** Plain-language description of the inherited baseline. */
  baseline: string;
}

export const TIERS: TierDef[] = [
  {
    id: "observed",
    label: "Observed",
    summary: "Everything logged. No autonomous action without approval.",
    baseline: "Every action is held for a human to approve.",
  },
  {
    id: "supervised",
    label: "Supervised",
    summary: "Acts within guardrails. High-impact actions need approval.",
    baseline: "Irreversible and money-moving actions are held for approval.",
  },
  {
    id: "trusted",
    label: "Trusted",
    summary: "Autonomous in-domain. Only edge cases escalate.",
    baseline: "Only irreversible actions are held for approval.",
  },
  {
    id: "principal",
    label: "Principal",
    summary: "Full autonomy, continuously monitored.",
    baseline: "Nothing is held. Every action is still recorded and verified.",
  },
];

export function tierDef(tier: Tier): TierDef {
  return TIERS.find((t) => t.id === tier) ?? TIERS[2];
}

export function tierRank(tier: Tier): number {
  return TIER_ORDER.indexOf(tier);
}

/**
 * The inherited baseline verdict for an action under a tier, given the action's
 * reversibility classification. This is the reversibility-aware, warg-native
 * condition enforced inline by the gateway (no extra I/O).
 */
export function tierBaseline(
  tier: Tier,
  classification: string | undefined,
): "allow" | "require_approval" {
  const irreversible = classification === "irreversible" || classification === "pivot";
  const highImpact = irreversible || classification === "compensable";
  switch (tier) {
    case "observed":
      return "require_approval";
    case "supervised":
      return highImpact ? "require_approval" : "allow";
    case "trusted":
      return irreversible ? "require_approval" : "allow";
    case "principal":
    default:
      return "allow";
  }
}

/* ── Earned promotion + circuit breaker ──────────────────────────────────── */

export interface TrustSignals {
  /** Days since the agent's first recorded event. */
  daysActive: number;
  total: number;
  blocked: number;
  failed: number;
  /** Recomputed tampered count (integrity). */
  tampered: number;
  /** Blocked + failed + tampered within the recent window. */
  recentIncidents: number;
  /** Most repeated single action within one run. */
  maxRunRepeat: number;
  /** Today's action volume vs the recent daily average (1 = on par). */
  baselineRatio: number;
}

/** Thresholds to be ELIGIBLE to advance into a tier (clean-history gates). */
const PROMOTE_GATE: Record<Exclude<Tier, "observed">, { days: number; actions: number }> = {
  supervised: { days: 1, actions: 10 },
  trusted: { days: 3, actions: 50 },
  principal: { days: 7, actions: 200 },
};

/**
 * Suggest a one-step promotion when the agent has earned it: enough clean time
 * and volume, and zero recent incidents. Returns null when not yet eligible.
 */
export function suggestPromotion(tier: Tier, s: TrustSignals): { to: Tier; reason: string } | null {
  const next = TIER_ORDER[tierRank(tier) + 1];
  if (!next) return null;
  if (s.recentIncidents > 0 || s.tampered > 0) return null;
  const gate = PROMOTE_GATE[next as Exclude<Tier, "observed">];
  if (s.daysActive < gate.days || s.total < gate.actions) return null;
  return {
    to: next,
    reason: `${s.daysActive}d active, ${s.total} actions, no incidents.`,
  };
}

/**
 * The circuit breaker: revoke trust automatically when warg's own record shows
 * the agent is misbehaving. Encodes the integrity-, run- and baseline-aware
 * native conditions.
 */
export function circuitBreaker(
  tier: Tier,
  s: TrustSignals,
): { action: "suspend" | "demote"; to?: Tier; reason: string } | null {
  // Integrity-aware: any tampered event suspends immediately.
  if (s.tampered > 0) {
    return { action: "suspend", reason: `${s.tampered} tampered event(s) detected.` };
  }
  // Repeated violations in the window demote one tier.
  if (s.recentIncidents >= 3 && tierRank(tier) > 0) {
    return {
      action: "demote",
      to: TIER_ORDER[tierRank(tier) - 1],
      reason: `${s.recentIncidents} blocked/failed actions in the recent window.`,
    };
  }
  // Run-aware: a tight loop of the same action in one run demotes.
  if (s.maxRunRepeat >= 25 && tierRank(tier) > 1) {
    return {
      action: "demote",
      to: TIER_ORDER[tierRank(tier) - 1],
      reason: `${s.maxRunRepeat} repeats of one action in a single run.`,
    };
  }
  // Baseline-aware: a large spike over the recent average flags for review.
  if (s.baselineRatio >= 5 && tierRank(tier) > 1) {
    return {
      action: "demote",
      to: TIER_ORDER[tierRank(tier) - 1],
      reason: `Today's volume is ${s.baselineRatio.toFixed(1)}x the recent average.`,
    };
  }
  return null;
}

/** The four warg-native rule conditions, surfaced in the UI per tier. */
export interface NativeCondition {
  key: string;
  label: string;
  detail: string;
  enforced: "inline" | "breaker";
}

export const NATIVE_CONDITIONS: NativeCondition[] = [
  {
    key: "reversibility",
    label: "Irreversible action attempted",
    detail: "Hold for approval (Trusted/Supervised) — only warg knows an action cannot be undone.",
    enforced: "inline",
  },
  {
    key: "run",
    label: "Too many of one action in a run",
    detail: "A tight loop of the same action in one run demotes the agent.",
    enforced: "breaker",
  },
  {
    key: "integrity",
    label: "Any tampered event",
    detail: "A broken hash chain suspends the agent immediately.",
    enforced: "breaker",
  },
  {
    key: "baseline",
    label: "Volume spike vs recent average",
    detail: "Today's action volume far above the agent's norm flags it for review.",
    enforced: "breaker",
  },
];

/**
 * ──────────────────────────────────────────────────────────────────────────
 *  POLICY ENGINE — synchronous, fail-open interception
 * ──────────────────────────────────────────────────────────────────────────
 *
 * This is the real INTERCEPTION feature: a policy check that runs in the SDK's
 * tool-wrapping path BEFORE a tool executes, and can BLOCK it.
 *
 * DESIGN CONSTRAINTS (Principle #1 — never break/hang the host agent):
 *
 *   • SYNCHRONOUS check. Rules are loaded into memory once (async, in the
 *     background) and evaluated synchronously per tool call. We never block a
 *     tool call on a network round-trip to evaluate a rule.
 *
 *   • FAILS OPEN. If anything in the policy path throws — bad rule, evaluator
 *     bug, malformed input — the action is ALLOWED and the error is logged. A
 *     broken policy engine must never become a denial-of-service on the agent.
 *
 *   • ONE RULE TYPE (v0): a numeric INPUT field compared to a threshold. e.g.
 *     "block issue_refund when amount_usd > 4000". Easy to reason about, trivial
 *     to extend later (new operators / rule kinds) without touching the schema.
 *
 * Rules live in the `policies` table and are fetched from `GET /api/policies`.
 */

/** Comparison operators for the numeric-threshold rule. */
export type PolicyOperator = ">" | ">=" | "<" | "<=" | "==" | "!=";

/**
 * The reversibility taxonomy (saga I/R/K + pivot + irreversible). Lives here so
 * the SDK can classify an action in-process without reaching the server's rules
 * table. The server's lib/reversibility.ts layers DB overrides on top of the
 * same taxonomy; these defaults must agree with its DEFAULT_RULES.
 */
export type ReversibilityClass =
  | "idempotent"
  | "reversible"
  | "compensable"
  | "pivot"
  | "irreversible";

/**
 * Reserved condition field: a rule whose condition keys on this matches the
 * action's reversibility class (a STRING compare, == / !=), not a numeric input.
 * This is what lets a rule say "require approval when class == irreversible".
 */
export const REVERSIBILITY_CLASS_FIELD = "reversibility_class";

/**
 * Reserved condition field: a rule whose condition keys on this matches the
 * action's INTENT DRIFT score (a numeric 0..1 compare), not a tool input. The
 * score (how far the action strays from the session's declared goal) is the one
 * place warg reads meaning; it is computed lazily and only when an enabled rule
 * references this field. Absent score = the condition never matches (fail-open).
 */
export const INTENT_DRIFT_FIELD = "intent_drift";

/** Default action_type/tool → class map (mirrors lib/reversibility DEFAULT_RULES). */
export const DEFAULT_REVERSIBILITY_CLASSES: Record<string, ReversibilityClass> = {
  search: "idempotent",
  lookup: "idempotent",
  get_record: "idempotent",
  create_record: "reversible",
  delete_record: "reversible",
  update_record: "reversible",
  add_to_list: "reversible",
  remove_from_list: "reversible",
  issue_refund: "compensable",
  charge: "compensable",
  place_order: "pivot",
  send_email: "irreversible",
  settle_payment: "irreversible",
};

/**
 * Pure, deterministic classifier. Keys on the specific tool name when present,
 * else the action_type. Unknown actions are treated as irreversible (the safe
 * default: never assume an action can be undone). `classes` overrides defaults.
 * Inputs are accepted for forward-compatibility (future input-aware rules) but
 * are not consulted today, keeping the function referentially transparent.
 */
export function classifyAction(
  actionType: string,
  toolName: string | null | undefined,
  _inputs: Record<string, unknown> | undefined,
  classes: Record<string, ReversibilityClass> = DEFAULT_REVERSIBILITY_CLASSES,
): ReversibilityClass {
  const key = toolName && toolName.length > 0 ? toolName : actionType;
  return classes[key] ?? "irreversible";
}

/** What to do when a rule matches (legacy enforcement field — see `outcome`). */
export type PolicyMode = "block" | "require_approval";

/**
 * The full Stripe-Radar-style verdict a guardrail rule can render. Only `block`,
 * `require_approval` and `allow` change the gateway decision; `alert` and `log`
 * are OBSERVATIONAL (they show up in Activity but never stop the action). The
 * engine resolves a rule's outcome from `outcome` when present, else `mode`.
 */
export type PolicyOutcome =
  | "block"
  | "require_approval"
  | "alert"
  | "log"
  | "allow";

/** One condition: a numeric (field op threshold) OR a class string compare. */
export interface PolicyCondition {
  field: string;
  operator: PolicyOperator;
  threshold: number;
  /**
   * String comparand for non-numeric reserved fields (today only
   * `reversibility_class`, e.g. value "irreversible" with operator "=="/"!=").
   * Optional and ignored for numeric fields, so the shape stays additive and
   * round-trips through the existing `conditions` JSONB with no schema change.
   */
  value?: string;
}

/**
 * A single policy rule. `action` matches the tool/action name (e.g.
 * "issue_refund"). The DB column is `action_type` for forward-compatibility; the
 * SDK matches it against the specific tool name being invoked.
 *
 * v0 hand-authored rules use only the primary `field`/`operator`/`threshold`.
 * The Governance Canvas compiles richer flows into the SAME shape using two
 * optional, backward-compatible extensions evaluated by the SAME engine:
 *   • `agent_id` — scope the rule to one agent (undefined = every agent).
 *   • `all`      — extra conditions ALL of which must also hold (logical AND),
 *                  so a branching flow ("amount >= 1000 AND agent is X") becomes
 *                  one enforceable rule. Multiple flow paths become multiple
 *                  rules (logical OR, first match wins).
 */
export interface Policy {
  id?: string;
  account_id?: string;
  /** Tool/action name this rule applies to (matched against the tool name). The
   * wildcard "*" matches every action — used by class-based rules (e.g. "require
   * approval for any irreversible action") that key on a condition, not a name. */
  action_type: string;
  /**
   * Numeric input field to inspect (e.g. "amount_usd"). An EMPTY string means
   * "no condition" — the rule fires on every call to `action_type` (optionally
   * scoped by `agent_id`), e.g. "when agent X does delete_record → block".
   */
  field: string;
  operator: PolicyOperator;
  threshold: number;
  mode: PolicyMode;
  /**
   * The rendered verdict. Authoritative when present; falls back to `mode` for
   * legacy rows. block/require_approval/allow steer the gateway; alert/log are
   * observational.
   */
  outcome?: PolicyOutcome;
  /**
   * Top-down evaluation order. Lower fires first (first match wins). Unset = 0,
   * which preserves insertion order via a stable sort.
   */
  priority?: number;
  /** Optional human label for the rule (shown in Activity / stats). */
  label?: string | null;
  /** Disabled rules are ignored. Defaults to true. */
  enabled?: boolean;
  /** Optional agent scope. When set, the rule only applies to this agent_id. */
  agent_id?: string | null;
  /** Optional additional ANDed conditions (all must also hold to fire). */
  all?: PolicyCondition[];
  /** String comparand for a reserved-field primary condition (e.g. class). */
  value?: string;
  /**
   * What to do if THIS rule's evaluation throws. Default "open" preserves the
   * fail-open invariant (the action forwards). "closed" blocks instead, for a
   * high-risk rule a regulated buyer wants enforced even when warg errors.
   */
  on_error?: "open" | "closed";
}

/** Resolve a rule's effective outcome (new `outcome` wins over legacy `mode`). */
export function resolveOutcome(rule: Policy): PolicyOutcome {
  return rule.outcome ?? (rule.mode === "require_approval" ? "require_approval" : "block");
}

/**
 * Pure predicate: does `rule` apply to this call? Checks action name, agent
 * scope, the (optional) primary numeric condition and every ANDed condition.
 * Exported so observational consumers (Activity replay) can attribute firings
 * without running the full enforcement decision.
 */
export function ruleMatches(
  rule: Policy,
  toolName: string,
  inputs: Record<string, unknown>,
  ctx?: PolicyEvalContext,
): boolean {
  if (rule.action_type !== "*" && rule.action_type !== toolName) return false;
  if (rule.agent_id != null && rule.agent_id !== ctx?.agentId) return false;
  const hasPrimary = typeof rule.field === "string" && rule.field.length > 0;
  if (
    hasPrimary &&
    !conditionMatches(
      { field: rule.field, operator: rule.operator, threshold: rule.threshold, value: rule.value },
      inputs,
      ctx,
    )
  )
    return false;
  if (rule.all && rule.all.length > 0) {
    for (const c of rule.all) {
      if (!conditionMatches(c, inputs, ctx)) return false;
    }
  }
  return true;
}

/**
 * Evaluate one condition. The reserved `reversibility_class` field compares the
 * context's class (a string) with == / !=; every other field is the numeric
 * input comparison. An unknown class never matches (we never over-enforce a
 * class rule without knowing the class).
 */
function conditionMatches(
  c: PolicyCondition,
  inputs: Record<string, unknown> | undefined,
  ctx?: PolicyEvalContext,
): boolean {
  if (c.field === REVERSIBILITY_CLASS_FIELD) {
    const cls = ctx?.reversibilityClass;
    if (typeof cls !== "string") return false;
    if (c.operator === "==") return cls === c.value;
    if (c.operator === "!=") return cls !== c.value;
    return false;
  }
  if (c.field === INTENT_DRIFT_FIELD) {
    // The score lives on the context, not the inputs. A missing score (no
    // intent, judge timeout, parse error) NEVER matches — the condition is
    // fail-open by construction, so a drift rule can only ever ADD a hold.
    const score = ctx?.intentDrift;
    if (typeof score !== "number" || !Number.isFinite(score)) return false;
    return compare(score, c.operator, c.threshold);
  }
  return matches(inputs, c.field, c.operator, c.threshold);
}

/** Per-call context for evaluation (e.g. which agent is acting). */
export interface PolicyEvalContext {
  agentId?: string;
  /**
   * The action's reversibility class. Set by every door so a rule condition on
   * `reversibility_class` can fire. Absent = class-based rules simply do not
   * match (backward-compatible).
   */
  reversibilityClass?: string;
  /**
   * How far this action strays from the session's declared goal, 0..1
   * (0 = on goal, 1 = unrelated). Set by the shared decide path ONLY when an
   * enabled rule references `intent_drift`. Null/absent = the intent_drift
   * condition never matches (fail-open: a missing or failed score never blocks).
   */
  intentDrift?: number | null;
}

/**
 * The full resolution of one decision, captured as a structured trace and
 * persisted on the event as metadata.decision. Built identically by the gateway
 * and MCP doors (shared path); the SDK produces the same shape with
 * tier = "not enforced". Backward-compatible: absent on pre-existing events.
 */
export interface DecisionTrace {
  /** The reversibility class the action was classified as at capture. */
  classified: ReversibilityClass | string;
  /** The first-match policy result, or "no match" when no rule fired. */
  policy:
    | {
        matched: string | null;
        decision: "allow" | "block" | "require_approval";
        rule_expr?: string;
        /** Id of the matched rule (for "open the governing rule" navigation). */
        rule_id?: string;
      }
    | "no match";
  /** The trust-tier baseline layer, or "not enforced" for unassigned agents. */
  tier:
    | { agentTier: string; baselineApplied: boolean; upgraded?: string }
    | "not enforced";
  /** The final, layered verdict actually applied. */
  final: PolicyOutcome;
  /** Set when the policy path threw and we forwarded (fail-open). */
  fail_open?: true;
  /** Set when the policy path threw and an opt-in fail-closed scope blocked. */
  fail_closed?: true;
  /** Set when an approve-then-retry grant let an otherwise-held call through. */
  grant?: true;
  /**
   * The intent-drift score and one-line reason, recorded ONLY when a drift rule
   * was evaluated (an enabled rule referenced `intent_drift` and a score was
   * obtained for the governing call). Never the judge prompt or response — only
   * the resulting score and short reason. Absent when no drift rule ran.
   */
  drift?: { score: number; reason: string };
}

/** The result of evaluating an action against the loaded rules. */
export interface PolicyDecision {
  /** "allow" = proceed; "block"/"require_approval" = matched a rule. */
  decision: "allow" | "block" | "require_approval";
  /** The matching rule, when decision !== "allow". */
  rule?: Policy;
  /** The observed numeric value that triggered the rule. */
  observed?: number;
  /**
   * Set when the policy ENGINE itself errored and we fell open (allow). The
   * caller can upgrade this to a block if the responsible agent opted into
   * per-agent fail-closed.
   */
  error?: true;
  /**
   * Set when a fail-closed RULE blocked because its own evaluation threw (the
   * per-rule on_error: "closed" path). The block is already decided here.
   */
  failClosed?: true;
  /** A human reason, used for fail-closed decisions. */
  reason?: string;
}

const ALLOW: PolicyDecision = { decision: "allow" };

/**
 * Thrown when a tool call is blocked (or held for approval) by a policy. It is a
 * normal, CATCHABLE error so the host agent can handle a refusal gracefully —
 * exactly like any other tool error. Capture still records the attempt.
 */
export class PolicyBlockedError extends Error {
  readonly rule: Policy;
  readonly mode: PolicyMode;
  readonly observed?: number;
  readonly toolName: string;
  /**
   * Id of the recorded held event when the decision was require_approval.
   * Pass it to Tracked.waitForDecision(eventId) to await the human decision
   * and retry (approval arms a one-shot retry grant server-side).
   */
  eventId?: string;

  constructor(toolName: string, decision: PolicyDecision) {
    const rule = decision.rule!;
    const cond =
      typeof rule.field === "string" && rule.field.length > 0
        ? `${rule.field} ${rule.operator} ${rule.threshold}`
        : rule.label ?? rule.action_type;
    super(
      `Action "${toolName}" ${
        decision.decision === "require_approval" ? "requires approval" : "blocked"
      } by policy: ${cond}` +
        (decision.observed !== undefined ? ` (observed ${decision.observed})` : ""),
    );
    this.name = "PolicyBlockedError";
    this.rule = rule;
    this.mode = rule.mode;
    this.observed = decision.observed;
    this.toolName = toolName;
  }
}

function compare(value: number, op: PolicyOperator, threshold: number): boolean {
  switch (op) {
    case ">":
      return value > threshold;
    case ">=":
      return value >= threshold;
    case "<":
      return value < threshold;
    case "<=":
      return value <= threshold;
    case "==":
      return value === threshold;
    case "!=":
      return value !== threshold;
    default:
      return false;
  }
}

/** True iff the numeric input `field` satisfies `op threshold`. Non-numeric → false. */
function matches(
  inputs: Record<string, unknown> | undefined,
  field: string,
  op: PolicyOperator,
  threshold: number,
): boolean {
  const raw = inputs?.[field];
  const value = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(value)) return false;
  return compare(value, op, threshold);
}

export interface PolicyEngineOptions {
  /** URL to fetch rules from, e.g. "https://app.example.com/api/policies". */
  endpoint?: string;
  /** Account scope to fetch rules for. Defaults to "default". */
  accountId?: string;
  /** Bearer secret for the policies endpoint (same shared secret as ingest). */
  secret?: string;
  /** Preloaded rules (skips/augments fetching; handy for tests/offline). */
  rules?: Policy[];
  /** Re-fetch interval (ms). 0 disables periodic refresh. Default 60_000. */
  refreshMs?: number;
  /** Injected fetch for non-global environments / tests. */
  fetchImpl?: typeof fetch;
  /** Log diagnostics via console.debug. Default false. */
  debug?: boolean;
}

/**
 * Holds the in-memory rule set and evaluates actions synchronously.
 *
 * Loading is asynchronous and best-effort: until rules arrive (or if the fetch
 * fails), the rule set is empty and every action is ALLOWED. This is the
 * fail-open default that protects the host agent.
 */
export class PolicyEngine {
  private rules: Policy[];
  private readonly endpoint?: string;
  private readonly accountId: string;
  private readonly secret?: string;
  private readonly refreshMs: number;
  private readonly fetchImpl: typeof fetch;
  private readonly debug: boolean;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(options: PolicyEngineOptions = {}) {
    this.rules = PolicyEngine.prepare(options.rules ?? []);
    this.endpoint = options.endpoint;
    this.accountId = options.accountId ?? "default";
    this.secret = options.secret;
    this.refreshMs = options.refreshMs ?? 60_000;
    this.fetchImpl =
      options.fetchImpl ??
      (typeof fetch !== "undefined" ? fetch.bind(globalThis) : undefined!);
    this.debug = options.debug ?? false;
  }

  /**
   * Kick off the initial (and optional periodic) rule fetch. Non-blocking and
   * non-throwing — the caller (track) does NOT await this; the engine simply
   * starts allowing everything and tightens up once rules load.
   */
  start(): void {
    if (!this.endpoint || !this.fetchImpl) return;
    void this.refresh();
    if (this.refreshMs > 0) {
      this.timer = setInterval(() => void this.refresh(), this.refreshMs);
      (this.timer as { unref?: () => void }).unref?.();
    }
  }

  /** Fetch rules from the endpoint. Never throws; keeps old rules on failure. */
  async refresh(): Promise<void> {
    if (!this.endpoint || !this.fetchImpl) return;
    try {
      const url = `${this.endpoint}?account_id=${encodeURIComponent(this.accountId)}`;
      const headers: Record<string, string> = {};
      if (this.secret) headers.authorization = `Bearer ${this.secret}`;
      const res = await this.fetchImpl(url, { headers });
      if (!res.ok) {
        this.log(`refresh non-2xx: ${res.status}`);
        return;
      }
      const body = (await res.json()) as { policies?: Policy[] };
      if (Array.isArray(body.policies)) {
        this.rules = PolicyEngine.prepare(body.policies);
        this.log(`loaded ${this.rules.length} rule(s)`);
      }
    } catch (err) {
      this.log("refresh failed (keeping existing rules)", err);
    }
  }

  /** Replace the in-memory rule set directly (tests / manual control). */
  setRules(rules: Policy[]): void {
    this.rules = PolicyEngine.prepare(rules);
  }

  /** Drop disabled rules and order by priority (top-down, stable). */
  private static prepare(rules: Policy[]): Policy[] {
    return rules
      .filter((r) => r.enabled !== false)
      .map((r, i) => ({ r, i }))
      .sort((a, b) => (a.r.priority ?? 0) - (b.r.priority ?? 0) || a.i - b.i)
      .map(({ r }) => r);
  }

  /**
   * Evaluate an action SYNCHRONOUSLY. Returns ALLOW on any error (fail-open).
   *
   * @param toolName the specific tool/action being invoked
   * @param inputs   the tool's input arguments
   * @param ctx      optional per-call context (e.g. the acting agent_id), used
   *                 by agent-scoped rules. When omitted, agent-scoped rules are
   *                 skipped (we never over-enforce without knowing the agent).
   */
  evaluate(
    toolName: string,
    inputs: Record<string, unknown>,
    ctx?: PolicyEvalContext,
  ): PolicyDecision {
    try {
      // Rules are pre-sorted by priority (top-down): first match wins.
      for (const rule of this.rules) {
        let matched: boolean;
        try {
          matched = ruleMatches(rule, toolName, inputs, ctx);
        } catch (ruleErr) {
          // A SINGLE rule's evaluation threw. Per-rule fail-closed blocks here;
          // the default (open) skips this rule and keeps evaluating.
          if (rule.on_error === "closed") {
            this.log("rule threw — fail-closed enforced (block)", ruleErr);
            return {
              decision: "block",
              rule,
              failClosed: true,
              reason: "policy error, fail-closed enforced",
            };
          }
          this.log("rule threw — failing open (skip rule)", ruleErr);
          continue;
        }
        if (!matched) continue;
        const outcome = resolveOutcome(rule);
        // alert / log are OBSERVATIONAL — they never change the gateway verdict.
        if (outcome === "alert" || outcome === "log") continue;
        const raw = rule.field ? inputs?.[rule.field] : undefined;
        const observed = typeof raw === "number" ? raw : Number(raw);
        if (outcome === "allow") {
          // An explicit allow short-circuits lower-priority block rules.
          return { decision: "allow", rule, observed: Number.isFinite(observed) ? observed : undefined };
        }
        return {
          decision: outcome === "block" ? "block" : "require_approval",
          rule,
          observed: Number.isFinite(observed) ? observed : undefined,
        };
      }
      return ALLOW;
    } catch (err) {
      // FAIL OPEN by default: a broken policy must never deny the agent. We flag
      // `error` so a caller with a per-agent fail-closed policy can upgrade this
      // to a block; absent that opt-in the action forwards.
      this.log("evaluate threw — failing open (allow)", err);
      return { decision: "allow", error: true };
    }
  }

  /** Stop the periodic refresh timer. */
  close(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private log(...args: unknown[]): void {
    if (this.debug) console.debug("[accountability:policy]", ...args);
  }
}

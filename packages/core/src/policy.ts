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

/** What to do when a rule matches. */
export type PolicyMode = "block" | "require_approval";

/**
 * A single policy rule. `action` matches the tool/action name (e.g.
 * "issue_refund"). The DB column is `action_type` for forward-compatibility; the
 * SDK matches it against the specific tool name being invoked.
 */
export interface Policy {
  id?: string;
  account_id?: string;
  /** Tool/action name this rule applies to (matched against the tool name). */
  action_type: string;
  /** Numeric input field to inspect (e.g. "amount_usd"). */
  field: string;
  operator: PolicyOperator;
  threshold: number;
  mode: PolicyMode;
  /** Disabled rules are ignored. Defaults to true. */
  enabled?: boolean;
}

/** The result of evaluating an action against the loaded rules. */
export interface PolicyDecision {
  /** "allow" = proceed; "block"/"require_approval" = matched a rule. */
  decision: "allow" | "block" | "require_approval";
  /** The matching rule, when decision !== "allow". */
  rule?: Policy;
  /** The observed numeric value that triggered the rule. */
  observed?: number;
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

  constructor(toolName: string, decision: PolicyDecision) {
    const rule = decision.rule!;
    super(
      `Action "${toolName}" ${
        decision.decision === "require_approval" ? "requires approval" : "blocked"
      } by policy: ${rule.field} ${rule.operator} ${rule.threshold}` +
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
    this.rules = (options.rules ?? []).filter((r) => r.enabled !== false);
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
        this.rules = body.policies.filter((r) => r.enabled !== false);
        this.log(`loaded ${this.rules.length} rule(s)`);
      }
    } catch (err) {
      this.log("refresh failed (keeping existing rules)", err);
    }
  }

  /** Replace the in-memory rule set directly (tests / manual control). */
  setRules(rules: Policy[]): void {
    this.rules = rules.filter((r) => r.enabled !== false);
  }

  /**
   * Evaluate an action SYNCHRONOUSLY. Returns ALLOW on any error (fail-open).
   *
   * @param toolName the specific tool/action being invoked
   * @param inputs   the tool's input arguments
   */
  evaluate(toolName: string, inputs: Record<string, unknown>): PolicyDecision {
    try {
      for (const rule of this.rules) {
        if (rule.action_type !== toolName) continue;
        const raw = inputs?.[rule.field];
        const value = typeof raw === "number" ? raw : Number(raw);
        if (!Number.isFinite(value)) continue; // non-numeric → rule doesn't apply
        if (compare(value, rule.operator, rule.threshold)) {
          return {
            decision: rule.mode === "block" ? "block" : "require_approval",
            rule,
            observed: value,
          };
        }
      }
      return ALLOW;
    } catch (err) {
      // FAIL OPEN: a broken policy must never deny the agent.
      this.log("evaluate threw — failing open (allow)", err);
      return ALLOW;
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

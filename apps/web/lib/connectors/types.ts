/**
 * ──────────────────────────────────────────────────────────────────────────
 *  CONNECTOR PLATFORM — a uniform way to describe any system warg acts through
 * ──────────────────────────────────────────────────────────────────────────
 *
 * A Connector is a declarative descriptor of one external system: what it can
 * CAPTURE, where it ROUTES approvals, and crucially what it can REVERSE. The
 * compensation executor resolves an inverse through the connector REGISTRY
 * (registry.ts) instead of a hardcoded per-service switch.
 *
 * Two halves, deliberately separated:
 *   • inverse(ctx, priorState) — PURE plan-building. Given the compensation
 *     context and any captured prior state, return a CompensationPlan (what to
 *     do), a decline (a safe reason NOT to act), or null (no inverse at all).
 *     No I/O, no credentials, no clock.
 *   • perform(plan, ctx, runtime) — the side-effecting arm. Runs a built plan
 *     against the real system using the CUSTOMER's resolved credentials. Must
 *     be idempotent under ctx.idempotency_key.
 *
 * Connectors act AFTER governance: they never touch the event schema, the hash
 * chain, or the verifier. They are the arm, not the ledger.
 */

import type { CompensationContext, CompensationResult } from "@accountability/core";

/** What a connector is honestly capable of (drives the catalog labels). */
export type ConnectorCapability =
  | "captures" // observes and records actions flowing through it
  | "routes-approvals" // can ask a human to decide a held action
  | "compensates" // can EXECUTE an inverse against the real system
  | "mcp-only"; // reachable only through the universal MCP proxy

export type ConnectorCategory =
  | "Payments"
  | "Developer"
  | "Data"
  | "Communication"
  | "CRM"
  | "Productivity"
  | "Infrastructure"
  | "Universal";

/**
 * Prior state captured BEFORE a write — the only safe basis for a faithful,
 * non-guessing inverse. `null` means nothing was captured; a careful connector
 * (Postgres) refuses to act on that rather than guess.
 */
export type PriorState = Record<string, unknown> | null;

/**
 * A concrete, idempotent inverse the executor will perform. `request` is an
 * opaque, connector-specific payload (an HTTP call shape, a SQL transaction,
 * ...) that the OWNING connector's perform() knows how to run. `summary` is a
 * short, human one-liner recorded as evidence.
 */
export interface CompensationPlan {
  /** Stable evidence label, e.g. "stripe.refund" or "postgres.restore_row". */
  summary: string;
  /** Connector-specific payload consumed only by the same connector's perform(). */
  request: Record<string, unknown>;
  /** True when running this plan mutates external state (drives confirm copy). */
  destructive: boolean;
}

/** A safe, honest reason NOT to act — recorded, never executed. */
export interface InverseDecline {
  /** Why no inverse ran (surfaced as the recorded-mode reason). */
  decline: string;
}

/** inverse() returns a plan to run, a decline (recorded), or null (no inverse). */
export type InverseOutcome = CompensationPlan | InverseDecline | null;

export function isPlan(o: InverseOutcome): o is CompensationPlan {
  return o !== null && "request" in o;
}
export function isDecline(o: InverseOutcome): o is InverseDecline {
  return o !== null && "decline" in o;
}

export interface ConnectorAction {
  /** The COMPENSATING action type this entry handles (the inverse name). */
  type: string;
  /** Whether an inverse exists in principle (saga-compensable). */
  compensable: boolean;
  /** Whether running the inverse mutates external state. */
  destructive: boolean;
  /**
   * Build the inverse from the compensation context + any captured prior state.
   * PURE: no I/O, no credentials. Return a decline to refuse safely, or null
   * when there is no inverse to build at all.
   */
  inverse(ctx: CompensationContext, priorState: PriorState): InverseOutcome;
}

/**
 * How a connector AUTHENTICATES — orthogonal to what it reverses.
 *
 * `kind: "api_key"` is the original behaviour: the customer pastes the connector's
 * declared `credentialKeys` into the encrypted per-account config. `kind: "oauth2"`
 * adds a one-click flow on top: warg redirects to the provider (through Composio,
 * the unified OAuth layer), and on return POPULATES the SAME `credentialKeys` from
 * the granted token. `resolveCredentials` is unchanged — the execute path cannot
 * tell a pasted key from an OAuth-granted one. OAuth is HOW; the descriptor is WHAT.
 */
export interface ConnectorAuth {
  kind: "oauth2" | "api_key";
  /** Composio app/toolkit slug for oauth2 (e.g. "github", "shopify"). */
  composioApp?: string;
  /** OAuth scopes requested at consent (informational; the app config holds them). */
  scopes?: string[];
  /**
   * Maps the connector's credentialKeys ← a field name on Composio's granted
   * connection (e.g. `access_token`, `shop`). After OAuth, warg reads these and
   * writes them into the same encrypted config `resolveCredentials` reads.
   */
  tokenMapping?: Record<string, string>;
  /**
   * Optional PURE normalization of the mapped config before it is encrypted
   * (e.g. build a full shop domain from a returned shop slug). No I/O, no token
   * inspection beyond shaping the declared credentialKeys.
   */
  normalize?(config: Record<string, string>): Record<string, string>;
}

/** A transactional SQL statement (text + positional params). */
export interface SqlStatement {
  text: string;
  params: unknown[];
}

/** Result of running a set of statements inside one transaction. */
export interface SqlRunResult {
  ok: boolean;
  rowsAffected?: number;
  error?: string;
}

/**
 * A transactional SQL runner the HOST wires for the Postgres connector (a pg
 * pool pointed at the customer's own DB, or a test DB via apiBaseEnv). The
 * connector never imports a driver itself, so the platform stays dependency
 * free and the runner can be faked in tests.
 */
export type SqlRunner = (statements: SqlStatement[]) => Promise<SqlRunResult>;

/** Everything a connector needs to act — all of it the CUSTOMER's, never warg's. */
export interface ConnectorRuntime {
  /** Customer credentials keyed by the connector's credentialKeys. */
  credentials: Record<string, string>;
  /** Effective API base (sandbox via apiBaseEnv in dev, else the connector default). */
  apiBase: string;
  /** Injected fetch for tests / non-global environments. */
  fetchImpl?: typeof fetch;
  /** Postgres only: a transactional runner the host provides. */
  sql?: SqlRunner;
  /**
   * Composio execution context for connectors whose perform() runs through the
   * Composio tool API instead of a stored token (Gmail, Google Sheets). `userId`
   * is the account's Composio entity (warg:accountId). Absent when Composio is
   * unconfigured, in which case those connectors record instead of executing.
   */
  composio?: { userId: string };
}

export interface Connector {
  /** Stable id, also the executor name recorded in metadata.execution.executor. */
  id: string;
  name: string;
  category: ConnectorCategory;
  capabilities: ConnectorCapability[];
  actions: ConnectorAction[];
  /**
   * How the connector authenticates. Omitted ⇒ api_key (paste). When `oauth2`,
   * the one-click connect flow populates `credentialKeys`; the api_key paste path
   * always remains as a fallback (and the path used when Composio is unconfigured).
   */
  auth?: ConnectorAuth;
  /** Default production API base (often the customer's own tenant). */
  apiBase?: string;
  /** Env var that OVERRIDES apiBase in dev/test (sandbox, test DB). */
  apiBaseEnv?: string;
  /** Credential keys read from the customer's connector config — never hardcoded. */
  credentialKeys: string[];
  /** Run a built plan with the resolved runtime. Idempotent under the idem key. */
  perform(
    plan: CompensationPlan,
    ctx: CompensationContext,
    runtime: ConnectorRuntime,
  ): Promise<CompensationResult>;
}

/** Which compensating action types this connector can execute. */
export function connectorSupports(connector: Connector, actionType: string): boolean {
  return connector.actions.some((a) => a.type === actionType);
}

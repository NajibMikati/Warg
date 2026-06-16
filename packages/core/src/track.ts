/**
 * ──────────────────────────────────────────────────────────────────────────
 *  track(agent, options) — the single entry point for all frameworks
 * ──────────────────────────────────────────────────────────────────────────
 *
 * This is what every integration funnels through. It:
 *
 *   1. Builds the fail-safe TRANSPORT (or reuses one you pass in).
 *   2. Builds a per-session RECORDER (owns the hash chain).
 *   3. Auto-detects the right ADAPTER for `agent` (or uses `options.framework`),
 *      falling back to the GENERIC adapter so capture is always possible.
 *   4. Instruments `agent` and returns a `Tracked` handle exposing the
 *      instrumented target plus universal controls (`record`, `wrap`, `flush`).
 *
 * Usage:
 *
 *   const t = track(openaiClient, { agentId, sessionId, authority, endpoint });
 *   const tools = t.instrumented.tools({ issue_refund });   // OpenAI adapter
 *   // ... run your agent ...
 *   await t.flush();   // optional: ensure delivery before a short script exits
 */

import { resolveAdapter } from "./adapters/index.js";
import { createGenericTracker, type GenericTracker } from "./adapters/generic.js";
import { Recorder } from "./recorder.js";
import { Transport, type TransportOptions } from "./transport.js";
import { PolicyEngine, type Policy } from "./policy.js";
import { type RedactionConfig } from "./redaction.js";
import { CompensationPoller, type CompensationHandler } from "./compensation.js";
import {
  waitForDecision as waitForDecisionRequest,
  type ApprovalDecision,
  type WaitForDecisionOptions,
} from "./approval.js";

/**
 * Resolve the ingestion endpoint: explicit option → ACCOUNTABILITY_API_URL env.
 * Reading env here lets a deployed agent just `track(agent, { agentId, ... })`
 * with the endpoint configured once via environment.
 */
function resolveEndpoint(explicit?: string): string | undefined {
  if (explicit) return explicit;
  // Read ACCOUNTABILITY_API_URL via globalThis so core needs no Node types and
  // stays runtime-neutral (browser/edge builds simply find no env and skip it).
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } })
    .process?.env;
  return env?.ACCOUNTABILITY_API_URL || undefined;
}

/** Derive the policies endpoint from the events endpoint (…/events → …/policies). */
function derivePoliciesEndpoint(eventsEndpoint: string): string {
  if (/\/events\/?$/.test(eventsEndpoint)) {
    return eventsEndpoint.replace(/\/events\/?$/, "/policies");
  }
  return `${eventsEndpoint.replace(/\/$/, "")}/policies`;
}

/** Derive the API base from the events endpoint (…/api/events → …/api). */
function deriveApiBase(eventsEndpoint: string): string {
  if (/\/events\/?$/.test(eventsEndpoint)) {
    return eventsEndpoint.replace(/\/events\/?$/, "");
  }
  return eventsEndpoint.replace(/\/$/, "");
}

export interface TrackOptions {
  /** Stable agent identifier (deployment/persona). */
  agentId: string;
  /** One run/conversation id. Hash chains are per-session. */
  sessionId: string;
  /** Principal the agent acts for (default authority for all events). */
  authority: string;

  /**
   * The session's declared goal, in one line ("issue refunds for order 4182").
   * Sent to the server as `x-warg-intent` so warg can store it as session
   * metadata and (if an enabled rule uses `intent_drift`) score how far each
   * action strays from it. Optional and advisory; absence simply means no drift
   * scoring for this session. Never alters the traffic your agent sends.
   */
  intent?: string;

  /**
   * Ingestion endpoint URL. Defaults to the ACCOUNTABILITY_API_URL env var.
   * Required (via option or env) unless you pass a prebuilt `transport`.
   */
  endpoint?: string;
  /**
   * Workspace API key, sent as `Authorization: Bearer <apiKey>` on ingest +
   * policies. The backend hashes it, resolves the owning account, and attributes
   * every event to that account — one key can carry events for any number of
   * distinct agentIds. Omit in dev (open ingest → 'default' account).
   */
  apiKey?: string;
  /** @deprecated legacy alias for `apiKey` (shared-secret style). */
  secret?: string;

  /** Tenancy scope. Defaults to "default" (structured for future multi-tenant). */
  accountId?: string;

  /** Force a specific adapter by name (skips auto-detection). */
  framework?: string;

  /** Disable the policy/interception engine entirely. */
  disablePolicies?: boolean;
  /** Provide rules inline instead of (or in addition to) fetching them. */
  policies?: Policy[];
  /** Override the policies endpoint (defaults to deriving from `endpoint`). */
  policiesEndpoint?: string;

  /** Reuse an existing transport (e.g. shared across sessions). */
  transport?: Transport;
  /** Extra transport tuning (ignored if `transport` is provided). */
  transportOptions?: Partial<TransportOptions>;

  /**
   * Redaction applied to recorded evidence BEFORE it is sealed (the raw value
   * never enters the hash or the transport). Defaults to the built-in config
   * (card/ssn/secret on). Pass `false` to record verbatim. Never affects the
   * provider/tool traffic your agent sends or receives.
   */
  redaction?: RedactionConfig | false;
}

export interface Tracked<Instrumented> {
  /** Adapter-specific instrumented target (client / tools / callback handler). */
  instrumented: Instrumented;
  /** Name of the adapter that was selected. */
  adapter: string;
  /** The underlying recorder (owns this session's hash chain). */
  recorder: Recorder;
  /** The fail-safe transport. */
  transport: Transport;
  /** The policy/interception engine (undefined if disabled). */
  policyEngine?: PolicyEngine;

  /** Manually record one canonical event (works with any adapter). */
  record: GenericTracker["record"];
  /** Wrap any function for capture (works with any adapter). */
  wrap: GenericTracker["wrap"];

  /**
   * Register an in-process compensation handler for one action type. When at
   * least one handler is registered, a lazy poller starts polling the warg API
   * for pending compensation jobs (every 5s, with backoff on failure), runs
   * the handler, and reports the result. Stopped by close().
   */
  registerCompensation(actionType: string, handler: CompensationHandler): void;

  /**
   * Await the human decision on a held (require_approval) event. Resolves
   * "approved" | "denied" | "timeout". Approval arms a one-shot retry grant
   * server-side; warg never re-executes the action itself. Pair with
   * wrap(..., { awaitApproval: true }) for an automatic single retry, or use
   * the eventId from PolicyBlockedError to drive your own retry.
   */
  waitForDecision(eventId: string, opts?: WaitForDecisionOptions): Promise<ApprovalDecision>;

  /** Drain pending events (for short-lived scripts / serverless). */
  flush(timeoutMs?: number): Promise<{ delivered: boolean; pending: number }>;
  /** Stop background timers (transport + policy refresh + compensation poller). */
  close(): void;
}

export function track<Instrumented = unknown>(
  agent: unknown,
  options: TrackOptions,
): Tracked<Instrumented> {
  const secret = options.apiKey ?? options.secret;
  const accountId = options.accountId ?? "default";
  const endpoint = resolveEndpoint(options.endpoint);

  const intent = options.intent?.trim();
  const transport =
    options.transport ??
    new Transport({
      endpoint: mustHaveEndpoint(endpoint ?? options.transportOptions?.endpoint),
      apiKey: secret,
      // Declare the session goal once so the server can store it as session
      // metadata for optional intent-drift scoring. Header carries no secrets.
      ...(intent ? { headers: { "x-warg-intent": intent } } : {}),
      ...options.transportOptions,
    });

  // Build the policy engine and begin loading rules in the background (non-
  // blocking; the agent runs immediately, allowing everything until rules load).
  let policyEngine: PolicyEngine | undefined;
  if (!options.disablePolicies) {
    const policiesEndpoint =
      options.policiesEndpoint ??
      (endpoint ? derivePoliciesEndpoint(endpoint) : undefined);
    policyEngine = new PolicyEngine({
      endpoint: policiesEndpoint,
      accountId,
      secret,
      rules: options.policies,
      fetchImpl: options.transportOptions?.fetchImpl,
    });
    policyEngine.start();
  }

  const recorder = new Recorder({
    agent_id: options.agentId,
    session_id: options.sessionId,
    authority: options.authority,
    account_id: accountId,
    transport,
    policyEngine,
    redaction: options.redaction,
  });

  const adapter = resolveAdapter(agent, options.framework);
  const instrumented = adapter.instrument(agent, recorder) as Instrumented;

  // Generic controls are always available regardless of adapter.
  const generic = createGenericTracker(recorder);

  // Approve-then-retry plumbing: waitForDecision long-polls the warg API, and
  // wrap() resolves `awaitApproval` into an onHold hook against it.
  const waitForDecision = (
    eventId: string,
    opts: WaitForDecisionOptions = {},
  ): Promise<ApprovalDecision> => {
    if (!endpoint) {
      throw new Error(
        "waitForDecision(): an `endpoint` (or ACCOUNTABILITY_API_URL) is required so the SDK can reach the warg API.",
      );
    }
    return waitForDecisionRequest(deriveApiBase(endpoint), eventId, {
      ...opts,
      apiKey: secret,
      fetchImpl: opts.fetchImpl ?? options.transportOptions?.fetchImpl,
    });
  };

  const wrap: GenericTracker["wrap"] = (fn, meta = {}) => {
    if (meta.awaitApproval && !meta.onHold && endpoint) {
      const timeoutMs =
        typeof meta.awaitApproval === "object" ? meta.awaitApproval.timeoutMs : undefined;
      meta = { ...meta, onHold: (id) => waitForDecision(id, { timeoutMs }) };
    }
    return generic.wrap(fn, meta);
  };

  // Compensation poller is LAZY: constructed (and started) only when the host
  // registers its first handler, so agents that never register pay nothing.
  let poller: CompensationPoller | null = null;
  const registerCompensation = (actionType: string, handler: CompensationHandler): void => {
    if (!poller) {
      if (!endpoint) {
        throw new Error(
          "registerCompensation(): an `endpoint` (or ACCOUNTABILITY_API_URL) is required so the poller can reach the warg API.",
        );
      }
      poller = new CompensationPoller({
        apiBase: deriveApiBase(endpoint),
        apiKey: secret,
        agentId: options.agentId,
        fetchImpl: options.transportOptions?.fetchImpl,
      });
    }
    poller.register(actionType, handler);
  };

  return {
    instrumented,
    adapter: adapter.name,
    recorder,
    transport,
    policyEngine,
    record: generic.record,
    wrap,
    registerCompensation,
    waitForDecision,
    flush: (timeoutMs?: number) => transport.drain(timeoutMs),
    close: () => {
      transport.close();
      policyEngine?.close();
      poller?.stop();
    },
  };
}

function mustHaveEndpoint(endpoint: string | undefined): string {
  if (!endpoint) {
    throw new Error(
      "track(): `endpoint` is required — pass `endpoint`, set ACCOUNTABILITY_API_URL, or provide a prebuilt `transport`.",
    );
  }
  return endpoint;
}

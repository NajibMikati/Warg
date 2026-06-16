/**
 * ──────────────────────────────────────────────────────────────────────────
 *  STORAGE ABSTRACTION
 * ──────────────────────────────────────────────────────────────────────────
 *
 * The API depends on this interface, NOT on Supabase directly, so the storage
 * layer can evolve independently (Principle #5: decoupled layers). Two backends:
 *
 *   • SupabaseStore — the production store (Postgres via @supabase/supabase-js).
 *   • LocalFileStore — a zero-config DEV fallback (writes .local-store/events.json)
 *     used automatically when Supabase env vars are absent, so the full loop runs
 *     out of the box for demos. NOT for production.
 *
 * Selection is automatic via `getStore()` based on environment variables.
 */

import { promises as fs } from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type {
  AgentEvent,
  Policy,
  PolicyOutcome,
  RedactionConfig,
  SealedEvent,
} from "@accountability/core";

export interface EventQuery {
  account_id?: string;
  agent_id?: string;
  session_id?: string;
  status?: string;
  action_type?: string;
  /**
   * Multi-select scopes (OR within a category). When present these take
   * precedence over their single-value counterparts above. Categories are
   * combined with AND (e.g. agent_ids AND statuses).
   */
  agent_ids?: string[];
  action_types?: string[];
  statuses?: string[];
  /**
   * Free-text needle, matched case-insensitively against agent_id, action_type,
   * authority, reasoning and tool_name. (See note in SupabaseStore.query about
   * the columns that back the table's "summary" derivation.)
   */
  search?: string;
  /** ISO timestamps (inclusive lower / upper bounds). */
  from?: string;
  to?: string;
  limit: number;
  offset: number;
}

export interface QueryResult {
  events: AgentEvent[];
  total: number;
}

/** Distinct values for the events filter dropdowns, scoped to one account. */
export interface EventFacets {
  agents: string[];
  actionTypes: string[];
}

/** A policy row as stored (always has an id + account_id). */
export type StoredPolicy = Policy & { id: string; account_id: string };

/** The React Flow graph persisted for a governance flow. Loosely typed at the
 * storage layer; the canonical shape + compiler live in lib/governance-compile. */
export interface FlowGraphJSON {
  nodes: unknown[];
  edges: unknown[];
}

/**
 * Reversibility classification of an action type. Follows the I/R/K/X taxonomy
 * from "Revisable by Design" (Zhai et al., 2026, arXiv:2604.23283) plus the
 * saga `pivot` (point of no return):
 *   idempotent   (I) — read-only / commutative; undo is a no-op
 *   reversible   (R) — has an exact inverse (restore the prior internal state)
 *   compensable  (K) — externally observable, but a forward compensating action exists
 *   pivot            — committed; once done the saga proceeds (no backward undo)
 *   irreversible (X) — no compensation possible
 */
export type ReversibilityClass =
  | "idempotent"
  | "reversible"
  | "compensable"
  | "pivot"
  | "irreversible";

/**
 * An inverse that executes as a tool call through a registered MCP server
 * (the "mcp" executor kind). argsTemplate values are literals or
 * "$.inputs.<key>" / "$.outcome.<key>" references into the original event.
 */
export interface InverseTool {
  server: string; // mcp_servers.slug
  tool: string;
  argsTemplate?: Record<string, unknown>;
}

/** A reversibility rule row: action_type -> classification + inverse action. */
export interface StoredReversibilityRule {
  id: string;
  account_id: string;
  action_type: string;
  classification: ReversibilityClass;
  inverse_action: string | null;
  note: string | null;
  inverse_tool?: InverseTool | null;
  created_at: string;
  updated_at: string;
}

/** A governance flow row (the Governance Canvas's saved guardrail). */
export interface StoredFlow {
  id: string;
  account_id: string;
  name: string;
  enabled: boolean;
  version: number;
  graph: FlowGraphJSON;
  created_at: string;
  updated_at: string;
}

/**
 * Per-agent roll-up for the Agents overview. An agent "exists" purely by having
 * sent ≥1 event — derived, never registered. Counts are exact; integrity is
 * computed separately by the API (verifyChain), never stored here.
 */
export interface AgentSummary {
  agent_id: string;
  total: number;
  completed: number;
  failed: number;
  blocked: number;
  pending: number;
  sessions: number;
  last_active: string;
}

/** An account (tenant). `slug` is the value stored in events/policies.account_id. */
export interface Account {
  id: string;
  slug: string;
  name: string;
}

/** An API key row as returned to the console (NEVER includes the hash/raw key). */
export interface StoredApiKey {
  id: string;
  account_id: string; // uuid
  account_slug: string;
  key_prefix: string;
  label: string | null;
  created_at: string;
  last_used_at: string | null;
  revoked: boolean;
}

/** Result of resolving a presented key to its owning account. */
export interface ResolvedKey {
  key_id: string;
  account_slug: string;
}

/** A connector credential row as returned to the console (hint only, never ciphertext). */
export interface StoredConnector {
  id: string;
  provider: string;
  key_hint: string;
  created_at: string;
  updated_at: string;
}

/** The webhook executor config as returned to the console (hint only). */
export interface StoredCompensationEndpoint {
  id: string;
  url: string;
  secret_hint: string;
  enabled: boolean;
  created_at: string;
}

export type CompensationJobStatus = "pending" | "claimed" | "executed" | "failed" | "expired";

/** One SDK-executor job. `descriptor` is { action_type, inputs, original, cone_root? }. */
export interface StoredCompensationJob {
  id: string;
  account_id: string; // account slug (matches events.account_id)
  agent_id: string;
  session_id: string;
  original_event_id: string;
  descriptor: Record<string, unknown>;
  idempotency_key: string;
  status: CompensationJobStatus;
  result: Record<string, unknown> | null;
  claimed_at: string | null;
  created_at: string;
}

/** A live SDK runtime row (serverless-safe presence; Phase 2 Part 0). */
export interface StoredSdkRuntime {
  account_id: string; // account slug
  agent_id: string;
  action_types: string[];
  last_seen_at: string;
}

/** A registered MCP server behind the warg proxy (/api/mcp/<slug>). */
export interface StoredMcpServer {
  id: string;
  account_id: string; // account slug
  slug: string;
  name: string;
  upstream_url: string;
  auth_hint: string | null;
  default_agent_id: string | null;
  record_full_traffic: boolean;
  hold_window_seconds: number;
  enabled: boolean;
  created_at: string;
  updated_at: string;
}

/** The deployment's Ed25519 signing key (seed stored encrypted only). */
export interface StoredSigningKey {
  key_id: string;
  encrypted_seed: string;
  public_key: string; // base64 raw public key — not secret
  created_at: string;
}

/** One session's chain head for checkpointing. */
export interface SessionHead {
  session_id: string;
  head_hash: string;
  event_count: number;
}

/** A signed integrity checkpoint (Merkle root over session heads). */
export interface StoredCheckpoint {
  id: string;
  account_id: string; // account slug
  created_at: string;
  root_hash: string;
  session_count: number;
  event_count: number;
  key_id: string;
  sig: string;
  published: boolean;
  publish_status: string | null;
}

export type ApprovalGrantStatus = "armed" | "consumed" | "expired";

/** An approve-then-retry grant (Phase 2 Part B). */
export interface StoredApprovalGrant {
  id: string;
  account_id: string; // account slug
  approval_event_id: string;
  agent_id: string;
  fingerprint: string;
  status: ApprovalGrantStatus;
  armed_at: string;
  expires_at: string;
  consumed_event_id: string | null;
}

/** Outcome of an atomic session append (see EventStore.appendBatch). */
export type AppendResult = { status: "ok" } | { status: "conflict" };

export interface EventStore {
  /** The current chain head (latest event's hash) for a session, or null. */
  sessionHead(sessionId: string): Promise<string | null>;
  /**
   * Insert sealed events. Returns count inserted. When `accountIdOverride` is
   * given (the account resolved from the API key), it is written to the
   * account_id COLUMN regardless of what the event's metadata says — this
   * attributes evidence to the authenticated account WITHOUT touching the
   * hashed event content, so verifyChain stays intact.
   */
  insert(events: SealedEvent[], accountIdOverride?: string): Promise<number>;
  /**
   * Atomically append pre-sealed events to ONE session iff the chain slot right
   * after `expectedPrev` is still empty (no sibling already chained off it).
   * Serializes concurrent appends to the same session so the chain cannot fork.
   *
   * Returns `{ status: "ok" }` when appended, `{ status: "conflict" }` when
   * another writer took the slot first (re-read the head and retry — see
   * `appendToSession`). Events within the batch must chain to one another and
   * the first must have `prev_hash === expectedPrev`.
   */
  appendBatch(
    sessionId: string,
    expectedPrev: string | null,
    events: SealedEvent[],
    accountIdOverride?: string,
  ): Promise<AppendResult>;
  /**
   * Health probe: is the atomic append path available? "missing" means the
   * append_batch migration has not been applied (surfaced via /api/health).
   */
  probeAtomicAppend(): Promise<"ok" | "missing">;
  /** Filtered, paginated, newest-first query for the console feed. */
  query(q: EventQuery): Promise<QueryResult>;
  /** Distinct agents + action types for an account (filter dropdowns). */
  facets(accountId: string): Promise<EventFacets>;
  /** All events for one session in CHAIN ORDER (oldest first) — for verifyChain. */
  bySession(sessionId: string): Promise<AgentEvent[]>;
  /** Fetch a single event by id (for the approval workflow). */
  getById(id: string): Promise<AgentEvent | null>;

  /**
   * List every distinct agent for an account with per-status counts, session
   * count and last-active time, newest activity first. Agent-count-agnostic.
   */
  listAgents(accountId: string): Promise<AgentSummary[]>;

  /** List policies for an account (newest first). */
  listPolicies(accountId: string): Promise<StoredPolicy[]>;
  /** Create a policy. Returns the stored row. */
  insertPolicy(policy: Policy): Promise<StoredPolicy>;
  /** Update a policy (partial). Returns the updated row, or null if not found. */
  updatePolicy(
    id: string,
    accountId: string,
    patch: Partial<Omit<StoredPolicy, "id" | "account_id">>,
  ): Promise<StoredPolicy | null>;
  /** Delete a policy. Returns true if a row was removed. */
  deletePolicy(id: string, accountId: string): Promise<boolean>;

  /** List governance flows for an account (newest first). */
  listGovernanceFlows(accountId: string): Promise<StoredFlow[]>;
  /** Fetch one flow by id (account-scoped). */
  getGovernanceFlow(id: string, accountId: string): Promise<StoredFlow | null>;
  /** Create a flow. Returns the stored row. */
  insertGovernanceFlow(input: {
    account_id: string;
    name: string;
    enabled?: boolean;
    graph: FlowGraphJSON;
  }): Promise<StoredFlow>;
  /** Update a flow (partial). Bumps version when the graph changes. */
  updateGovernanceFlow(
    id: string,
    accountId: string,
    patch: Partial<Pick<StoredFlow, "name" | "enabled" | "graph">>,
  ): Promise<StoredFlow | null>;
  /** Delete a flow. Returns true if removed. */
  deleteGovernanceFlow(id: string, accountId: string): Promise<boolean>;

  /** List reversibility rules for an account. */
  listReversibilityRules(accountId: string): Promise<StoredReversibilityRule[]>;
  /** Create or replace a rule (keyed by account_id + action_type). */
  upsertReversibilityRule(input: {
    account_id: string;
    action_type: string;
    classification: ReversibilityClass;
    inverse_action?: string | null;
    note?: string | null;
    inverse_tool?: InverseTool | null;
  }): Promise<StoredReversibilityRule>;
  /** Delete a rule by action_type. Returns true if removed. */
  deleteReversibilityRule(accountId: string, actionType: string): Promise<boolean>;
  /** Find events whose metadata.reverses == originalId (the compensations of it). */
  eventsReversing(accountId: string, originalId: string): Promise<AgentEvent[]>;

  /** The account's redaction config, or null when never set (use defaults). */
  getRedactionConfig(accountId: string): Promise<RedactionConfig | null>;
  /** Create or replace the account's redaction config. */
  saveRedactionConfig(accountId: string, config: RedactionConfig): Promise<void>;

  /**
   * The session's declared intent (goal text), or null. Session-level metadata,
   * NOT an event field — set once per session, read cheaply by the drift path.
   */
  getSessionIntent(accountId: string, sessionId: string): Promise<string | null>;
  /** Store the resolved session intent. First write wins (set once per session). */
  saveSessionIntent(accountId: string, sessionId: string, intent: string): Promise<void>;

  /** List all accounts (tenants). */
  listAccounts(): Promise<Account[]>;
  /** Resolve a key HASH to its (non-revoked) owning account, or null. */
  resolveApiKey(keyHash: string): Promise<ResolvedKey | null>;
  /** Record that a key was just used (best-effort). */
  touchApiKey(keyId: string): Promise<void>;
  /** Create a key for an account (by slug). Stores hash+prefix only. */
  createApiKey(input: {
    accountSlug: string;
    keyHash: string;
    keyPrefix: string;
    label?: string | null;
  }): Promise<StoredApiKey | null>;
  /** List an account's keys (newest first; never includes the hash). */
  listApiKeys(accountSlug: string): Promise<StoredApiKey[]>;
  /** Revoke a key (scoped to its account). Returns true if updated. */
  revokeApiKey(id: string, accountSlug: string): Promise<boolean>;

  /**
   * Upsert an account's provider key (gateway forwarding credential). Stores the
   * already-ENCRYPTED ciphertext only — encryption happens in the API layer.
   */
  saveProviderKey(input: {
    accountSlug: string;
    provider: string;
    encryptedKey: string;
  }): Promise<boolean>;
  /** Get the stored ciphertext for an account's provider key (server decrypts). */
  getProviderKeyCiphertext(
    accountSlug: string,
    provider: string,
  ): Promise<string | null>;
  /** List which providers an account has configured (never the key material). */
  listProviderKeys(
    accountSlug: string,
  ): Promise<{ provider: string; updated_at: string }[]>;

  /* ── Compensation executors (Phase 1) ──────────────────────────────────── */

  /** Upsert a connector credential (already-encrypted). Returns the row or null. */
  saveConnector(input: {
    accountSlug: string;
    provider: string;
    encryptedCredentials: string;
    keyHint: string;
  }): Promise<StoredConnector | null>;
  /** List an account's connectors (hint only, never ciphertext). */
  listConnectors(accountSlug: string): Promise<StoredConnector[]>;
  /** Ciphertext for one connector (server decrypts in the execute path only). */
  getConnectorCiphertext(accountSlug: string, provider: string): Promise<string | null>;
  /** Delete a connector (scoped to its account). True if a row was removed. */
  deleteConnector(id: string, accountSlug: string): Promise<boolean>;

  /** Upsert the account's webhook executor config (secret already encrypted). */
  saveCompensationEndpoint(input: {
    accountSlug: string;
    url: string;
    encryptedSigningSecret: string;
    secretHint: string;
    enabled: boolean;
  }): Promise<StoredCompensationEndpoint | null>;
  /** The endpoint WITH its encrypted secret (server-side execute/test path only). */
  getCompensationEndpoint(
    accountSlug: string,
  ): Promise<(StoredCompensationEndpoint & { encrypted_signing_secret: string }) | null>;
  /** Toggle the endpoint without re-submitting the secret. */
  setCompensationEndpointEnabled(accountSlug: string, enabled: boolean): Promise<boolean>;

  /**
   * Create an SDK-executor job. Structurally idempotent: a second create with
   * the same idempotency_key returns the EXISTING job with created: false.
   */
  createCompensationJob(input: {
    accountId: string;
    agentId: string;
    sessionId: string;
    originalEventId: string;
    descriptor: Record<string, unknown>;
    idempotencyKey: string;
  }): Promise<{ job: StoredCompensationJob; created: boolean }>;
  /** Atomically claim up to `limit` pending jobs for one agent (one winner per job). */
  claimCompensationJobs(
    accountId: string,
    agentId: string,
    limit: number,
  ): Promise<StoredCompensationJob[]>;
  getCompensationJob(id: string): Promise<StoredCompensationJob | null>;
  findCompensationJobByKey(idempotencyKey: string): Promise<StoredCompensationJob | null>;
  /** Settle a job (only from pending/claimed). Returns the row or null if already settled. */
  completeCompensationJob(
    id: string,
    status: "executed" | "failed",
    result: Record<string, unknown>,
  ): Promise<StoredCompensationJob | null>;
  /** Expire pending/claimed jobs older than ttlMs. Returns the expired rows. */
  expireCompensationJobs(accountId: string, ttlMs: number): Promise<StoredCompensationJob[]>;

  /* ── MCP door + approval grants + runtime presence (Phase 2) ──────────── */

  /** Upsert an SDK runtime heartbeat (called on every pending-jobs poll). */
  upsertSdkRuntime(accountId: string, agentId: string, actionTypes: string[]): Promise<void>;
  /** Runtimes seen within freshMs (the durable liveness source of truth). */
  listSdkRuntimes(accountId: string, freshMs: number): Promise<StoredSdkRuntime[]>;

  /** List an account's MCP servers (hint only, never ciphertext). */
  listMcpServers(accountSlug: string): Promise<StoredMcpServer[]>;
  /** One server WITH its encrypted auth (proxy forward path only). */
  getMcpServer(
    accountSlug: string,
    slug: string,
  ): Promise<(StoredMcpServer & { encrypted_auth: string | null }) | null>;
  /** Create or update a server (keyed by account + slug). Auth already encrypted. */
  saveMcpServer(input: {
    accountSlug: string;
    slug: string;
    name: string;
    upstreamUrl: string;
    encryptedAuth?: string | null;
    authHint?: string | null;
    defaultAgentId?: string | null;
    recordFullTraffic?: boolean;
    holdWindowSeconds?: number;
    enabled?: boolean;
  }): Promise<StoredMcpServer | null>;
  /** Delete a server (scoped to its account). True if a row was removed. */
  deleteMcpServer(id: string, accountSlug: string): Promise<boolean>;

  /**
   * Arm a retry grant for an approved held event. Idempotent per approval
   * event (UNIQUE on approval_event_id): re-arming returns the existing row.
   */
  armApprovalGrant(input: {
    accountId: string;
    approvalEventId: string;
    agentId: string;
    fingerprint: string;
    ttlMs: number;
  }): Promise<StoredApprovalGrant | null>;
  /**
   * Atomically consume one armed, unexpired grant matching the fingerprint
   * (armed -> consumed in a single statement; concurrent retries get exactly
   * one winner). Returns the consumed grant or null.
   */
  consumeApprovalGrant(
    accountId: string,
    agentId: string,
    fingerprint: string,
    consumedEventId?: string | null,
  ): Promise<StoredApprovalGrant | null>;
  /** The grant armed by one approval event, or null. Expiry computed on read. */
  getApprovalGrant(approvalEventId: string): Promise<StoredApprovalGrant | null>;

  /* ── Integrity: deployment signing key + checkpoints (Phase 4) ─────────── */

  /** The active deployment signing key (newest row), or null when none. */
  getSigningKey(): Promise<StoredSigningKey | null>;
  /** Persist a freshly generated signing key (seed already encrypted). */
  insertSigningKey(input: {
    keyId: string;
    encryptedSeed: string;
    publicKey: string;
  }): Promise<StoredSigningKey>;
  /** Latest event hash + event count of every session in an account. */
  sessionHeads(accountId: string): Promise<SessionHead[]>;
  /** Record a signed checkpoint (created_at is part of the signed payload). */
  insertCheckpoint(input: Omit<StoredCheckpoint, "id">): Promise<StoredCheckpoint>;
  /** Checkpoints for an account, newest first. */
  listCheckpoints(accountId: string, limit: number): Promise<StoredCheckpoint[]>;
  /** Record the anchor publish outcome for one checkpoint. */
  setCheckpointPublishStatus(id: string, published: boolean, status: string): Promise<void>;

  /** Backend label for diagnostics / UI. */
  readonly backend: "supabase" | "local-file";
}

/**
 * Make a free-text needle safe to embed in a PostgREST `or=(...)` ilike filter.
 * The `or` grammar is comma/paren-delimited and uses `*` as the ilike wildcard,
 * so we strip those reserved characters (treating the needle as a literal
 * substring) and bound the length. Returns "" when nothing usable remains.
 */
function sanitizeIlike(raw?: string): string {
  if (!raw) return "";
  return raw
    .trim()
    .replace(/[,()*\\"%]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
}

/**
 * True when a PostgREST/Postgres error means the RPC function does not exist
 * (migration not yet applied). PostgREST returns PGRST202 for "function not
 * found"; Postgres uses SQLSTATE 42883 ("undefined_function").
 */
/** Exact error raised when atomic append is unavailable and not overridden. */
export const MISSING_APPEND_BATCH_MESSAGE =
  "append_batch RPC missing: atomic append unavailable; refusing non-atomic write. " +
  "Run the migration or set WARG_ALLOW_NON_ATOMIC_APPEND=true for local development.";

/** Read at call time (not module load) so deploys and tests can flip it. */
function allowNonAtomicAppend(): boolean {
  return process.env["WARG_ALLOW_NON_ATOMIC_APPEND"] === "true";
}

function isMissingFunction(error: { code?: string; message?: string }): boolean {
  const code = error.code ?? "";
  if (code === "PGRST202" || code === "42883") return true;
  const msg = (error.message ?? "").toLowerCase();
  return msg.includes("could not find the function") || msg.includes("append_batch");
}

/** Extract the tenancy scope an event belongs to (from metadata, default). */
function accountIdOf(e: SealedEvent): string {
  const fromMeta = (e.metadata as Record<string, unknown>)?.account_id;
  return typeof fromMeta === "string" && fromMeta.length > 0 ? fromMeta : "default";
}

// ── Supabase backend ────────────────────────────────────────────────────────

/** Exported for unit tests (the fallback-gating contract); use getStore() in app code. */
export class SupabaseStore implements EventStore {
  readonly backend = "supabase" as const;
  private client: SupabaseClient;

  constructor(url: string, serviceKey: string) {
    this.client = createClient(url, serviceKey, {
      auth: { persistSession: false },
      // Next.js patches global fetch and caches it by default. supabase-js uses
      // fetch, so an identical read (e.g. the Agents aggregation) would be served
      // from the stale Data Cache forever. Force every server read to no-store so
      // the console always reflects live evidence — these routes are dynamic anyway.
      global: {
        fetch: (input: RequestInfo | URL, init?: RequestInit) =>
          fetch(input, { ...init, cache: "no-store" }),
      },
    });
  }

  async sessionHead(sessionId: string): Promise<string | null> {
    // The head is the most recent event in the session by timestamp.
    const { data, error } = await this.client
      .from("events")
      .select("hash")
      .eq("session_id", sessionId)
      .order("timestamp", { ascending: false })
      .limit(1);
    if (error) throw new Error(`sessionHead failed: ${error.message}`);
    return data && data.length > 0 ? (data[0]!.hash as string) : null;
  }

  async insert(events: SealedEvent[], accountIdOverride?: string): Promise<number> {
    if (events.length === 0) return 0;
    const rows = events.map((e) => toRow(e, accountIdOverride));
    const { error, count } = await this.client
      .from("events")
      .insert(rows, { count: "exact" });
    if (error) throw new Error(`insert failed: ${error.message}`);
    return count ?? events.length;
  }

  async appendBatch(
    sessionId: string,
    expectedPrev: string | null,
    events: SealedEvent[],
    accountIdOverride?: string,
  ): Promise<AppendResult> {
    if (events.length === 0) return { status: "ok" };
    const rows = events.map((e) => toRow(e, accountIdOverride));
    const { data, error } = await this.client.rpc("append_batch", {
      p_session_id: sessionId,
      p_expected_prev: expectedPrev,
      p_rows: rows,
    });
    if (error) {
      // Missing RPC = the atomic-append migration was not applied. Default is
      // to FAIL LOUDLY rather than silently forfeit the no-fork guarantee.
      // WARG_ALLOW_NON_ATOMIC_APPEND=true is a local-development escape hatch
      // that restores the legacy insert, logged at error level on EVERY write.
      if (isMissingFunction(error)) {
        if (!allowNonAtomicAppend()) {
          throw new Error(MISSING_APPEND_BATCH_MESSAGE);
        }
        console.error(
          `[warg:store] append_batch RPC missing — NON-ATOMIC fallback write to session ${sessionId} ` +
            "(WARG_ALLOW_NON_ATOMIC_APPEND=true). The no-fork guarantee is OFF. " +
            "Apply migration 20260617000000_atomic_append.sql.",
        );
        await this.insert(events, accountIdOverride);
        return { status: "ok" };
      }
      throw new Error(`appendBatch failed: ${error.message}`);
    }
    return data === true ? { status: "ok" } : { status: "conflict" };
  }

  async probeAtomicAppend(): Promise<"ok" | "missing"> {
    // Cheap, side-effect-free probe: an empty batch takes the advisory lock,
    // inserts nothing, and returns true — unless the function is missing.
    const { error } = await this.client.rpc("append_batch", {
      p_session_id: "__health__",
      p_expected_prev: null,
      p_rows: [],
    });
    return error && isMissingFunction(error) ? "missing" : "ok";
  }

  async query(q: EventQuery): Promise<QueryResult> {
    let builder = this.client
      .from("events")
      .select("*", { count: "exact" })
      .order("timestamp", { ascending: false });

    if (q.account_id) builder = builder.eq("account_id", q.account_id);
    if (q.session_id) builder = builder.eq("session_id", q.session_id);

    // Multi-select categories (OR within a category) win over single values.
    if (q.agent_ids && q.agent_ids.length > 0) builder = builder.in("agent_id", q.agent_ids);
    else if (q.agent_id) builder = builder.eq("agent_id", q.agent_id);

    if (q.statuses && q.statuses.length > 0) builder = builder.in("status", q.statuses);
    else if (q.status) builder = builder.eq("status", q.status);

    if (q.action_types && q.action_types.length > 0)
      builder = builder.in("action_type", q.action_types);
    else if (q.action_type) builder = builder.eq("action_type", q.action_type);

    if (q.from) builder = builder.gte("timestamp", q.from);
    if (q.to) builder = builder.lte("timestamp", q.to);

    // Free-text: a single ilike OR across the text columns. We search the columns
    // that BACK the grid's "summary" (tool_name, reasoning) rather than the
    // derived string itself — the inputs portion of a summary is JSONB and isn't
    // part of this full-text match (documented limitation).
    const needle = sanitizeIlike(q.search);
    if (needle) {
      const pat = `*${needle}*`;
      builder = builder.or(
        [
          `agent_id.ilike.${pat}`,
          `action_type.ilike.${pat}`,
          `authority.ilike.${pat}`,
          `reasoning.ilike.${pat}`,
          `tool_name.ilike.${pat}`,
        ].join(","),
      );
    }

    builder = builder.range(q.offset, q.offset + q.limit - 1);

    const { data, error, count } = await builder;
    if (error) throw new Error(`query failed: ${error.message}`);
    return {
      events: (data ?? []).map(fromRow),
      total: count ?? (data ?? []).length,
    };
  }

  async facets(accountId: string): Promise<EventFacets> {
    // Agents: the server-side GROUP BY roll-up — complete + agent-count-agnostic.
    const agents = (await this.listAgents(accountId)).map((a) => a.agent_id);
    // Action types: distinct over a bounded recent window (action types are a
    // small, slow-changing set, so a window is plenty and stays cheap).
    const { data, error } = await this.client
      .from("events")
      .select("action_type")
      .eq("account_id", accountId)
      .order("timestamp", { ascending: false })
      .limit(5000);
    if (error) throw new Error(`facets failed: ${error.message}`);
    const actionTypes = Array.from(
      new Set((data ?? []).map((r) => r.action_type as string).filter(Boolean)),
    ).sort();
    return { agents, actionTypes };
  }

  async bySession(sessionId: string): Promise<AgentEvent[]> {
    const { data, error } = await this.client
      .from("events")
      .select("*")
      .eq("session_id", sessionId)
      .order("timestamp", { ascending: true });
    if (error) throw new Error(`bySession failed: ${error.message}`);
    return (data ?? []).map(fromRow);
  }

  async getById(id: string): Promise<AgentEvent | null> {
    const { data, error } = await this.client
      .from("events")
      .select("*")
      .eq("id", id)
      .limit(1);
    if (error) throw new Error(`getById failed: ${error.message}`);
    return data && data.length > 0 ? fromRow(data[0]!) : null;
  }

  async listAgents(accountId: string): Promise<AgentSummary[]> {
    // Preferred path: a server-side GROUP BY via the account_agents() function
    // (20260612 migration) — scales to any agent count without shipping rows.
    const { data, error } = await this.client.rpc("account_agents", {
      p_account_id: accountId,
    });
    if (!error && data) {
      return (data as Record<string, unknown>[]).map((r) => ({
        agent_id: r.agent_id as string,
        total: Number(r.total ?? 0),
        completed: Number(r.completed ?? 0),
        failed: Number(r.failed ?? 0),
        blocked: Number(r.blocked ?? 0),
        pending: Number(r.pending ?? 0),
        sessions: Number(r.sessions ?? 0),
        last_active: new Date(r.last_active as string).toISOString(),
      }));
    }
    // Fallback (e.g. migration not applied yet): aggregate in the app over a
    // bounded recent window so the Agents view never hard-fails. Correct, just
    // not as cheap as the RPC; applying the migration upgrades it transparently.
    return this.aggregateAgentsFallback(accountId);
  }

  private async aggregateAgentsFallback(accountId: string): Promise<AgentSummary[]> {
    const { data, error } = await this.client
      .from("events")
      .select("agent_id, status, session_id, timestamp")
      .eq("account_id", accountId)
      .order("timestamp", { ascending: false })
      .limit(10000);
    if (error) throw new Error(`listAgents fallback failed: ${error.message}`);
    const byAgent = new Map<string, AgentSummary & { _sessions: Set<string> }>();
    for (const row of (data ?? []) as Record<string, unknown>[]) {
      const agentId = row.agent_id as string;
      const status = row.status as string;
      const ts = new Date(row.timestamp as string).toISOString();
      let a = byAgent.get(agentId);
      if (!a) {
        a = {
          agent_id: agentId,
          total: 0,
          completed: 0,
          failed: 0,
          blocked: 0,
          pending: 0,
          sessions: 0,
          last_active: ts,
          _sessions: new Set<string>(),
        };
        byAgent.set(agentId, a);
      }
      a.total += 1;
      if (status === "completed") a.completed += 1;
      else if (status === "failed") a.failed += 1;
      else if (status === "blocked") a.blocked += 1;
      else if (status === "pending") a.pending += 1;
      if (row.session_id) a._sessions.add(row.session_id as string);
      if (ts > a.last_active) a.last_active = ts;
    }
    return Array.from(byAgent.values())
      .map(({ _sessions, ...a }) => ({ ...a, sessions: _sessions.size }))
      .sort((a, b) => b.last_active.localeCompare(a.last_active));
  }

  async listPolicies(accountId: string): Promise<StoredPolicy[]> {
    const { data, error } = await this.client
      .from("policies")
      .select("*")
      .eq("account_id", accountId)
      .order("priority", { ascending: true })
      .order("created_at", { ascending: false });
    if (error) throw new Error(`listPolicies failed: ${error.message}`);
    return (data ?? []).map(rowToPolicy);
  }

  async insertPolicy(policy: Policy): Promise<StoredPolicy> {
    const { data, error } = await this.client
      .from("policies")
      .insert(policyToRow(policy))
      .select()
      .single();
    if (error) throw new Error(`insertPolicy failed: ${error.message}`);
    return rowToPolicy(data);
  }

  async updatePolicy(
    id: string,
    accountId: string,
    patch: Partial<Omit<StoredPolicy, "id" | "account_id">>,
  ): Promise<StoredPolicy | null> {
    const { data, error } = await this.client
      .from("policies")
      .update(policyPatchToRow(patch))
      .eq("id", id)
      .eq("account_id", accountId)
      .select()
      .maybeSingle();
    if (error) throw new Error(`updatePolicy failed: ${error.message}`);
    return data ? rowToPolicy(data) : null;
  }

  async deletePolicy(id: string, accountId: string): Promise<boolean> {
    const { error, count } = await this.client
      .from("policies")
      .delete({ count: "exact" })
      .eq("id", id)
      .eq("account_id", accountId);
    if (error) throw new Error(`deletePolicy failed: ${error.message}`);
    return (count ?? 0) > 0;
  }

  async listGovernanceFlows(accountId: string): Promise<StoredFlow[]> {
    const { data, error } = await this.client
      .from("governance_flows")
      .select("*")
      .eq("account_id", accountId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(`listGovernanceFlows failed: ${error.message}`);
    return (data ?? []).map(toFlow);
  }

  async getGovernanceFlow(id: string, accountId: string): Promise<StoredFlow | null> {
    const { data, error } = await this.client
      .from("governance_flows")
      .select("*")
      .eq("id", id)
      .eq("account_id", accountId)
      .maybeSingle();
    if (error) throw new Error(`getGovernanceFlow failed: ${error.message}`);
    return data ? toFlow(data) : null;
  }

  async insertGovernanceFlow(input: {
    account_id: string;
    name: string;
    enabled?: boolean;
    graph: FlowGraphJSON;
  }): Promise<StoredFlow> {
    const { data, error } = await this.client
      .from("governance_flows")
      .insert({
        account_id: input.account_id,
        name: input.name,
        enabled: input.enabled ?? false,
        graph: input.graph,
      })
      .select("*")
      .single();
    if (error) throw new Error(`insertGovernanceFlow failed: ${error.message}`);
    return toFlow(data);
  }

  async updateGovernanceFlow(
    id: string,
    accountId: string,
    patch: Partial<Pick<StoredFlow, "name" | "enabled" | "graph">>,
  ): Promise<StoredFlow | null> {
    const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (patch.name !== undefined) row.name = patch.name;
    if (patch.enabled !== undefined) row.enabled = patch.enabled;
    if (patch.graph !== undefined) row.graph = patch.graph;
    // Bump the version on any graph change (cheap optimistic versioning).
    const { data, error } = await this.client
      .from("governance_flows")
      .update(
        patch.graph !== undefined
          ? { ...row, version: await this.nextFlowVersion(id, accountId) }
          : row,
      )
      .eq("id", id)
      .eq("account_id", accountId)
      .select("*")
      .maybeSingle();
    if (error) throw new Error(`updateGovernanceFlow failed: ${error.message}`);
    return data ? toFlow(data) : null;
  }

  private async nextFlowVersion(id: string, accountId: string): Promise<number> {
    const { data } = await this.client
      .from("governance_flows")
      .select("version")
      .eq("id", id)
      .eq("account_id", accountId)
      .maybeSingle();
    return ((data?.version as number) ?? 1) + 1;
  }

  async deleteGovernanceFlow(id: string, accountId: string): Promise<boolean> {
    const { error, count } = await this.client
      .from("governance_flows")
      .delete({ count: "exact" })
      .eq("id", id)
      .eq("account_id", accountId);
    if (error) throw new Error(`deleteGovernanceFlow failed: ${error.message}`);
    return (count ?? 0) > 0;
  }

  async listReversibilityRules(accountId: string): Promise<StoredReversibilityRule[]> {
    const { data, error } = await this.client
      .from("reversibility_rules")
      .select("*")
      .eq("account_id", accountId)
      .order("action_type", { ascending: true });
    if (error) throw new Error(`listReversibilityRules failed: ${error.message}`);
    return (data ?? []) as StoredReversibilityRule[];
  }

  async upsertReversibilityRule(input: {
    account_id: string;
    action_type: string;
    classification: ReversibilityClass;
    inverse_action?: string | null;
    note?: string | null;
    inverse_tool?: InverseTool | null;
  }): Promise<StoredReversibilityRule> {
    const { data, error } = await this.client
      .from("reversibility_rules")
      .upsert(
        {
          account_id: input.account_id,
          action_type: input.action_type,
          classification: input.classification,
          inverse_action: input.inverse_action ?? null,
          note: input.note ?? null,
          inverse_tool: input.inverse_tool ?? null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "account_id,action_type" },
      )
      .select("*")
      .single();
    if (error) throw new Error(`upsertReversibilityRule failed: ${error.message}`);
    return data as StoredReversibilityRule;
  }

  async deleteReversibilityRule(accountId: string, actionType: string): Promise<boolean> {
    const { error, count } = await this.client
      .from("reversibility_rules")
      .delete({ count: "exact" })
      .eq("account_id", accountId)
      .eq("action_type", actionType);
    if (error) throw new Error(`deleteReversibilityRule failed: ${error.message}`);
    return (count ?? 0) > 0;
  }

  async getRedactionConfig(accountId: string): Promise<RedactionConfig | null> {
    const { data, error } = await this.client
      .from("redaction_config")
      .select("config")
      .eq("account_id", accountId)
      .maybeSingle();
    if (error) throw new Error(`getRedactionConfig failed: ${error.message}`);
    return (data?.config as RedactionConfig | undefined) ?? null;
  }

  async saveRedactionConfig(accountId: string, config: RedactionConfig): Promise<void> {
    const { error } = await this.client
      .from("redaction_config")
      .upsert(
        { account_id: accountId, config, updated_at: new Date().toISOString() },
        { onConflict: "account_id" },
      );
    if (error) throw new Error(`saveRedactionConfig failed: ${error.message}`);
  }

  async getSessionIntent(accountId: string, sessionId: string): Promise<string | null> {
    const { data, error } = await this.client
      .from("session_intent")
      .select("intent")
      .eq("account_id", accountId)
      .eq("session_id", sessionId)
      .maybeSingle();
    if (error) throw new Error(`getSessionIntent failed: ${error.message}`);
    const intent = data?.intent;
    return typeof intent === "string" && intent.length > 0 ? intent : null;
  }

  async saveSessionIntent(accountId: string, sessionId: string, intent: string): Promise<void> {
    // First write wins: the intent is set once per session. ignoreDuplicates
    // keeps a later derivation from clobbering an explicit declaration.
    const { error } = await this.client
      .from("session_intent")
      .upsert(
        { account_id: accountId, session_id: sessionId, intent },
        { onConflict: "account_id,session_id", ignoreDuplicates: true },
      );
    if (error) throw new Error(`saveSessionIntent failed: ${error.message}`);
  }

  async eventsReversing(accountId: string, originalId: string): Promise<AgentEvent[]> {
    const { data, error } = await this.client
      .from("events")
      .select("*")
      .eq("account_id", accountId)
      .filter("metadata->>reverses", "eq", originalId)
      .order("timestamp", { ascending: true });
    if (error) throw new Error(`eventsReversing failed: ${error.message}`);
    return (data ?? []).map(fromRow);
  }

  async listAccounts(): Promise<Account[]> {
    const { data, error } = await this.client
      .from("accounts")
      .select("id, slug, name")
      .order("created_at", { ascending: true });
    if (error) throw new Error(`listAccounts failed: ${error.message}`);
    return (data ?? []) as Account[];
  }

  private async accountIdForSlug(slug: string): Promise<string | null> {
    const { data, error } = await this.client
      .from("accounts")
      .select("id")
      .eq("slug", slug)
      .limit(1);
    if (error) throw new Error(`accountIdForSlug failed: ${error.message}`);
    return data && data.length > 0 ? (data[0]!.id as string) : null;
  }

  async resolveApiKey(keyHash: string): Promise<ResolvedKey | null> {
    const { data, error } = await this.client
      .from("api_keys")
      .select("id, revoked, accounts!inner(slug)")
      .eq("key_hash", keyHash)
      .eq("revoked", false)
      .limit(1);
    if (error) throw new Error(`resolveApiKey failed: ${error.message}`);
    if (!data || data.length === 0) return null;
    const row = data[0] as { id: string; accounts: { slug: string } | { slug: string }[] };
    const slug = Array.isArray(row.accounts) ? row.accounts[0]?.slug : row.accounts?.slug;
    if (!slug) return null;
    return { key_id: row.id, account_slug: slug };
  }

  async touchApiKey(keyId: string): Promise<void> {
    await this.client
      .from("api_keys")
      .update({ last_used_at: new Date().toISOString() })
      .eq("id", keyId);
  }

  async createApiKey(input: {
    accountSlug: string;
    keyHash: string;
    keyPrefix: string;
    label?: string | null;
  }): Promise<StoredApiKey | null> {
    const accountId = await this.accountIdForSlug(input.accountSlug);
    if (!accountId) return null;
    const { data, error } = await this.client
      .from("api_keys")
      .insert({
        account_id: accountId,
        key_hash: input.keyHash,
        key_prefix: input.keyPrefix,
        label: input.label ?? null,
      })
      .select("id, account_id, key_prefix, label, created_at, last_used_at, revoked")
      .single();
    if (error) throw new Error(`createApiKey failed: ${error.message}`);
    return { ...(data as Omit<StoredApiKey, "account_slug">), account_slug: input.accountSlug };
  }

  async listApiKeys(accountSlug: string): Promise<StoredApiKey[]> {
    const accountId = await this.accountIdForSlug(accountSlug);
    if (!accountId) return [];
    const { data, error } = await this.client
      .from("api_keys")
      .select("id, account_id, key_prefix, label, created_at, last_used_at, revoked")
      .eq("account_id", accountId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(`listApiKeys failed: ${error.message}`);
    return (data ?? []).map((r) => ({
      ...(r as Omit<StoredApiKey, "account_slug">),
      account_slug: accountSlug,
    }));
  }

  async revokeApiKey(id: string, accountSlug: string): Promise<boolean> {
    const accountId = await this.accountIdForSlug(accountSlug);
    if (!accountId) return false;
    const { error, count } = await this.client
      .from("api_keys")
      .update({ revoked: true }, { count: "exact" })
      .eq("id", id)
      .eq("account_id", accountId);
    if (error) throw new Error(`revokeApiKey failed: ${error.message}`);
    return (count ?? 0) > 0;
  }

  async saveProviderKey(input: {
    accountSlug: string;
    provider: string;
    encryptedKey: string;
  }): Promise<boolean> {
    const accountId = await this.accountIdForSlug(input.accountSlug);
    if (!accountId) return false;
    const { error } = await this.client.from("provider_keys").upsert(
      {
        account_id: accountId,
        provider: input.provider,
        encrypted_key: input.encryptedKey,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "account_id,provider" },
    );
    if (error) throw new Error(`saveProviderKey failed: ${error.message}`);
    return true;
  }

  async getProviderKeyCiphertext(
    accountSlug: string,
    provider: string,
  ): Promise<string | null> {
    const accountId = await this.accountIdForSlug(accountSlug);
    if (!accountId) return null;
    const { data, error } = await this.client
      .from("provider_keys")
      .select("encrypted_key")
      .eq("account_id", accountId)
      .eq("provider", provider)
      .limit(1);
    if (error) throw new Error(`getProviderKeyCiphertext failed: ${error.message}`);
    return data && data.length > 0 ? (data[0]!.encrypted_key as string) : null;
  }

  async listProviderKeys(
    accountSlug: string,
  ): Promise<{ provider: string; updated_at: string }[]> {
    const accountId = await this.accountIdForSlug(accountSlug);
    if (!accountId) return [];
    const { data, error } = await this.client
      .from("provider_keys")
      .select("provider, updated_at")
      .eq("account_id", accountId);
    if (error) throw new Error(`listProviderKeys failed: ${error.message}`);
    return (data ?? []) as { provider: string; updated_at: string }[];
  }

  /* ── Compensation executors (Phase 1) ──────────────────────────────────── */

  async saveConnector(input: {
    accountSlug: string;
    provider: string;
    encryptedCredentials: string;
    keyHint: string;
  }): Promise<StoredConnector | null> {
    const accountId = await this.accountIdForSlug(input.accountSlug);
    if (!accountId) return null;
    const { data, error } = await this.client
      .from("connector_credentials")
      .upsert(
        {
          account_id: accountId,
          provider: input.provider,
          encrypted_credentials: input.encryptedCredentials,
          key_hint: input.keyHint,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "account_id,provider" },
      )
      .select("id, provider, key_hint, created_at, updated_at")
      .single();
    if (error) throw new Error(`saveConnector failed: ${error.message}`);
    return data as StoredConnector;
  }

  async listConnectors(accountSlug: string): Promise<StoredConnector[]> {
    const accountId = await this.accountIdForSlug(accountSlug);
    if (!accountId) return [];
    const { data, error } = await this.client
      .from("connector_credentials")
      .select("id, provider, key_hint, created_at, updated_at")
      .eq("account_id", accountId);
    if (error) throw new Error(`listConnectors failed: ${error.message}`);
    return (data ?? []) as StoredConnector[];
  }

  async getConnectorCiphertext(accountSlug: string, provider: string): Promise<string | null> {
    const accountId = await this.accountIdForSlug(accountSlug);
    if (!accountId) return null;
    const { data, error } = await this.client
      .from("connector_credentials")
      .select("encrypted_credentials")
      .eq("account_id", accountId)
      .eq("provider", provider)
      .limit(1);
    if (error) throw new Error(`getConnectorCiphertext failed: ${error.message}`);
    return data && data.length > 0 ? (data[0]!.encrypted_credentials as string) : null;
  }

  async deleteConnector(id: string, accountSlug: string): Promise<boolean> {
    const accountId = await this.accountIdForSlug(accountSlug);
    if (!accountId) return false;
    const { error, count } = await this.client
      .from("connector_credentials")
      .delete({ count: "exact" })
      .eq("id", id)
      .eq("account_id", accountId);
    if (error) throw new Error(`deleteConnector failed: ${error.message}`);
    return (count ?? 0) > 0;
  }

  async saveCompensationEndpoint(input: {
    accountSlug: string;
    url: string;
    encryptedSigningSecret: string;
    secretHint: string;
    enabled: boolean;
  }): Promise<StoredCompensationEndpoint | null> {
    const accountId = await this.accountIdForSlug(input.accountSlug);
    if (!accountId) return null;
    const { data, error } = await this.client
      .from("compensation_endpoints")
      .upsert(
        {
          account_id: accountId,
          url: input.url,
          encrypted_signing_secret: input.encryptedSigningSecret,
          secret_hint: input.secretHint,
          enabled: input.enabled,
        },
        { onConflict: "account_id" },
      )
      .select("id, url, secret_hint, enabled, created_at")
      .single();
    if (error) throw new Error(`saveCompensationEndpoint failed: ${error.message}`);
    return data as StoredCompensationEndpoint;
  }

  async getCompensationEndpoint(
    accountSlug: string,
  ): Promise<(StoredCompensationEndpoint & { encrypted_signing_secret: string }) | null> {
    const accountId = await this.accountIdForSlug(accountSlug);
    if (!accountId) return null;
    const { data, error } = await this.client
      .from("compensation_endpoints")
      .select("id, url, secret_hint, enabled, created_at, encrypted_signing_secret")
      .eq("account_id", accountId)
      .limit(1);
    if (error) throw new Error(`getCompensationEndpoint failed: ${error.message}`);
    return data && data.length > 0
      ? (data[0] as StoredCompensationEndpoint & { encrypted_signing_secret: string })
      : null;
  }

  async setCompensationEndpointEnabled(accountSlug: string, enabled: boolean): Promise<boolean> {
    const accountId = await this.accountIdForSlug(accountSlug);
    if (!accountId) return false;
    const { error, count } = await this.client
      .from("compensation_endpoints")
      .update({ enabled }, { count: "exact" })
      .eq("account_id", accountId);
    if (error) throw new Error(`setCompensationEndpointEnabled failed: ${error.message}`);
    return (count ?? 0) > 0;
  }

  async createCompensationJob(input: {
    accountId: string;
    agentId: string;
    sessionId: string;
    originalEventId: string;
    descriptor: Record<string, unknown>;
    idempotencyKey: string;
  }): Promise<{ job: StoredCompensationJob; created: boolean }> {
    const { data, error } = await this.client
      .from("compensation_jobs")
      .insert({
        account_id: input.accountId,
        agent_id: input.agentId,
        session_id: input.sessionId,
        original_event_id: input.originalEventId,
        compensation_descriptor: input.descriptor,
        idempotency_key: input.idempotencyKey,
        status: "pending",
      })
      .select("*")
      .single();
    if (!error && data) return { job: jobFromRow(data), created: true };
    // Unique violation on idempotency_key: the job already exists — return it.
    // A failed/expired job is REOPENED so undo stays retryable; an executed
    // job is never reopened (double-execution stays structurally impossible).
    if (error && (error.code === "23505" || /duplicate|unique/i.test(error.message))) {
      const existing = await this.findCompensationJobByKey(input.idempotencyKey);
      if (existing) {
        if (existing.status === "failed" || existing.status === "expired") {
          const { data: reopened, error: reopenErr } = await this.client
            .from("compensation_jobs")
            .update({ status: "pending", claimed_at: null, result: null })
            .eq("id", existing.id)
            .in("status", ["failed", "expired"])
            .select("*");
          if (!reopenErr && reopened && reopened.length > 0) {
            return { job: jobFromRow(reopened[0]!), created: false };
          }
        }
        return { job: existing, created: false };
      }
    }
    throw new Error(`createCompensationJob failed: ${error?.message ?? "unknown"}`);
  }

  async claimCompensationJobs(
    accountId: string,
    agentId: string,
    limit: number,
  ): Promise<StoredCompensationJob[]> {
    const { data, error } = await this.client.rpc("claim_compensation_jobs", {
      p_account: accountId,
      p_agent: agentId,
      p_limit: limit,
    });
    if (error) {
      throw new Error(
        `claimCompensationJobs failed: ${error.message}. ` +
          "If the function is missing, apply migration 20260620000000_compensation_jobs.sql.",
      );
    }
    return ((data ?? []) as Record<string, unknown>[]).map(jobFromRow);
  }

  async getCompensationJob(id: string): Promise<StoredCompensationJob | null> {
    const { data, error } = await this.client
      .from("compensation_jobs")
      .select("*")
      .eq("id", id)
      .limit(1);
    if (error) throw new Error(`getCompensationJob failed: ${error.message}`);
    return data && data.length > 0 ? jobFromRow(data[0]!) : null;
  }

  async findCompensationJobByKey(idempotencyKey: string): Promise<StoredCompensationJob | null> {
    const { data, error } = await this.client
      .from("compensation_jobs")
      .select("*")
      .eq("idempotency_key", idempotencyKey)
      .limit(1);
    if (error) throw new Error(`findCompensationJobByKey failed: ${error.message}`);
    return data && data.length > 0 ? jobFromRow(data[0]!) : null;
  }

  async completeCompensationJob(
    id: string,
    status: "executed" | "failed",
    result: Record<string, unknown>,
  ): Promise<StoredCompensationJob | null> {
    const { data, error } = await this.client
      .from("compensation_jobs")
      .update({ status, result })
      .eq("id", id)
      .in("status", ["pending", "claimed"])
      .select("*");
    if (error) throw new Error(`completeCompensationJob failed: ${error.message}`);
    return data && data.length > 0 ? jobFromRow(data[0]!) : null;
  }

  async expireCompensationJobs(accountId: string, ttlMs: number): Promise<StoredCompensationJob[]> {
    const cutoff = new Date(Date.now() - ttlMs).toISOString();
    const { data, error } = await this.client
      .from("compensation_jobs")
      .update({ status: "expired" })
      .eq("account_id", accountId)
      .in("status", ["pending", "claimed"])
      .lt("created_at", cutoff)
      .select("*");
    if (error) throw new Error(`expireCompensationJobs failed: ${error.message}`);
    return ((data ?? []) as Record<string, unknown>[]).map(jobFromRow);
  }

  /* ── MCP door + approval grants + runtime presence (Phase 2) ──────────── */

  async upsertSdkRuntime(
    accountId: string,
    agentId: string,
    actionTypes: string[],
  ): Promise<void> {
    const { error } = await this.client.from("sdk_runtimes").upsert(
      {
        account_id: accountId,
        agent_id: agentId,
        action_types: actionTypes,
        last_seen_at: new Date().toISOString(),
      },
      { onConflict: "account_id,agent_id" },
    );
    if (error) throw new Error(`upsertSdkRuntime failed: ${error.message}`);
  }

  async listSdkRuntimes(accountId: string, freshMs: number): Promise<StoredSdkRuntime[]> {
    const cutoff = new Date(Date.now() - freshMs).toISOString();
    const { data, error } = await this.client
      .from("sdk_runtimes")
      .select("*")
      .eq("account_id", accountId)
      .gte("last_seen_at", cutoff)
      .order("agent_id", { ascending: true });
    if (error) throw new Error(`listSdkRuntimes failed: ${error.message}`);
    return ((data ?? []) as Record<string, unknown>[]).map(sdkRuntimeFromRow);
  }

  async listMcpServers(accountSlug: string): Promise<StoredMcpServer[]> {
    const { data, error } = await this.client
      .from("mcp_servers")
      .select(MCP_SERVER_COLUMNS)
      .eq("account_id", accountSlug)
      .order("created_at", { ascending: true });
    if (error) throw new Error(`listMcpServers failed: ${error.message}`);
    return ((data ?? []) as Record<string, unknown>[]).map(mcpServerFromRow);
  }

  async getMcpServer(
    accountSlug: string,
    slug: string,
  ): Promise<(StoredMcpServer & { encrypted_auth: string | null }) | null> {
    const { data, error } = await this.client
      .from("mcp_servers")
      .select(`${MCP_SERVER_COLUMNS}, encrypted_auth`)
      .eq("account_id", accountSlug)
      .eq("slug", slug)
      .limit(1);
    if (error) throw new Error(`getMcpServer failed: ${error.message}`);
    if (!data || data.length === 0) return null;
    const row = data[0]! as Record<string, unknown>;
    return {
      ...mcpServerFromRow(row),
      encrypted_auth: (row.encrypted_auth ?? null) as string | null,
    };
  }

  async saveMcpServer(input: {
    accountSlug: string;
    slug: string;
    name: string;
    upstreamUrl: string;
    encryptedAuth?: string | null;
    authHint?: string | null;
    defaultAgentId?: string | null;
    recordFullTraffic?: boolean;
    holdWindowSeconds?: number;
    enabled?: boolean;
  }): Promise<StoredMcpServer | null> {
    const row: Record<string, unknown> = {
      account_id: input.accountSlug,
      slug: input.slug,
      name: input.name,
      upstream_url: input.upstreamUrl,
      default_agent_id: input.defaultAgentId ?? null,
      record_full_traffic: input.recordFullTraffic ?? false,
      hold_window_seconds: input.holdWindowSeconds ?? 50,
      enabled: input.enabled ?? true,
      updated_at: new Date().toISOString(),
    };
    // Only overwrite stored auth when the caller supplied one (undefined = keep).
    if (input.encryptedAuth !== undefined) {
      row.encrypted_auth = input.encryptedAuth;
      row.auth_hint = input.authHint ?? null;
    }
    const { data, error } = await this.client
      .from("mcp_servers")
      .upsert(row, { onConflict: "account_id,slug" })
      .select(MCP_SERVER_COLUMNS)
      .single();
    if (error) throw new Error(`saveMcpServer failed: ${error.message}`);
    return data ? mcpServerFromRow(data as Record<string, unknown>) : null;
  }

  async deleteMcpServer(id: string, accountSlug: string): Promise<boolean> {
    const { error, count } = await this.client
      .from("mcp_servers")
      .delete({ count: "exact" })
      .eq("id", id)
      .eq("account_id", accountSlug);
    if (error) throw new Error(`deleteMcpServer failed: ${error.message}`);
    return (count ?? 0) > 0;
  }

  async armApprovalGrant(input: {
    accountId: string;
    approvalEventId: string;
    agentId: string;
    fingerprint: string;
    ttlMs: number;
  }): Promise<StoredApprovalGrant | null> {
    const { data, error } = await this.client
      .from("approval_grants")
      .insert({
        account_id: input.accountId,
        approval_event_id: input.approvalEventId,
        agent_id: input.agentId,
        fingerprint: input.fingerprint,
        status: "armed",
        expires_at: new Date(Date.now() + input.ttlMs).toISOString(),
      })
      .select("*")
      .single();
    if (!error && data) return grantFromRow(data as Record<string, unknown>);
    // UNIQUE on approval_event_id: already armed — return the existing grant.
    if (error && (error.code === "23505" || /duplicate|unique/i.test(error.message))) {
      return this.getApprovalGrant(input.approvalEventId);
    }
    throw new Error(`armApprovalGrant failed: ${error?.message ?? "unknown"}`);
  }

  async consumeApprovalGrant(
    accountId: string,
    agentId: string,
    fingerprint: string,
    consumedEventId?: string | null,
  ): Promise<StoredApprovalGrant | null> {
    const { data, error } = await this.client.rpc("consume_approval_grant", {
      p_account: accountId,
      p_agent: agentId,
      p_fingerprint: fingerprint,
      p_consumed_by: consumedEventId ?? null,
    });
    if (error) {
      throw new Error(
        `consumeApprovalGrant failed: ${error.message}. ` +
          "If the function is missing, apply migration 20260623000000_approval_grants.sql.",
      );
    }
    const rows = (data ?? []) as Record<string, unknown>[];
    return rows.length > 0 ? grantFromRow(rows[0]!) : null;
  }

  async getApprovalGrant(approvalEventId: string): Promise<StoredApprovalGrant | null> {
    const { data, error } = await this.client
      .from("approval_grants")
      .select("*")
      .eq("approval_event_id", approvalEventId)
      .limit(1);
    if (error) throw new Error(`getApprovalGrant failed: ${error.message}`);
    return data && data.length > 0 ? grantFromRow(data[0]! as Record<string, unknown>) : null;
  }

  /* ── Integrity: signing key + checkpoints (Phase 4) ──────────────────── */

  async getSigningKey(): Promise<StoredSigningKey | null> {
    const { data, error } = await this.client
      .from("signing_keys")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(1);
    if (error) throw new Error(`getSigningKey failed: ${error.message}`);
    return data && data.length > 0 ? (data[0] as StoredSigningKey) : null;
  }

  async insertSigningKey(input: {
    keyId: string;
    encryptedSeed: string;
    publicKey: string;
  }): Promise<StoredSigningKey> {
    const { data, error } = await this.client
      .from("signing_keys")
      .insert({
        key_id: input.keyId,
        encrypted_seed: input.encryptedSeed,
        public_key: input.publicKey,
      })
      .select("*")
      .single();
    if (error) throw new Error(`insertSigningKey failed: ${error.message}`);
    return data as StoredSigningKey;
  }

  async sessionHeads(accountId: string): Promise<SessionHead[]> {
    const { data, error } = await this.client.rpc("session_heads", { p_account: accountId });
    if (error) throw new Error(`sessionHeads failed: ${error.message}`);
    return ((data ?? []) as Record<string, unknown>[]).map((r) => ({
      session_id: String(r.session_id),
      head_hash: String(r.head_hash),
      event_count: Number(r.event_count),
    }));
  }

  async insertCheckpoint(input: Omit<StoredCheckpoint, "id">): Promise<StoredCheckpoint> {
    const { data, error } = await this.client
      .from("integrity_checkpoints")
      .insert(input)
      .select("*")
      .single();
    if (error) throw new Error(`insertCheckpoint failed: ${error.message}`);
    return data as StoredCheckpoint;
  }

  async listCheckpoints(accountId: string, limit: number): Promise<StoredCheckpoint[]> {
    const { data, error } = await this.client
      .from("integrity_checkpoints")
      .select("*")
      .eq("account_id", accountId)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) throw new Error(`listCheckpoints failed: ${error.message}`);
    return (data ?? []) as StoredCheckpoint[];
  }

  async setCheckpointPublishStatus(id: string, published: boolean, status: string): Promise<void> {
    const { error } = await this.client
      .from("integrity_checkpoints")
      .update({ published, publish_status: status })
      .eq("id", id);
    if (error) throw new Error(`setCheckpointPublishStatus failed: ${error.message}`);
  }
}

/** Columns returned to callers for an MCP server (never the auth ciphertext). */
const MCP_SERVER_COLUMNS =
  "id, account_id, slug, name, upstream_url, auth_hint, default_agent_id, record_full_traffic, hold_window_seconds, enabled, created_at, updated_at";

function mcpServerFromRow(row: Record<string, unknown>): StoredMcpServer {
  return {
    id: String(row.id),
    account_id: String(row.account_id),
    slug: String(row.slug),
    name: String(row.name),
    upstream_url: String(row.upstream_url),
    auth_hint: (row.auth_hint ?? null) as string | null,
    default_agent_id: (row.default_agent_id ?? null) as string | null,
    record_full_traffic: Boolean(row.record_full_traffic),
    hold_window_seconds: Number(row.hold_window_seconds ?? 50),
    enabled: Boolean(row.enabled),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function sdkRuntimeFromRow(row: Record<string, unknown>): StoredSdkRuntime {
  return {
    account_id: String(row.account_id),
    agent_id: String(row.agent_id),
    action_types: Array.isArray(row.action_types) ? (row.action_types as string[]) : [],
    last_seen_at: String(row.last_seen_at),
  };
}

/** Map an approval_grants row; an armed grant past its expiry reads as expired. */
function grantFromRow(row: Record<string, unknown>): StoredApprovalGrant {
  const status = row.status as ApprovalGrantStatus;
  const expiresAt = String(row.expires_at);
  return {
    id: String(row.id),
    account_id: String(row.account_id),
    approval_event_id: String(row.approval_event_id),
    agent_id: String(row.agent_id),
    fingerprint: String(row.fingerprint),
    status:
      status === "armed" && new Date(expiresAt).getTime() < Date.now() ? "expired" : status,
    armed_at: String(row.armed_at),
    expires_at: expiresAt,
    consumed_event_id: (row.consumed_event_id ?? null) as string | null,
  };
}

/** Map a compensation_jobs DB row to the StoredCompensationJob shape. */
function jobFromRow(row: Record<string, unknown>): StoredCompensationJob {
  return {
    id: String(row.id),
    account_id: String(row.account_id),
    agent_id: String(row.agent_id),
    session_id: String(row.session_id),
    original_event_id: String(row.original_event_id),
    descriptor: (row.compensation_descriptor ?? {}) as Record<string, unknown>,
    idempotency_key: String(row.idempotency_key),
    status: row.status as CompensationJobStatus,
    result: (row.result ?? null) as Record<string, unknown> | null,
    claimed_at: (row.claimed_at ?? null) as string | null,
    created_at: String(row.created_at),
  };
}

/** Map a canonical event to a DB row (drops the in-memory `received_at`). */
function toRow(e: SealedEvent, accountIdOverride?: string): Record<string, unknown> {
  return {
    id: e.id,
    timestamp: e.timestamp,
    agent_id: e.agent_id,
    session_id: e.session_id,
    action_type: e.action_type,
    tool_name: e.tool_name,
    inputs: e.inputs,
    reasoning: e.reasoning,
    authority: e.authority,
    outcome: e.outcome,
    status: e.status,
    metadata: e.metadata,
    prev_hash: e.prev_hash,
    hash: e.hash,
    // Project tenancy into its own column for efficient scoping. When the API
    // authenticated a key, the resolved account WINS over whatever metadata
    // claims — and since the column is NOT part of the hash, this never affects
    // integrity. Falls back to the event's metadata account (default 'default').
    account_id: accountIdOverride ?? accountIdOf(e),
  };
}

function fromRow(row: Record<string, unknown>): AgentEvent {
  return {
    id: row.id as string,
    timestamp: new Date(row.timestamp as string).toISOString(),
    agent_id: row.agent_id as string,
    session_id: row.session_id as string,
    action_type: row.action_type as string,
    tool_name: (row.tool_name as string | null) ?? null,
    inputs: (row.inputs as Record<string, unknown>) ?? {},
    reasoning: (row.reasoning as string | null) ?? null,
    authority: row.authority as string,
    outcome: (row.outcome as Record<string, unknown>) ?? {},
    status: row.status as AgentEvent["status"],
    metadata: (row.metadata as Record<string, unknown>) ?? {},
    prev_hash: (row.prev_hash as string | null) ?? null,
    hash: (row.hash as string | null) ?? null,
  } as AgentEvent;
}

/* ── policy row mapping ────────────────────────────────────────────────────
 * The `policies` table now carries the richer guardrail model (outcome, scope,
 * extra conditions, priority, label). `mode` is kept in sync with `outcome` for
 * backward-compatible enforcement; `all[]` ↔ the `conditions` JSONB column. */

function outcomeToMode(outcome: PolicyOutcome): "block" | "require_approval" {
  return outcome === "require_approval" ? "require_approval" : "block";
}

function policyToRow(p: Policy): Record<string, unknown> {
  const outcome: PolicyOutcome = p.outcome ?? p.mode ?? "block";
  return {
    account_id: p.account_id ?? "default",
    action_type: p.action_type,
    field: p.field ?? "",
    operator: p.operator,
    threshold: Number.isFinite(p.threshold) ? p.threshold : 0,
    mode: outcomeToMode(outcome),
    outcome,
    enabled: p.enabled ?? true,
    agent_id: p.agent_id ?? null,
    conditions: p.all ?? [],
    priority: p.priority ?? 0,
    label: p.label ?? null,
    // Only write the column when opting into fail-closed, so deployments that
    // have not yet applied the on_error migration keep working for normal rules.
    ...(p.on_error === "closed" ? { on_error: "closed" } : {}),
  };
}

function policyPatchToRow(
  patch: Partial<Omit<StoredPolicy, "id" | "account_id">>,
): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  if (patch.action_type !== undefined) row.action_type = patch.action_type;
  if (patch.field !== undefined) row.field = patch.field ?? "";
  if (patch.operator !== undefined) row.operator = patch.operator;
  if (patch.threshold !== undefined) row.threshold = patch.threshold;
  if (patch.outcome !== undefined) {
    row.outcome = patch.outcome;
    row.mode = outcomeToMode(patch.outcome);
  } else if (patch.mode !== undefined) {
    row.mode = patch.mode;
    row.outcome = patch.mode;
  }
  if (patch.enabled !== undefined) row.enabled = patch.enabled;
  if (patch.agent_id !== undefined) row.agent_id = patch.agent_id;
  if (patch.all !== undefined) row.conditions = patch.all ?? [];
  if (patch.priority !== undefined) row.priority = patch.priority;
  if (patch.label !== undefined) row.label = patch.label;
  if (patch.on_error !== undefined) row.on_error = patch.on_error;
  return row;
}

function rowToPolicy(row: Record<string, unknown>): StoredPolicy {
  const outcome: PolicyOutcome =
    (row.outcome as PolicyOutcome) ??
    ((row.mode as string) === "require_approval" ? "require_approval" : "block");
  const conditions = row.conditions;
  return {
    id: row.id as string,
    account_id: row.account_id as string,
    action_type: row.action_type as string,
    field: (row.field as string | null) ?? "",
    operator: row.operator as Policy["operator"],
    threshold: Number(row.threshold ?? 0),
    mode: outcomeToMode(outcome),
    outcome,
    enabled: (row.enabled as boolean | null) ?? true,
    agent_id: (row.agent_id as string | null) ?? null,
    all: Array.isArray(conditions) && conditions.length > 0 ? (conditions as Policy["all"]) : undefined,
    priority: Number(row.priority ?? 0),
    label: (row.label as string | null) ?? null,
    on_error: row.on_error === "closed" ? "closed" : undefined,
  };
}

/** Map a DB governance_flows row to StoredFlow, defaulting an empty graph. */
function toFlow(row: Record<string, unknown>): StoredFlow {
  const graph = row.graph as FlowGraphJSON | null;
  return {
    id: row.id as string,
    account_id: row.account_id as string,
    name: (row.name as string) ?? "Untitled flow",
    enabled: Boolean(row.enabled),
    version: Number(row.version ?? 1),
    graph:
      graph && Array.isArray(graph.nodes) && Array.isArray(graph.edges)
        ? graph
        : { nodes: [], edges: [] },
    created_at: new Date((row.created_at as string) ?? Date.now()).toISOString(),
    updated_at: new Date((row.updated_at as string) ?? Date.now()).toISOString(),
  };
}

// ── Local file backend (dev fallback) ────────────────────────────────────────

/** Local stored event: the sealed event plus a NON-hashed account sidecar. */
type LocalEvent = SealedEvent & { __account?: string };

// Exported for unit tests (job-queue semantics); production code uses getStore().
export class LocalFileStore implements EventStore {
  readonly backend = "local-file" as const;
  private readonly file: string;
  private readonly policiesFile: string;
  private readonly accountsFile: string;
  private readonly keysFile: string;
  private readonly providerKeysFile: string;
  private readonly flowsFile: string;
  private readonly connectorsFile: string;
  private readonly endpointsFile: string;
  private readonly jobsFile: string;
  private readonly runtimesFile: string;
  private readonly mcpServersFile: string;
  private readonly grantsFile: string;
  private readonly signingKeysFile: string;
  private readonly checkpointsFile: string;

  constructor() {
    this.file = path.join(process.cwd(), ".local-store", "events.json");
    this.policiesFile = path.join(process.cwd(), ".local-store", "policies.json");
    this.accountsFile = path.join(process.cwd(), ".local-store", "accounts.json");
    this.keysFile = path.join(process.cwd(), ".local-store", "api_keys.json");
    this.providerKeysFile = path.join(
      process.cwd(),
      ".local-store",
      "provider_keys.json",
    );
    this.flowsFile = path.join(process.cwd(), ".local-store", "governance_flows.json");
    this.connectorsFile = path.join(process.cwd(), ".local-store", "connectors.json");
    this.endpointsFile = path.join(process.cwd(), ".local-store", "compensation_endpoints.json");
    this.jobsFile = path.join(process.cwd(), ".local-store", "compensation_jobs.json");
    this.runtimesFile = path.join(process.cwd(), ".local-store", "sdk_runtimes.json");
    this.mcpServersFile = path.join(process.cwd(), ".local-store", "mcp_servers.json");
    this.grantsFile = path.join(process.cwd(), ".local-store", "approval_grants.json");
    this.signingKeysFile = path.join(process.cwd(), ".local-store", "signing_keys.json");
    this.checkpointsFile = path.join(process.cwd(), ".local-store", "integrity_checkpoints.json");
  }

  /**
   * Append serialization tail. The file store is single-process, so chaining
   * every appendBatch onto one promise makes read-modify-write atomic and
   * mirrors the Supabase per-session advisory lock (here it is store-wide,
   * which is fine for a dev fallback).
   */
  private appendTail: Promise<unknown> = Promise.resolve();

  private async readAll(): Promise<LocalEvent[]> {
    try {
      const raw = await fs.readFile(this.file, "utf8");
      return JSON.parse(raw) as LocalEvent[];
    } catch {
      return [];
    }
  }

  private async writeAll(events: LocalEvent[]): Promise<void> {
    await fs.mkdir(path.dirname(this.file), { recursive: true });
    await fs.writeFile(this.file, JSON.stringify(events, null, 2), "utf8");
  }

  async sessionHead(sessionId: string): Promise<string | null> {
    const all = await this.readAll();
    const inSession = all
      .filter((e) => e.session_id === sessionId)
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    const last = inSession[inSession.length - 1];
    return last ? last.hash : null;
  }

  async insert(events: SealedEvent[], accountIdOverride?: string): Promise<number> {
    if (events.length === 0) return 0;
    const all = await this.readAll();
    const seen = new Set(all.map((e) => e.hash));
    const fresh: LocalEvent[] = events
      .filter((e) => !seen.has(e.hash))
      .map((e) => (accountIdOverride ? { ...e, __account: accountIdOverride } : e));
    await this.writeAll([...all, ...fresh]);
    return fresh.length;
  }

  async appendBatch(
    sessionId: string,
    expectedPrev: string | null,
    events: SealedEvent[],
    accountIdOverride?: string,
  ): Promise<AppendResult> {
    if (events.length === 0) return { status: "ok" };
    const run = this.appendTail.then(async (): Promise<AppendResult> => {
      const all = await this.readAll();
      // Fork guard: the slot after expectedPrev must be empty for this session.
      const sibling = all.some(
        (e) => e.session_id === sessionId && (e.prev_hash ?? null) === expectedPrev,
      );
      if (sibling) return { status: "conflict" };
      const seen = new Set(all.map((e) => e.hash));
      const fresh: LocalEvent[] = events
        .filter((e) => !seen.has(e.hash))
        .map((e) => (accountIdOverride ? { ...e, __account: accountIdOverride } : e));
      if (fresh.length > 0) await this.writeAll([...all, ...fresh]);
      return { status: "ok" };
    });
    // Keep the tail alive even if this append throws, so the lock never wedges.
    this.appendTail = run.catch(() => undefined);
    return run;
  }

  async probeAtomicAppend(): Promise<"ok" | "missing"> {
    // The file store serializes appends in-process; always atomic.
    return "ok";
  }

  async query(q: EventQuery): Promise<QueryResult> {
    let all = await this.readAll();
    if (q.account_id) all = all.filter((e) => localAccountId(e) === q.account_id);
    if (q.session_id) all = all.filter((e) => e.session_id === q.session_id);

    if (q.agent_ids && q.agent_ids.length > 0)
      all = all.filter((e) => q.agent_ids!.includes(e.agent_id));
    else if (q.agent_id) all = all.filter((e) => e.agent_id === q.agent_id);

    if (q.statuses && q.statuses.length > 0)
      all = all.filter((e) => q.statuses!.includes(e.status));
    else if (q.status) all = all.filter((e) => e.status === q.status);

    if (q.action_types && q.action_types.length > 0)
      all = all.filter((e) => q.action_types!.includes(e.action_type));
    else if (q.action_type) all = all.filter((e) => e.action_type === q.action_type);

    if (q.from) all = all.filter((e) => e.timestamp >= q.from!);
    if (q.to) all = all.filter((e) => e.timestamp <= q.to!);

    const needle = q.search?.trim().toLowerCase();
    if (needle) {
      all = all.filter((e) =>
        [e.agent_id, e.action_type, e.authority, e.reasoning, e.tool_name].some((f) =>
          (f ?? "").toLowerCase().includes(needle),
        ),
      );
    }

    all.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    const total = all.length;
    const events = all.slice(q.offset, q.offset + q.limit).map(stripSidecar);
    return { events, total };
  }

  async facets(accountId: string): Promise<EventFacets> {
    const all = (await this.readAll()).filter((e) => localAccountId(e) === accountId);
    const agents = Array.from(new Set(all.map((e) => e.agent_id))).sort();
    const actionTypes = Array.from(new Set(all.map((e) => e.action_type))).sort();
    return { agents, actionTypes };
  }

  async bySession(sessionId: string): Promise<AgentEvent[]> {
    const all = await this.readAll();
    return all
      .filter((e) => e.session_id === sessionId)
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp))
      .map(stripSidecar);
  }

  async getById(id: string): Promise<AgentEvent | null> {
    const all = await this.readAll();
    const found = all.find((e) => e.id === id);
    return found ? stripSidecar(found) : null;
  }

  async listAgents(accountId: string): Promise<AgentSummary[]> {
    const all = (await this.readAll()).filter(
      (e) => localAccountId(e) === accountId,
    );
    const byAgent = new Map<string, AgentSummary & { _sessions: Set<string> }>();
    for (const e of all) {
      let a = byAgent.get(e.agent_id);
      if (!a) {
        a = {
          agent_id: e.agent_id,
          total: 0,
          completed: 0,
          failed: 0,
          blocked: 0,
          pending: 0,
          sessions: 0,
          last_active: e.timestamp,
          _sessions: new Set<string>(),
        };
        byAgent.set(e.agent_id, a);
      }
      a.total += 1;
      if (e.status === "completed") a.completed += 1;
      else if (e.status === "failed") a.failed += 1;
      else if (e.status === "blocked") a.blocked += 1;
      else if (e.status === "pending") a.pending += 1;
      if (e.session_id) a._sessions.add(e.session_id);
      if (e.timestamp > a.last_active) a.last_active = e.timestamp;
    }
    return Array.from(byAgent.values())
      .map(({ _sessions, ...a }) => ({ ...a, sessions: _sessions.size }))
      .sort((a, b) => b.last_active.localeCompare(a.last_active));
  }

  async listPolicies(accountId: string): Promise<StoredPolicy[]> {
    let policies: StoredPolicy[];
    try {
      const raw = await fs.readFile(this.policiesFile, "utf8");
      policies = JSON.parse(raw) as StoredPolicy[];
    } catch {
      // First run: seed the same default rule the Supabase migration seeds, so
      // the local-dev demo also blocks an over-threshold refund.
      policies = [seedDefaultPolicy()];
      await this.writePolicies(policies);
    }
    return policies
      .filter((p) => p.account_id === accountId)
      .map((p) => rowToPolicy(p as unknown as Record<string, unknown>))
      .sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0));
  }

  async insertPolicy(policy: Policy): Promise<StoredPolicy> {
    let policies: StoredPolicy[] = [];
    try {
      policies = JSON.parse(await fs.readFile(this.policiesFile, "utf8"));
    } catch {
      policies = [];
    }
    const account = policy.account_id ?? "default";
    // New rules append to the bottom of the account's ordered list by default.
    const maxPriority = policies
      .filter((p) => p.account_id === account)
      .reduce((m, p) => Math.max(m, p.priority ?? 0), -1);
    const outcome = policy.outcome ?? policy.mode ?? "block";
    const stored: StoredPolicy = {
      id: crypto.randomUUID(),
      account_id: account,
      action_type: policy.action_type,
      field: policy.field ?? "",
      operator: policy.operator,
      threshold: Number.isFinite(policy.threshold) ? policy.threshold : 0,
      mode: outcomeToMode(outcome),
      outcome,
      enabled: policy.enabled ?? true,
      agent_id: policy.agent_id ?? null,
      all: policy.all && policy.all.length > 0 ? policy.all : undefined,
      priority: policy.priority ?? maxPriority + 1,
      label: policy.label ?? null,
      on_error: policy.on_error === "closed" ? "closed" : undefined,
    };
    policies.push(stored);
    await this.writePolicies(policies);
    return stored;
  }

  async updatePolicy(
    id: string,
    accountId: string,
    patch: Partial<Omit<StoredPolicy, "id" | "account_id">>,
  ): Promise<StoredPolicy | null> {
    let policies: StoredPolicy[] = [];
    try {
      policies = JSON.parse(await fs.readFile(this.policiesFile, "utf8"));
    } catch {
      policies = [];
    }
    const idx = policies.findIndex((p) => p.id === id && p.account_id === accountId);
    if (idx === -1) return null;
    policies[idx] = { ...policies[idx]!, ...patch } as StoredPolicy;
    await this.writePolicies(policies);
    return policies[idx]!;
  }

  async deletePolicy(id: string, accountId: string): Promise<boolean> {
    let policies: StoredPolicy[] = [];
    try {
      policies = JSON.parse(await fs.readFile(this.policiesFile, "utf8"));
    } catch {
      return false;
    }
    const next = policies.filter((p) => !(p.id === id && p.account_id === accountId));
    if (next.length === policies.length) return false;
    await this.writePolicies(next);
    return true;
  }

  private async writePolicies(policies: StoredPolicy[]): Promise<void> {
    await fs.mkdir(path.dirname(this.policiesFile), { recursive: true });
    await fs.writeFile(this.policiesFile, JSON.stringify(policies, null, 2), "utf8");
  }

  // ── governance flows (dev fallback) ─────────────────────────────────────────
  private async readFlows(): Promise<StoredFlow[]> {
    try {
      return JSON.parse(await fs.readFile(this.flowsFile, "utf8")) as StoredFlow[];
    } catch {
      return [];
    }
  }

  private async writeFlows(flows: StoredFlow[]): Promise<void> {
    await fs.mkdir(path.dirname(this.flowsFile), { recursive: true });
    await fs.writeFile(this.flowsFile, JSON.stringify(flows, null, 2), "utf8");
  }

  async listGovernanceFlows(accountId: string): Promise<StoredFlow[]> {
    return (await this.readFlows())
      .filter((f) => f.account_id === accountId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async getGovernanceFlow(id: string, accountId: string): Promise<StoredFlow | null> {
    return (
      (await this.readFlows()).find((f) => f.id === id && f.account_id === accountId) ?? null
    );
  }

  async insertGovernanceFlow(input: {
    account_id: string;
    name: string;
    enabled?: boolean;
    graph: FlowGraphJSON;
  }): Promise<StoredFlow> {
    const flows = await this.readFlows();
    const now = new Date().toISOString();
    const flow: StoredFlow = {
      id: crypto.randomUUID(),
      account_id: input.account_id,
      name: input.name,
      enabled: input.enabled ?? false,
      version: 1,
      graph: input.graph,
      created_at: now,
      updated_at: now,
    };
    flows.push(flow);
    await this.writeFlows(flows);
    return flow;
  }

  async updateGovernanceFlow(
    id: string,
    accountId: string,
    patch: Partial<Pick<StoredFlow, "name" | "enabled" | "graph">>,
  ): Promise<StoredFlow | null> {
    const flows = await this.readFlows();
    const idx = flows.findIndex((f) => f.id === id && f.account_id === accountId);
    if (idx === -1) return null;
    const prev = flows[idx]!;
    flows[idx] = {
      ...prev,
      name: patch.name ?? prev.name,
      enabled: patch.enabled ?? prev.enabled,
      graph: patch.graph ?? prev.graph,
      version: patch.graph !== undefined ? prev.version + 1 : prev.version,
      updated_at: new Date().toISOString(),
    };
    await this.writeFlows(flows);
    return flows[idx]!;
  }

  async deleteGovernanceFlow(id: string, accountId: string): Promise<boolean> {
    const flows = await this.readFlows();
    const next = flows.filter((f) => !(f.id === id && f.account_id === accountId));
    if (next.length === flows.length) return false;
    await this.writeFlows(next);
    return true;
  }

  // ── reversibility rules (dev fallback) ──────────────────────────────────────
  private get rulesFile(): string {
    return path.join(process.cwd(), ".local-store", "reversibility_rules.json");
  }
  private async readRevRules(): Promise<StoredReversibilityRule[]> {
    try {
      return JSON.parse(await fs.readFile(this.rulesFile, "utf8")) as StoredReversibilityRule[];
    } catch {
      return [];
    }
  }
  private async writeRevRules(rows: StoredReversibilityRule[]): Promise<void> {
    await fs.mkdir(path.dirname(this.rulesFile), { recursive: true });
    await fs.writeFile(this.rulesFile, JSON.stringify(rows, null, 2), "utf8");
  }

  async listReversibilityRules(accountId: string): Promise<StoredReversibilityRule[]> {
    return (await this.readRevRules())
      .filter((r) => r.account_id === accountId)
      .sort((a, b) => a.action_type.localeCompare(b.action_type));
  }

  async upsertReversibilityRule(input: {
    account_id: string;
    action_type: string;
    classification: ReversibilityClass;
    inverse_action?: string | null;
    note?: string | null;
    inverse_tool?: InverseTool | null;
  }): Promise<StoredReversibilityRule> {
    const rows = await this.readRevRules();
    const now = new Date().toISOString();
    const idx = rows.findIndex(
      (r) => r.account_id === input.account_id && r.action_type === input.action_type,
    );
    const row: StoredReversibilityRule = {
      id: idx >= 0 ? rows[idx]!.id : crypto.randomUUID(),
      account_id: input.account_id,
      action_type: input.action_type,
      classification: input.classification,
      inverse_action: input.inverse_action ?? null,
      note: input.note ?? null,
      inverse_tool: input.inverse_tool ?? null,
      created_at: idx >= 0 ? rows[idx]!.created_at : now,
      updated_at: now,
    };
    if (idx >= 0) rows[idx] = row;
    else rows.push(row);
    await this.writeRevRules(rows);
    return row;
  }

  async deleteReversibilityRule(accountId: string, actionType: string): Promise<boolean> {
    const rows = await this.readRevRules();
    const next = rows.filter(
      (r) => !(r.account_id === accountId && r.action_type === actionType),
    );
    if (next.length === rows.length) return false;
    await this.writeRevRules(next);
    return true;
  }

  // ── redaction config (dev fallback) ─────────────────────────────────────────
  private get redactionFile(): string {
    return path.join(process.cwd(), ".local-store", "redaction_config.json");
  }
  async getRedactionConfig(accountId: string): Promise<RedactionConfig | null> {
    try {
      const all = JSON.parse(await fs.readFile(this.redactionFile, "utf8")) as Record<
        string,
        RedactionConfig
      >;
      return all[accountId] ?? null;
    } catch {
      return null;
    }
  }
  async saveRedactionConfig(accountId: string, config: RedactionConfig): Promise<void> {
    let all: Record<string, RedactionConfig> = {};
    try {
      all = JSON.parse(await fs.readFile(this.redactionFile, "utf8")) as Record<string, RedactionConfig>;
    } catch {
      /* first write */
    }
    all[accountId] = config;
    await fs.mkdir(path.dirname(this.redactionFile), { recursive: true });
    await fs.writeFile(this.redactionFile, JSON.stringify(all, null, 2), "utf8");
  }

  // ── session intent (dev fallback) ───────────────────────────────────────────
  private get sessionIntentFile(): string {
    return path.join(process.cwd(), ".local-store", "session_intent.json");
  }
  private async readSessionIntents(): Promise<Record<string, string>> {
    try {
      return JSON.parse(await fs.readFile(this.sessionIntentFile, "utf8")) as Record<string, string>;
    } catch {
      return {};
    }
  }
  async getSessionIntent(accountId: string, sessionId: string): Promise<string | null> {
    const all = await this.readSessionIntents();
    const v = all[`${accountId}:${sessionId}`];
    return typeof v === "string" && v.length > 0 ? v : null;
  }
  async saveSessionIntent(accountId: string, sessionId: string, intent: string): Promise<void> {
    const all = await this.readSessionIntents();
    const key = `${accountId}:${sessionId}`;
    if (all[key]) return; // first write wins
    all[key] = intent;
    await fs.mkdir(path.dirname(this.sessionIntentFile), { recursive: true });
    await fs.writeFile(this.sessionIntentFile, JSON.stringify(all, null, 2), "utf8");
  }

  async eventsReversing(accountId: string, originalId: string): Promise<AgentEvent[]> {
    const all = await this.readAll();
    return all
      .filter(
        (e) =>
          accountIdOf(e) === accountId &&
          (e.metadata as { reverses?: string })?.reverses === originalId,
      )
      .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  }

  // ── accounts + keys (dev fallback) ─────────────────────────────────────────
  private async readAccounts(): Promise<Account[]> {
    try {
      return JSON.parse(await fs.readFile(this.accountsFile, "utf8")) as Account[];
    } catch {
      const seeded: Account[] = [
        { id: crypto.randomUUID(), slug: "default", name: "Loom & Co" },
      ];
      await fs.mkdir(path.dirname(this.accountsFile), { recursive: true });
      await fs.writeFile(this.accountsFile, JSON.stringify(seeded, null, 2), "utf8");
      return seeded;
    }
  }

  private async readKeys(): Promise<(StoredApiKey & { key_hash: string })[]> {
    try {
      return JSON.parse(await fs.readFile(this.keysFile, "utf8"));
    } catch {
      return [];
    }
  }

  private async writeKeys(keys: (StoredApiKey & { key_hash: string })[]): Promise<void> {
    await fs.mkdir(path.dirname(this.keysFile), { recursive: true });
    await fs.writeFile(this.keysFile, JSON.stringify(keys, null, 2), "utf8");
  }

  async listAccounts(): Promise<Account[]> {
    return this.readAccounts();
  }

  async resolveApiKey(keyHash: string): Promise<ResolvedKey | null> {
    const keys = await this.readKeys();
    const k = keys.find((x) => x.key_hash === keyHash && !x.revoked);
    return k ? { key_id: k.id, account_slug: k.account_slug } : null;
  }

  async touchApiKey(keyId: string): Promise<void> {
    const keys = await this.readKeys();
    const k = keys.find((x) => x.id === keyId);
    if (k) {
      k.last_used_at = new Date().toISOString();
      await this.writeKeys(keys);
    }
  }

  async createApiKey(input: {
    accountSlug: string;
    keyHash: string;
    keyPrefix: string;
    label?: string | null;
  }): Promise<StoredApiKey | null> {
    const accounts = await this.readAccounts();
    const acct = accounts.find((a) => a.slug === input.accountSlug);
    if (!acct) return null;
    const keys = await this.readKeys();
    const row: StoredApiKey & { key_hash: string } = {
      id: crypto.randomUUID(),
      account_id: acct.id,
      account_slug: acct.slug,
      key_hash: input.keyHash,
      key_prefix: input.keyPrefix,
      label: input.label ?? null,
      created_at: new Date().toISOString(),
      last_used_at: null,
      revoked: false,
    };
    keys.push(row);
    await this.writeKeys(keys);
    const { key_hash: _omit, ...safe } = row;
    void _omit;
    return safe;
  }

  async listApiKeys(accountSlug: string): Promise<StoredApiKey[]> {
    const keys = await this.readKeys();
    return keys
      .filter((k) => k.account_slug === accountSlug)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map(({ key_hash: _h, ...safe }) => {
        void _h;
        return safe;
      });
  }

  async revokeApiKey(id: string, accountSlug: string): Promise<boolean> {
    const keys = await this.readKeys();
    const k = keys.find((x) => x.id === id && x.account_slug === accountSlug);
    if (!k) return false;
    k.revoked = true;
    await this.writeKeys(keys);
    return true;
  }

  // ── provider keys (dev fallback) ───────────────────────────────────────────
  private async readProviderKeys(): Promise<
    { account_slug: string; provider: string; encrypted_key: string; updated_at: string }[]
  > {
    try {
      return JSON.parse(await fs.readFile(this.providerKeysFile, "utf8"));
    } catch {
      return [];
    }
  }

  async saveProviderKey(input: {
    accountSlug: string;
    provider: string;
    encryptedKey: string;
  }): Promise<boolean> {
    const rows = await this.readProviderKeys();
    const now = new Date().toISOString();
    const idx = rows.findIndex(
      (r) => r.account_slug === input.accountSlug && r.provider === input.provider,
    );
    if (idx === -1) {
      rows.push({
        account_slug: input.accountSlug,
        provider: input.provider,
        encrypted_key: input.encryptedKey,
        updated_at: now,
      });
    } else {
      rows[idx]!.encrypted_key = input.encryptedKey;
      rows[idx]!.updated_at = now;
    }
    await fs.mkdir(path.dirname(this.providerKeysFile), { recursive: true });
    await fs.writeFile(this.providerKeysFile, JSON.stringify(rows, null, 2), "utf8");
    return true;
  }

  async getProviderKeyCiphertext(
    accountSlug: string,
    provider: string,
  ): Promise<string | null> {
    const rows = await this.readProviderKeys();
    const row = rows.find(
      (r) => r.account_slug === accountSlug && r.provider === provider,
    );
    return row ? row.encrypted_key : null;
  }

  async listProviderKeys(
    accountSlug: string,
  ): Promise<{ provider: string; updated_at: string }[]> {
    const rows = await this.readProviderKeys();
    return rows
      .filter((r) => r.account_slug === accountSlug)
      .map((r) => ({ provider: r.provider, updated_at: r.updated_at }));
  }

  /* ── Compensation executors (dev fallback) ─────────────────────────────── */

  private async readJson<T>(file: string): Promise<T[]> {
    try {
      return JSON.parse(await fs.readFile(file, "utf8")) as T[];
    } catch {
      return [];
    }
  }

  private async writeJson<T>(file: string, rows: T[]): Promise<void> {
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, JSON.stringify(rows, null, 2), "utf8");
  }

  /**
   * Serialize all job-queue mutations onto one promise tail. This is the
   * file-store equivalent of the SQL claim function's FOR UPDATE SKIP LOCKED:
   * two concurrent claims can never both win the same job.
   */
  private jobsTail: Promise<unknown> = Promise.resolve();
  private withJobs<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.jobsTail.then(fn, fn);
    this.jobsTail = next.catch(() => {});
    return next;
  }

  async saveConnector(input: {
    accountSlug: string;
    provider: string;
    encryptedCredentials: string;
    keyHint: string;
  }): Promise<StoredConnector | null> {
    type Row = StoredConnector & { account_slug: string; encrypted_credentials: string };
    const rows = await this.readJson<Row>(this.connectorsFile);
    const now = new Date().toISOString();
    let row = rows.find(
      (r) => r.account_slug === input.accountSlug && r.provider === input.provider,
    );
    if (row) {
      row.encrypted_credentials = input.encryptedCredentials;
      row.key_hint = input.keyHint;
      row.updated_at = now;
    } else {
      row = {
        id: crypto.randomUUID(),
        account_slug: input.accountSlug,
        provider: input.provider,
        encrypted_credentials: input.encryptedCredentials,
        key_hint: input.keyHint,
        created_at: now,
        updated_at: now,
      };
      rows.push(row);
    }
    await this.writeJson(this.connectorsFile, rows);
    const { account_slug: _a, encrypted_credentials: _c, ...pub } = row;
    return pub;
  }

  async listConnectors(accountSlug: string): Promise<StoredConnector[]> {
    type Row = StoredConnector & { account_slug: string; encrypted_credentials: string };
    const rows = await this.readJson<Row>(this.connectorsFile);
    return rows
      .filter((r) => r.account_slug === accountSlug)
      .map(({ account_slug: _a, encrypted_credentials: _c, ...pub }) => pub);
  }

  async getConnectorCiphertext(accountSlug: string, provider: string): Promise<string | null> {
    type Row = StoredConnector & { account_slug: string; encrypted_credentials: string };
    const rows = await this.readJson<Row>(this.connectorsFile);
    const row = rows.find((r) => r.account_slug === accountSlug && r.provider === provider);
    return row ? row.encrypted_credentials : null;
  }

  async deleteConnector(id: string, accountSlug: string): Promise<boolean> {
    type Row = StoredConnector & { account_slug: string; encrypted_credentials: string };
    const rows = await this.readJson<Row>(this.connectorsFile);
    const next = rows.filter((r) => !(r.id === id && r.account_slug === accountSlug));
    if (next.length === rows.length) return false;
    await this.writeJson(this.connectorsFile, next);
    return true;
  }

  async saveCompensationEndpoint(input: {
    accountSlug: string;
    url: string;
    encryptedSigningSecret: string;
    secretHint: string;
    enabled: boolean;
  }): Promise<StoredCompensationEndpoint | null> {
    type Row = StoredCompensationEndpoint & {
      account_slug: string;
      encrypted_signing_secret: string;
    };
    const rows = await this.readJson<Row>(this.endpointsFile);
    const now = new Date().toISOString();
    let row = rows.find((r) => r.account_slug === input.accountSlug);
    if (row) {
      row.url = input.url;
      row.encrypted_signing_secret = input.encryptedSigningSecret;
      row.secret_hint = input.secretHint;
      row.enabled = input.enabled;
    } else {
      row = {
        id: crypto.randomUUID(),
        account_slug: input.accountSlug,
        url: input.url,
        encrypted_signing_secret: input.encryptedSigningSecret,
        secret_hint: input.secretHint,
        enabled: input.enabled,
        created_at: now,
      };
      rows.push(row);
    }
    await this.writeJson(this.endpointsFile, rows);
    const { account_slug: _a, encrypted_signing_secret: _s, ...pub } = row;
    return pub;
  }

  async getCompensationEndpoint(
    accountSlug: string,
  ): Promise<(StoredCompensationEndpoint & { encrypted_signing_secret: string }) | null> {
    type Row = StoredCompensationEndpoint & {
      account_slug: string;
      encrypted_signing_secret: string;
    };
    const rows = await this.readJson<Row>(this.endpointsFile);
    const row = rows.find((r) => r.account_slug === accountSlug);
    if (!row) return null;
    const { account_slug: _a, ...rest } = row;
    return rest;
  }

  async setCompensationEndpointEnabled(accountSlug: string, enabled: boolean): Promise<boolean> {
    type Row = StoredCompensationEndpoint & {
      account_slug: string;
      encrypted_signing_secret: string;
    };
    const rows = await this.readJson<Row>(this.endpointsFile);
    const row = rows.find((r) => r.account_slug === accountSlug);
    if (!row) return false;
    row.enabled = enabled;
    await this.writeJson(this.endpointsFile, rows);
    return true;
  }

  async createCompensationJob(input: {
    accountId: string;
    agentId: string;
    sessionId: string;
    originalEventId: string;
    descriptor: Record<string, unknown>;
    idempotencyKey: string;
  }): Promise<{ job: StoredCompensationJob; created: boolean }> {
    return this.withJobs(async () => {
      const rows = await this.readJson<StoredCompensationJob>(this.jobsFile);
      const existing = rows.find((r) => r.idempotency_key === input.idempotencyKey);
      if (existing) {
        // Reopen failed/expired jobs so undo stays retryable; never reopen
        // an executed job (double-execution stays structurally impossible).
        if (existing.status === "failed" || existing.status === "expired") {
          existing.status = "pending";
          existing.claimed_at = null;
          existing.result = null;
          await this.writeJson(this.jobsFile, rows);
        }
        return { job: { ...existing }, created: false };
      }
      const job: StoredCompensationJob = {
        id: crypto.randomUUID(),
        account_id: input.accountId,
        agent_id: input.agentId,
        session_id: input.sessionId,
        original_event_id: input.originalEventId,
        descriptor: input.descriptor,
        idempotency_key: input.idempotencyKey,
        status: "pending",
        result: null,
        claimed_at: null,
        created_at: new Date().toISOString(),
      };
      rows.push(job);
      await this.writeJson(this.jobsFile, rows);
      return { job, created: true };
    });
  }

  async claimCompensationJobs(
    accountId: string,
    agentId: string,
    limit: number,
  ): Promise<StoredCompensationJob[]> {
    return this.withJobs(async () => {
      const rows = await this.readJson<StoredCompensationJob>(this.jobsFile);
      const claimed: StoredCompensationJob[] = [];
      for (const r of rows) {
        if (claimed.length >= limit) break;
        if (r.account_id === accountId && r.agent_id === agentId && r.status === "pending") {
          r.status = "claimed";
          r.claimed_at = new Date().toISOString();
          claimed.push(r);
        }
      }
      if (claimed.length > 0) await this.writeJson(this.jobsFile, rows);
      return claimed.map((j) => ({ ...j }));
    });
  }

  async getCompensationJob(id: string): Promise<StoredCompensationJob | null> {
    const rows = await this.readJson<StoredCompensationJob>(this.jobsFile);
    return rows.find((r) => r.id === id) ?? null;
  }

  async findCompensationJobByKey(idempotencyKey: string): Promise<StoredCompensationJob | null> {
    const rows = await this.readJson<StoredCompensationJob>(this.jobsFile);
    return rows.find((r) => r.idempotency_key === idempotencyKey) ?? null;
  }

  async completeCompensationJob(
    id: string,
    status: "executed" | "failed",
    result: Record<string, unknown>,
  ): Promise<StoredCompensationJob | null> {
    return this.withJobs(async () => {
      const rows = await this.readJson<StoredCompensationJob>(this.jobsFile);
      const row = rows.find((r) => r.id === id);
      if (!row || (row.status !== "pending" && row.status !== "claimed")) return null;
      row.status = status;
      row.result = result;
      await this.writeJson(this.jobsFile, rows);
      return { ...row };
    });
  }

  async expireCompensationJobs(
    accountId: string,
    ttlMs: number,
  ): Promise<StoredCompensationJob[]> {
    return this.withJobs(async () => {
      const cutoff = Date.now() - ttlMs;
      const rows = await this.readJson<StoredCompensationJob>(this.jobsFile);
      const expired: StoredCompensationJob[] = [];
      for (const r of rows) {
        if (
          r.account_id === accountId &&
          (r.status === "pending" || r.status === "claimed") &&
          new Date(r.created_at).getTime() < cutoff
        ) {
          r.status = "expired";
          expired.push(r);
        }
      }
      if (expired.length > 0) await this.writeJson(this.jobsFile, rows);
      return expired.map((j) => ({ ...j }));
    });
  }

  /* ── MCP door + approval grants + runtime presence (dev fallback) ──────── */

  async upsertSdkRuntime(
    accountId: string,
    agentId: string,
    actionTypes: string[],
  ): Promise<void> {
    await this.withJobs(async () => {
      const rows = await this.readJson<StoredSdkRuntime>(this.runtimesFile);
      const now = new Date().toISOString();
      const row = rows.find((r) => r.account_id === accountId && r.agent_id === agentId);
      if (row) {
        row.action_types = actionTypes;
        row.last_seen_at = now;
      } else {
        rows.push({ account_id: accountId, agent_id: agentId, action_types: actionTypes, last_seen_at: now });
      }
      await this.writeJson(this.runtimesFile, rows);
    });
  }

  async listSdkRuntimes(accountId: string, freshMs: number): Promise<StoredSdkRuntime[]> {
    const rows = await this.readJson<StoredSdkRuntime>(this.runtimesFile);
    const cutoff = Date.now() - freshMs;
    return rows
      .filter(
        (r) => r.account_id === accountId && new Date(r.last_seen_at).getTime() >= cutoff,
      )
      .sort((a, b) => a.agent_id.localeCompare(b.agent_id));
  }

  async listMcpServers(accountSlug: string): Promise<StoredMcpServer[]> {
    type Row = StoredMcpServer & { encrypted_auth: string | null };
    const rows = await this.readJson<Row>(this.mcpServersFile);
    return rows
      .filter((r) => r.account_id === accountSlug)
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map(({ encrypted_auth: _e, ...pub }) => pub);
  }

  async getMcpServer(
    accountSlug: string,
    slug: string,
  ): Promise<(StoredMcpServer & { encrypted_auth: string | null }) | null> {
    type Row = StoredMcpServer & { encrypted_auth: string | null };
    const rows = await this.readJson<Row>(this.mcpServersFile);
    return rows.find((r) => r.account_id === accountSlug && r.slug === slug) ?? null;
  }

  async saveMcpServer(input: {
    accountSlug: string;
    slug: string;
    name: string;
    upstreamUrl: string;
    encryptedAuth?: string | null;
    authHint?: string | null;
    defaultAgentId?: string | null;
    recordFullTraffic?: boolean;
    holdWindowSeconds?: number;
    enabled?: boolean;
  }): Promise<StoredMcpServer | null> {
    type Row = StoredMcpServer & { encrypted_auth: string | null };
    return this.withJobs(async () => {
      const rows = await this.readJson<Row>(this.mcpServersFile);
      const now = new Date().toISOString();
      let row = rows.find((r) => r.account_id === input.accountSlug && r.slug === input.slug);
      if (row) {
        row.name = input.name;
        row.upstream_url = input.upstreamUrl;
        row.default_agent_id = input.defaultAgentId ?? null;
        row.record_full_traffic = input.recordFullTraffic ?? false;
        row.hold_window_seconds = input.holdWindowSeconds ?? 50;
        row.enabled = input.enabled ?? true;
        row.updated_at = now;
        if (input.encryptedAuth !== undefined) {
          row.encrypted_auth = input.encryptedAuth;
          row.auth_hint = input.authHint ?? null;
        }
      } else {
        row = {
          id: crypto.randomUUID(),
          account_id: input.accountSlug,
          slug: input.slug,
          name: input.name,
          upstream_url: input.upstreamUrl,
          encrypted_auth: input.encryptedAuth ?? null,
          auth_hint: input.authHint ?? null,
          default_agent_id: input.defaultAgentId ?? null,
          record_full_traffic: input.recordFullTraffic ?? false,
          hold_window_seconds: input.holdWindowSeconds ?? 50,
          enabled: input.enabled ?? true,
          created_at: now,
          updated_at: now,
        };
        rows.push(row);
      }
      await this.writeJson(this.mcpServersFile, rows);
      const { encrypted_auth: _e, ...pub } = row;
      return pub;
    });
  }

  async deleteMcpServer(id: string, accountSlug: string): Promise<boolean> {
    type Row = StoredMcpServer & { encrypted_auth: string | null };
    return this.withJobs(async () => {
      const rows = await this.readJson<Row>(this.mcpServersFile);
      const next = rows.filter((r) => !(r.id === id && r.account_id === accountSlug));
      if (next.length === rows.length) return false;
      await this.writeJson(this.mcpServersFile, next);
      return true;
    });
  }

  async armApprovalGrant(input: {
    accountId: string;
    approvalEventId: string;
    agentId: string;
    fingerprint: string;
    ttlMs: number;
  }): Promise<StoredApprovalGrant | null> {
    return this.withJobs(async () => {
      const rows = await this.readJson<StoredApprovalGrant>(this.grantsFile);
      const existing = rows.find((r) => r.approval_event_id === input.approvalEventId);
      if (existing) return localGrant(existing);
      const now = Date.now();
      const grant: StoredApprovalGrant = {
        id: crypto.randomUUID(),
        account_id: input.accountId,
        approval_event_id: input.approvalEventId,
        agent_id: input.agentId,
        fingerprint: input.fingerprint,
        status: "armed",
        armed_at: new Date(now).toISOString(),
        expires_at: new Date(now + input.ttlMs).toISOString(),
        consumed_event_id: null,
      };
      rows.push(grant);
      await this.writeJson(this.grantsFile, rows);
      return { ...grant };
    });
  }

  async consumeApprovalGrant(
    accountId: string,
    agentId: string,
    fingerprint: string,
    consumedEventId?: string | null,
  ): Promise<StoredApprovalGrant | null> {
    // The jobs tail serializes consumes, mirroring the SQL row lock: two
    // concurrent retries get exactly one winner.
    return this.withJobs(async () => {
      const rows = await this.readJson<StoredApprovalGrant>(this.grantsFile);
      const row = rows.find(
        (r) =>
          r.account_id === accountId &&
          r.agent_id === agentId &&
          r.fingerprint === fingerprint &&
          r.status === "armed" &&
          new Date(r.expires_at).getTime() > Date.now(),
      );
      if (!row) return null;
      row.status = "consumed";
      row.consumed_event_id = consumedEventId ?? null;
      await this.writeJson(this.grantsFile, rows);
      return { ...row };
    });
  }

  async getApprovalGrant(approvalEventId: string): Promise<StoredApprovalGrant | null> {
    const rows = await this.readJson<StoredApprovalGrant>(this.grantsFile);
    const row = rows.find((r) => r.approval_event_id === approvalEventId);
    return row ? localGrant(row) : null;
  }

  /* ── Integrity: signing key + checkpoints (Phase 4) ──────────────────── */

  async getSigningKey(): Promise<StoredSigningKey | null> {
    const rows = await this.readJson<StoredSigningKey>(this.signingKeysFile);
    if (rows.length === 0) return null;
    return rows.reduce((a, b) => (a.created_at >= b.created_at ? a : b));
  }

  async insertSigningKey(input: {
    keyId: string;
    encryptedSeed: string;
    publicKey: string;
  }): Promise<StoredSigningKey> {
    const rows = await this.readJson<StoredSigningKey>(this.signingKeysFile);
    const row: StoredSigningKey = {
      key_id: input.keyId,
      encrypted_seed: input.encryptedSeed,
      public_key: input.publicKey,
      created_at: new Date().toISOString(),
    };
    await this.writeJson(this.signingKeysFile, [...rows, row]);
    return row;
  }

  async sessionHeads(accountId: string): Promise<SessionHead[]> {
    const all = await this.readAll();
    const bySession = new Map<string, { head: LocalEvent; count: number }>();
    for (const e of all) {
      if (localAccountId(e) !== accountId) continue;
      const cur = bySession.get(e.session_id);
      if (!cur) bySession.set(e.session_id, { head: e, count: 1 });
      else {
        cur.count += 1;
        if (e.timestamp >= cur.head.timestamp) cur.head = e;
      }
    }
    return [...bySession.entries()].map(([session_id, v]) => ({
      session_id,
      head_hash: v.head.hash,
      event_count: v.count,
    }));
  }

  async insertCheckpoint(input: Omit<StoredCheckpoint, "id">): Promise<StoredCheckpoint> {
    const rows = await this.readJson<StoredCheckpoint>(this.checkpointsFile);
    const row: StoredCheckpoint = { ...input, id: crypto.randomUUID() };
    await this.writeJson(this.checkpointsFile, [...rows, row]);
    return row;
  }

  async listCheckpoints(accountId: string, limit: number): Promise<StoredCheckpoint[]> {
    const rows = await this.readJson<StoredCheckpoint>(this.checkpointsFile);
    return rows
      .filter((r) => r.account_id === accountId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, limit);
  }

  async setCheckpointPublishStatus(id: string, published: boolean, status: string): Promise<void> {
    const rows = await this.readJson<StoredCheckpoint>(this.checkpointsFile);
    const row = rows.find((r) => r.id === id);
    if (!row) return;
    row.published = published;
    row.publish_status = status;
    await this.writeJson(this.checkpointsFile, rows);
  }
}

/** Copy with read-time expiry: an armed grant past its expiry reads as expired. */
function localGrant(row: StoredApprovalGrant): StoredApprovalGrant {
  return {
    ...row,
    status:
      row.status === "armed" && new Date(row.expires_at).getTime() < Date.now()
        ? "expired"
        : row.status,
  };
}

/** Account scope for a locally-stored event: sidecar override → metadata. */
function localAccountId(e: LocalEvent): string {
  return e.__account ?? accountIdOf(e);
}

/** Drop the local-only account sidecar before returning an event. */
function stripSidecar(e: LocalEvent): AgentEvent {
  const { __account: _a, ...rest } = e;
  void _a;
  return rest as AgentEvent;
}

/** The default seed rule: block issue_refund over $4,000 (account "default"). */
function seedDefaultPolicy(): StoredPolicy {
  return {
    id: crypto.randomUUID(),
    account_id: "default",
    action_type: "issue_refund",
    field: "amount_usd",
    operator: ">",
    threshold: 4000,
    mode: "block",
    outcome: "block",
    enabled: true,
    agent_id: null,
    priority: 0,
    label: "Block large refunds",
  };
}

// ── Selection ────────────────────────────────────────────────────────────────

/**
 * Atomically append ONE server-built event to a session's hash chain.
 *
 * Read head → build (seal) → append, retrying on conflict. A conflict means a
 * concurrent writer extended the chain after we read the head; we re-read and
 * rebuild so the new event chains onto the true tip instead of forking it.
 *
 * `build` is called with the freshly-read head on every attempt and must return
 * the sealed event whose `prev_hash === prevHash` and `hash = computeHash(...)`.
 */
export async function appendToSession(
  store: EventStore,
  sessionId: string,
  build: (prevHash: string | null) => Promise<SealedEvent>,
  accountIdOverride?: string,
  retries = 5,
): Promise<SealedEvent> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const prevHash = await store.sessionHead(sessionId);
    const sealed = await build(prevHash);
    try {
      const res = await store.appendBatch(sessionId, prevHash, [sealed], accountIdOverride);
      if (res.status === "ok") return sealed;
    } catch (err) {
      lastErr = err;
    }
    // Conflict (or transient error): brief jittered backoff, then re-read head.
    await new Promise((r) => setTimeout(r, 15 * (attempt + 1) + Math.random() * 20));
  }
  throw new Error(
    `appendToSession: could not append to ${sessionId} after ${retries + 1} attempts` +
      (lastErr ? ` (${String(lastErr)})` : " (chain head kept moving)"),
  );
}

let cached: EventStore | null = null;

/**
 * Returns the configured store. Uses Supabase when SUPABASE_URL and
 * SUPABASE_SERVICE_ROLE_KEY are set; otherwise the dev file store.
 */
export function getStore(): EventStore {
  if (cached) return cached;
  const url = process.env.SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_ANON_KEY;
  if (url && key) {
    cached = new SupabaseStore(url, key);
  } else {
    cached = new LocalFileStore();
  }
  return cached;
}

/**
 * ──────────────────────────────────────────────────────────────────────────
 *  COMPENSATION EXECUTORS — the "arm" of warg's undo
 * ──────────────────────────────────────────────────────────────────────────
 *
 * Policy rules decide IF an action (or its compensation) may run. Executors
 * decide HOW a confirmed compensation acts on the real external system. The
 * registry is ordered and FIRST MATCH WINS — the same mental model as policy
 * rules. When no executor matches, warg records the compensation against its
 * world-state projection only (recorded mode), labeled honestly as such.
 *
 * Executor kinds (matched in this order by the server-side registry):
 *   1. SDK-registered handler — in-process code in the customer's runtime,
 *      delivered through a polled job queue (see CompensationPoller).
 *   2. Webhook — an out-of-process endpoint warg POSTs to, HMAC-signed.
 *   3. Built-in connector — e.g. Stripe via a stored restricted key.
 *
 * This module is runtime-neutral (no Node-only APIs): the types are shared by
 * the server registry, the SDK poller, and tests.
 */

import type { SealedEvent } from "./schema.js";

/** The compensating action warg wants performed (the inverse call). */
export interface CompensationDescriptor {
  /** The inverse action name (e.g. "charge" reversing an "issue_refund"). */
  action_type: string;
  /** Inputs for the inverse call, built by the reversibility engine. */
  inputs: Record<string, unknown>;
}

/** Everything an executor needs to act, idempotently, on one compensation. */
export interface CompensationContext {
  /** The original sealed event being reversed (full evidence). */
  original: SealedEvent;
  /** The compensating action to perform. */
  compensation: CompensationDescriptor;
  /** Always `compensate:<original_event_id>` — pass to downstream systems. */
  idempotency_key: string;
  /** Snapshot of warg's world-state projection at dispatch time, when available. */
  projection?: Record<string, unknown> | null;
}

export interface CompensationResult {
  /** True when the external system was actually changed. */
  executed: boolean;
  /** Executor-specific evidence (ids, amounts, responses) for the event record. */
  outcome: Record<string, unknown>;
  /** Present when execution was attempted and failed (drives compensation_failed). */
  error?: string;
}

export interface CompensationExecutor {
  /** Stable name recorded in metadata.execution.executor (e.g. "stripe"). */
  name: string;
  /** Does this executor handle this compensating action? */
  matches(actionType: string, toolName?: string | null): boolean;
  /** Perform the inverse. Must be idempotent under ctx.idempotency_key. */
  execute(ctx: CompensationContext): Promise<CompensationResult>;
}

/**
 * Ordered executor registry. First match wins; registration order is the
 * matching order. Kept deliberately tiny — the server assembles one per
 * account (SDK -> webhook -> connectors) and tests assemble ad-hoc ones.
 */
export class ExecutorRegistry {
  private executors: CompensationExecutor[] = [];

  register(executor: CompensationExecutor): this {
    this.executors.push(executor);
    return this;
  }

  /** The first registered executor that matches, or null (recorded mode). */
  match(actionType: string, toolName?: string | null): CompensationExecutor | null {
    for (const e of this.executors) {
      if (e.matches(actionType, toolName)) return e;
    }
    return null;
  }

  list(): readonly CompensationExecutor[] {
    return this.executors;
  }
}

/* ──────────────────────────────────────────────────────────────────────────
 *  SDK COMPENSATION POLLER — in-process handlers via a polled job queue
 * ────────────────────────────────────────────────────────────────────────── */

/**
 * A user-registered handler for one action type. Return a CompensationResult,
 * a plain object (treated as `{ executed: true, outcome }`), or nothing
 * (treated as `{ executed: true, outcome: {} }`). A throw is reported as
 * `{ executed: false, error }` — warg records compensation_failed.
 */
export type CompensationHandler = (
  ctx: CompensationContext,
) => Promise<CompensationResult | Record<string, unknown> | void>;

/** A claimed compensation job as returned by GET /api/compensations/pending. */
export interface CompensationJob {
  id: string;
  account_id: string;
  agent_id: string;
  session_id: string;
  original_event_id: string;
  idempotency_key: string;
  descriptor: {
    action_type: string;
    inputs: Record<string, unknown>;
    original?: SealedEvent;
  };
}

export interface CompensationPollerOptions {
  /**
   * Base API URL, e.g. "https://app.example.com/api" (the poller appends
   * /compensations/pending and /compensations/:id/result).
   */
  apiBase: string;
  /** Workspace API key (same key as ingest). */
  apiKey?: string;
  agentId: string;
  /** Poll interval (ms). Default 5_000. */
  intervalMs?: number;
  /** Base delay (ms) for exponential backoff on failures. Default 500. */
  baseRetryDelayMs?: number;
  /** Max backoff delay (ms). Default 30_000. */
  maxRetryDelayMs?: number;
  /** Injected fetch for tests / non-global environments. */
  fetchImpl?: typeof fetch;
  /** Log diagnostics via console.debug. Default false. */
  debug?: boolean;
}

/**
 * Polls the warg API for pending compensation jobs and runs registered
 * handlers. Lazy: started on the first registration (see track()), stopped on
 * close(). Failure handling mirrors the Transport's backoff machinery:
 * consecutive failures push the next attempt out exponentially (with jitter),
 * and a success resets the window. Errors NEVER propagate to the host agent.
 */
export class CompensationPoller {
  private readonly handlers = new Map<string, CompensationHandler>();
  private readonly opts: Required<
    Pick<CompensationPollerOptions, "intervalMs" | "baseRetryDelayMs" | "maxRetryDelayMs">
  > &
    CompensationPollerOptions;
  private readonly fetchImpl: typeof fetch;
  private timer: ReturnType<typeof setInterval> | null = null;
  private consecutiveFailures = 0;
  private nextAttemptAt = 0;
  private polling = false;

  constructor(options: CompensationPollerOptions) {
    this.opts = {
      intervalMs: 5_000,
      baseRetryDelayMs: 500,
      maxRetryDelayMs: 30_000,
      ...options,
    };
    this.fetchImpl =
      options.fetchImpl ??
      (typeof fetch !== "undefined" ? fetch.bind(globalThis) : undefined!);
  }

  /** Register a handler for one compensating action type. Starts the poller. */
  register(actionType: string, handler: CompensationHandler): void {
    this.handlers.set(actionType, handler);
    this.start();
  }

  registeredActionTypes(): string[] {
    return [...this.handlers.keys()];
  }

  start(): void {
    if (this.timer || !this.fetchImpl) return;
    this.timer = setInterval(() => void this.poll(), this.opts.intervalMs);
    (this.timer as { unref?: () => void }).unref?.();
    void this.poll(); // immediate first poll
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  /** One poll cycle: claim pending jobs, run handlers, post results. */
  async poll(): Promise<void> {
    if (this.polling || this.handlers.size === 0) return;
    if (Date.now() < this.nextAttemptAt) return; // inside backoff window
    this.polling = true;
    try {
      const url =
        `${this.opts.apiBase.replace(/\/$/, "")}/compensations/pending` +
        `?agent_id=${encodeURIComponent(this.opts.agentId)}` +
        `&action_types=${encodeURIComponent(this.registeredActionTypes().join(","))}`;
      const res = await this.fetchImpl(url, { headers: this.headers() });
      if (!res.ok) {
        this.scheduleBackoff();
        this.log(`pending poll non-2xx: ${res.status}`);
        return;
      }
      this.consecutiveFailures = 0;
      this.nextAttemptAt = 0;
      const body = (await res.json()) as { jobs?: CompensationJob[] };
      for (const job of body.jobs ?? []) {
        await this.runJob(job);
      }
    } catch (err) {
      this.scheduleBackoff();
      this.log("poll failed (swallowed)", err);
    } finally {
      this.polling = false;
    }
  }

  private async runJob(job: CompensationJob): Promise<void> {
    const handler = this.handlers.get(job.descriptor.action_type);
    let result: CompensationResult;
    if (!handler) {
      result = {
        executed: false,
        outcome: {},
        error: `No handler registered for ${job.descriptor.action_type}.`,
      };
    } else {
      try {
        const ctx: CompensationContext = {
          original: job.descriptor.original ?? ({} as SealedEvent),
          compensation: {
            action_type: job.descriptor.action_type,
            inputs: job.descriptor.inputs ?? {},
          },
          idempotency_key: job.idempotency_key,
          projection: null,
        };
        const raw = await handler(ctx);
        result = normalizeHandlerResult(raw);
      } catch (err) {
        result = {
          executed: false,
          outcome: {},
          error: err instanceof Error ? err.message : String(err),
        };
      }
    }
    try {
      await this.fetchImpl(
        `${this.opts.apiBase.replace(/\/$/, "")}/compensations/${encodeURIComponent(job.id)}/result`,
        {
          method: "POST",
          headers: { "content-type": "application/json", ...this.headers() },
          body: JSON.stringify(result),
        },
      );
    } catch (err) {
      // Result delivery failed; the job stays claimed and expires server-side.
      this.log("result post failed (swallowed)", err);
    }
  }

  private headers(): Record<string, string> {
    return this.opts.apiKey ? { authorization: `Bearer ${this.opts.apiKey}` } : {};
  }

  private scheduleBackoff(): void {
    this.consecutiveFailures += 1;
    const delay = Math.min(
      this.opts.maxRetryDelayMs,
      this.opts.baseRetryDelayMs * 2 ** (this.consecutiveFailures - 1),
    );
    this.nextAttemptAt = Date.now() + delay + Math.random() * (delay * 0.2);
  }

  private log(...args: unknown[]): void {
    if (this.opts.debug) console.debug("[accountability:compensation]", ...args);
  }
}

/** Normalize the three allowed handler return shapes into a CompensationResult. */
export function normalizeHandlerResult(
  raw: CompensationResult | Record<string, unknown> | void,
): CompensationResult {
  if (raw && typeof raw === "object" && "executed" in raw && typeof raw.executed === "boolean") {
    const r = raw as CompensationResult;
    return {
      executed: r.executed,
      outcome: r.outcome && typeof r.outcome === "object" ? r.outcome : {},
      ...(r.error ? { error: r.error } : {}),
    };
  }
  return {
    executed: true,
    outcome: raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {},
  };
}

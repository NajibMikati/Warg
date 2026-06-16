/**
 * ──────────────────────────────────────────────────────────────────────────
 *  TRANSPORT — fail-safe, async delivery of events to the ingestion API
 * ──────────────────────────────────────────────────────────────────────────
 *
 * PRINCIPLE #1 (the non-negotiable one): capturing must NEVER block, slow, or
 * throw into the host agent's execution path. If we cannot guarantee that, no
 * one will adopt this in production. So this transport:
 *
 *   • Enqueues events synchronously and returns IMMEDIATELY (no awaiting I/O on
 *     the agent's critical path).
 *   • Flushes in the background. Network errors are swallowed (logged in debug
 *     mode only) — they never propagate to the caller.
 *   • Retries failed batches with EXPONENTIAL BACKOFF, keeping unsent events in
 *     a local queue. If the API is unreachable, events accumulate and are sent
 *     when it recovers.
 *   • Exposes `flush()` for environments that need to drain before exit (e.g.
 *     short-lived scripts / serverless), but the hot path never has to call it.
 *
 * It is deliberately runtime-neutral: it only needs global `fetch` (Node 18+,
 * browsers, edge). Persistence beyond process memory is intentionally pluggable
 * (see `QueueStore`) so a browser build can swap in localStorage without
 * touching this logic.
 */

import type { SealedEvent } from "./schema.js";

/**
 * Pluggable backing store for the pending queue. The default is in-memory; a
 * browser SDK can provide a localStorage-backed implementation, a Node SDK a
 * file-backed one — without changing the transport's behavior.
 */
export interface QueueStore {
  load(): SealedEvent[];
  save(events: SealedEvent[]): void;
}

class MemoryQueueStore implements QueueStore {
  private events: SealedEvent[] = [];
  load(): SealedEvent[] {
    return this.events;
  }
  save(events: SealedEvent[]): void {
    this.events = events;
  }
}

export interface TransportOptions {
  /** Full URL of the ingestion endpoint, e.g. "http://localhost:3000/api/events". */
  endpoint: string;
  /** Optional bearer token / API key sent as Authorization header. */
  apiKey?: string;
  /**
   * Extra headers sent on every ingest POST (e.g. the session's declared
   * `x-warg-intent`). Additive and optional; never overrides content-type/auth.
   */
  headers?: Record<string, string>;
  /** Max events per network request. Default 50. */
  batchSize?: number;
  /** Base delay (ms) for exponential backoff. Default 500. */
  baseRetryDelayMs?: number;
  /** Max delay (ms) between retries. Default 30_000. */
  maxRetryDelayMs?: number;
  /** Auto-flush interval (ms). Default 1_000. Set 0 to disable the timer. */
  flushIntervalMs?: number;
  /** Pluggable queue store. Default in-memory. */
  store?: QueueStore;
  /** Inject fetch (for tests / non-global environments). Default global fetch. */
  fetchImpl?: typeof fetch;
  /** Log transport diagnostics to console.debug. Default false. */
  debug?: boolean;
}

export class Transport {
  private readonly endpoint: string;
  private readonly apiKey?: string;
  private readonly extraHeaders: Record<string, string>;
  private readonly batchSize: number;
  private readonly baseRetryDelayMs: number;
  private readonly maxRetryDelayMs: number;
  private readonly flushIntervalMs: number;
  private readonly store: QueueStore;
  private readonly fetchImpl: typeof fetch;
  private readonly debug: boolean;

  /** Number of consecutive failed flush attempts; drives backoff. */
  private consecutiveFailures = 0;
  /** Guards against overlapping flushes. */
  private flushing = false;
  /** Timestamp (ms) before which we should not retry (backoff window). */
  private nextAttemptAt = 0;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(options: TransportOptions) {
    this.endpoint = options.endpoint;
    this.apiKey = options.apiKey;
    this.extraHeaders = options.headers ?? {};
    this.batchSize = options.batchSize ?? 50;
    this.baseRetryDelayMs = options.baseRetryDelayMs ?? 500;
    this.maxRetryDelayMs = options.maxRetryDelayMs ?? 30_000;
    this.flushIntervalMs = options.flushIntervalMs ?? 1_000;
    this.store = options.store ?? new MemoryQueueStore();
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
    this.debug = options.debug ?? false;

    if (this.flushIntervalMs > 0) {
      this.timer = setInterval(() => {
        // background flush; errors are contained inside flush()
        void this.flush();
      }, this.flushIntervalMs);
      // Don't keep the process alive just for the flush timer (Node only).
      (this.timer as { unref?: () => void }).unref?.();
    }
  }

  /**
   * Enqueue an event. SYNCHRONOUS and NON-THROWING — this is the hot path. We
   * never await network I/O here; we just append and schedule a background
   * flush. Any failure to even enqueue is swallowed so the agent is unaffected.
   */
  enqueue(event: SealedEvent): void {
    try {
      const queue = this.store.load();
      queue.push(event);
      this.store.save(queue);
      // Opportunistic flush, but fire-and-forget — never block the caller.
      void this.flush();
    } catch (err) {
      this.log("enqueue failed (swallowed)", err);
    }
  }

  /**
   * Attempt to send queued events. Safe to call concurrently (it self-guards).
   * NEVER throws. Respects the backoff window. Returns when the current attempt
   * cycle finishes (callers may await it in `flush()`-before-exit scenarios).
   */
  async flush(): Promise<void> {
    if (this.flushing) return;
    if (Date.now() < this.nextAttemptAt) return; // inside backoff window
    this.flushing = true;
    try {
      // Drain in batches until the queue is empty or a send fails.
      // eslint-disable-next-line no-constant-condition
      while (true) {
        const queue = this.store.load();
        if (queue.length === 0) break;

        const batch = queue.slice(0, this.batchSize);
        const ok = await this.send(batch);

        if (ok) {
          // Remove the sent batch from the front of the queue.
          this.store.save(queue.slice(batch.length));
          this.consecutiveFailures = 0;
          this.nextAttemptAt = 0;
        } else {
          // Failure: schedule backoff and stop draining for now.
          this.scheduleBackoff();
          break;
        }
      }
    } catch (err) {
      // Absolutely no error escapes the transport.
      this.scheduleBackoff();
      this.log("flush error (swallowed)", err);
    } finally {
      this.flushing = false;
    }
  }

  /** POST a batch. Returns true on success, false on any failure. Never throws. */
  private async send(batch: SealedEvent[]): Promise<boolean> {
    try {
      const headers: Record<string, string> = {
        ...this.extraHeaders,
        "content-type": "application/json",
      };
      if (this.apiKey) headers.authorization = `Bearer ${this.apiKey}`;

      const res = await this.fetchImpl(this.endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify({ events: batch }),
      });

      // 2xx = accepted. We also treat a 4xx (validation/dup) as "don't retry
      // this batch forever": log and drop is risky for evidence, so we keep the
      // simple, safe behavior — only 2xx clears the batch; anything else retries.
      if (res.ok) return true;
      this.log(`send non-2xx: ${res.status}`);
      return false;
    } catch (err) {
      this.log("send threw (swallowed)", err);
      return false;
    }
  }

  private scheduleBackoff(): void {
    this.consecutiveFailures += 1;
    const delay = Math.min(
      this.maxRetryDelayMs,
      this.baseRetryDelayMs * 2 ** (this.consecutiveFailures - 1),
    );
    // Add jitter to avoid thundering herds.
    const jitter = Math.random() * (delay * 0.2);
    this.nextAttemptAt = Date.now() + delay + jitter;
    this.log(`backoff: next attempt in ~${Math.round(delay)}ms`);
  }

  /** Number of events still pending delivery. */
  pending(): number {
    return this.store.load().length;
  }

  /**
   * Drain the queue, retrying past backoff windows, until empty or `timeoutMs`
   * elapses. For short-lived scripts / serverless handlers that must not exit
   * before evidence is delivered. NEVER throws.
   */
  async drain(timeoutMs = 10_000): Promise<{ delivered: boolean; pending: number }> {
    const deadline = Date.now() + timeoutMs;
    while (this.pending() > 0 && Date.now() < deadline) {
      this.nextAttemptAt = 0; // force-bypass backoff while explicitly draining
      await this.flush();
      if (this.pending() > 0) {
        await sleep(Math.min(250, Math.max(0, deadline - Date.now())));
      }
    }
    return { delivered: this.pending() === 0, pending: this.pending() };
  }

  /** Stop the background timer. Call on shutdown. */
  close(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private log(...args: unknown[]): void {
    if (this.debug) console.debug("[accountability:transport]", ...args);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

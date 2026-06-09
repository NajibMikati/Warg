/**
 * ──────────────────────────────────────────────────────────────────────────
 *  WEBHOOK EXECUTOR — out-of-process compensation over signed HTTP
 * ──────────────────────────────────────────────────────────────────────────
 *
 * warg POSTs the CompensationContext as JSON to the account's configured URL.
 * Headers:
 *   x-warg-signature:        sha256=<hex HMAC-SHA256 of the raw body>
 *   x-warg-idempotency-key:  compensate:<original_event_id>
 *
 * Contract: a 2xx response WITH a JSON body means the endpoint executed the
 * inverse (the body becomes the executor outcome). Anything else (non-2xx,
 * timeout, non-JSON body) is a failed execution. 15s timeout per attempt,
 * 2 retries with backoff (3 attempts total).
 *
 * The signing secret is decrypted transiently for signing only — never logged,
 * never included in the payload or the recorded outcome.
 */

import { createHmac, timingSafeEqual } from "node:crypto";
import type {
  CompensationContext,
  CompensationExecutor,
  CompensationResult,
} from "@accountability/core";

const TIMEOUT_MS = 15_000;
const RETRIES = 2; // attempts = 1 + RETRIES
const BACKOFF_MS = [1_000, 2_000];

/** HMAC-SHA256 signature header value for a raw payload. */
export function signWebhookPayload(secret: string, rawBody: string): string {
  return `sha256=${createHmac("sha256", secret).update(rawBody, "utf8").digest("hex")}`;
}

/** Constant-time verification (what the customer's endpoint should do). */
export function verifyWebhookSignature(
  secret: string,
  rawBody: string,
  signatureHeader: string,
): boolean {
  const expected = signWebhookPayload(secret, rawBody);
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signatureHeader, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

export interface WebhookExecutorConfig {
  url: string;
  /** Decrypted signing secret (transient, never stored or logged). */
  signingSecret: string;
  fetchImpl?: typeof fetch;
  /** Override timing in tests. */
  timeoutMs?: number;
  backoffMs?: number[];
}

export function buildWebhookExecutor(config: WebhookExecutorConfig): CompensationExecutor {
  const fetchImpl = config.fetchImpl ?? fetch;
  const timeoutMs = config.timeoutMs ?? TIMEOUT_MS;
  const backoff = config.backoffMs ?? BACKOFF_MS;

  return {
    name: "webhook",
    // The webhook is a generalist: when enabled it accepts any compensating
    // action and lets the customer's endpoint decide how to act.
    matches: () => true,

    async execute(ctx: CompensationContext): Promise<CompensationResult> {
      const rawBody = JSON.stringify(ctx);
      const signature = signWebhookPayload(config.signingSecret, rawBody);
      let lastError = "Webhook delivery failed.";

      for (let attempt = 0; attempt <= RETRIES; attempt++) {
        if (attempt > 0) {
          await sleep(backoff[attempt - 1] ?? backoff[backoff.length - 1] ?? 1_000);
        }
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
          const res = await fetchImpl(config.url, {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "x-warg-signature": signature,
              "x-warg-idempotency-key": ctx.idempotency_key,
            },
            body: rawBody,
            signal: controller.signal,
          });
          if (res.ok) {
            try {
              const body = (await res.json()) as Record<string, unknown>;
              return {
                executed: true,
                outcome: { http_status: res.status, ...asObject(body) },
              };
            } catch {
              return {
                executed: false,
                outcome: { http_status: res.status },
                error: "Webhook returned 2xx without a JSON body.",
              };
            }
          }
          lastError = `Webhook returned ${res.status}.`;
        } catch (err) {
          lastError =
            err instanceof Error && err.name === "AbortError"
              ? `Webhook timed out after ${timeoutMs}ms.`
              : `Webhook request failed: ${err instanceof Error ? err.message : String(err)}`;
        } finally {
          clearTimeout(timer);
        }
      }
      return { executed: false, outcome: {}, error: lastError };
    },
  };
}

function asObject(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : { body: v };
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

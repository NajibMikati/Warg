/**
 * Shared HTTP performer for REST connectors (Stripe, GitHub, Shopify).
 *
 * A connector's perform() computes the auth headers from the CUSTOMER's
 * credentials, then hands the built plan here. The plan's `request` is a small
 * declarative call shape; this runner issues it, times out cleanly, and maps
 * the response to a CompensationResult. Credentials live only in the headers
 * the caller passes — they are never logged or echoed into an outcome.
 */

import type { CompensationResult } from "@accountability/core";
import type { CompensationPlan } from "./types";

const TIMEOUT_MS = 15_000;

/** Declarative HTTP call shape carried inside a plan's `request`. */
export interface HttpRequest {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
  form?: Record<string, string>;
  json?: unknown;
  /** Static evidence merged into the outcome on success (e.g. a known id). */
  outcome?: Record<string, unknown>;
  /** Map the response body's `id` into outcome[idField] when present. */
  idField?: string;
}

export interface PerformHttpOptions {
  connectorName: string;
  apiBase: string;
  /** Auth + any connector-specific headers (computed from customer creds). */
  headers: Record<string, string>;
  /** Header name to carry the idempotency key, when the API supports one. */
  idempotencyHeader?: string;
  idempotencyKey: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export function httpRequestOf(plan: CompensationPlan): HttpRequest {
  return plan.request as unknown as HttpRequest;
}

export async function performHttpPlan(
  plan: CompensationPlan,
  opts: PerformHttpOptions,
): Promise<CompensationResult> {
  const req = httpRequestOf(plan);
  const fetchImpl = opts.fetchImpl ?? fetch;
  const timeoutMs = opts.timeoutMs ?? TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const headers: Record<string, string> = { ...opts.headers };
  if (opts.idempotencyHeader) headers[opts.idempotencyHeader] = opts.idempotencyKey;
  let body: string | undefined;
  if (req.form) {
    headers["content-type"] = "application/x-www-form-urlencoded";
    body = new URLSearchParams(req.form).toString();
  } else if (req.json !== undefined) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(req.json);
  }

  try {
    const res = await fetchImpl(`${opts.apiBase}${req.path}`, {
      method: req.method,
      headers,
      body,
      signal: controller.signal,
    });
    let parsed: Record<string, unknown> = {};
    try {
      parsed = (await res.json()) as Record<string, unknown>;
    } catch {
      /* non-JSON body — keep {} */
    }
    return interpret(opts.connectorName, res.ok, res.status, parsed, req);
  } catch (err) {
    return {
      executed: false,
      outcome: {},
      error:
        err instanceof Error && err.name === "AbortError"
          ? `${opts.connectorName} request timed out after ${timeoutMs}ms.`
          : `${opts.connectorName} request failed: ${
              err instanceof Error ? err.message : String(err)
            }`,
    };
  } finally {
    clearTimeout(timer);
  }
}

function interpret(
  name: string,
  ok: boolean,
  status: number,
  body: Record<string, unknown>,
  req: HttpRequest,
): CompensationResult {
  if (ok) {
    const extra = prune(req.outcome ?? {});
    if (req.idField) {
      const id = str(body.id);
      if (id) extra[req.idField] = id;
    }
    return { executed: true, outcome: { http_status: status, ...extra } };
  }
  const msg = errorMessage(body);
  return {
    executed: false,
    outcome: { http_status: status },
    error: `${name} returned ${status}${msg ? `: ${msg}` : "."}`,
  };
}

function errorMessage(body: Record<string, unknown>): string | undefined {
  const err = body.error;
  if (err && typeof err === "object" && typeof (err as { message?: unknown }).message === "string") {
    return (err as { message: string }).message;
  }
  if (typeof body.message === "string") return body.message;
  if (typeof body.errors === "string") return body.errors;
  return undefined;
}

export function str(v: unknown): string | null {
  return typeof v === "string" && v.length > 0 ? v : null;
}

export function prune(o: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null) out[k] = v;
  return out;
}

/**
 * ──────────────────────────────────────────────────────────────────────────
 *  PER-ACCOUNT EXECUTOR REGISTRY — who gets to act, in what order
 * ──────────────────────────────────────────────────────────────────────────
 *
 * Mirrors the policy mental model: rules decide IF a compensation may run,
 * executors decide HOW. Matching order is fixed and first match wins:
 *
 *   1. SDK runtime  — a live poller registered for this action type
 *                     (asynchronous: dispatch enqueues a job instead of
 *                     executing inline; see compensation-dispatch.ts).
 *   2. Webhook      — the account's enabled compensation endpoint.
 *   3. Stripe       — the built-in connector, when credentials exist and the
 *                     action type is one Stripe can act on.
 *
 * No match → recorded mode (projection only), labeled honestly in the UI.
 */

import { ExecutorRegistry, type CompensationExecutor } from "@accountability/core";
import { getStore } from "@/lib/store";
import { decryptSecret, isEncryptionConfigured } from "@/lib/crypto";
import { runtimeCovers } from "./runtime-registry";
import { buildWebhookExecutor } from "./webhook";
import { buildStripeExecutor, stripeSupports } from "./stripe";

export type ExecutorKind = "sdk" | "webhook" | "stripe";

/**
 * Which executor WOULD handle this compensating action type, in matching
 * order. Pure lookup (no execution, no decryption beyond existence checks) —
 * used for the cone preview labels and the coverage panel.
 */
export async function executionModeFor(
  accountId: string,
  actionType: string,
): Promise<ExecutorKind | null> {
  if (runtimeCovers(accountId, actionType)) return "sdk";

  const store = getStore();
  try {
    const endpoint = await store.getCompensationEndpoint(accountId);
    if (endpoint?.enabled) return "webhook";
  } catch {
    /* endpoint table unreachable — fall through */
  }

  if (stripeSupports(actionType)) {
    try {
      const ciphertext = await store.getConnectorCiphertext(accountId, "stripe");
      if (ciphertext && isEncryptionConfigured()) return "stripe";
    } catch {
      /* connector table unreachable — fall through */
    }
  }
  return null;
}

/**
 * Batch variant: resolve the executor mode for many action types with ONE
 * round of store lookups (used by the rules list / coverage panel).
 */
export async function executionModesFor(
  accountId: string,
  actionTypes: string[],
): Promise<Map<string, ExecutorKind | null>> {
  const store = getStore();
  let webhookEnabled = false;
  let stripeConfigured = false;
  try {
    const endpoint = await store.getCompensationEndpoint(accountId);
    webhookEnabled = Boolean(endpoint?.enabled);
  } catch {
    /* fall through */
  }
  try {
    stripeConfigured =
      isEncryptionConfigured() &&
      Boolean(await store.getConnectorCiphertext(accountId, "stripe"));
  } catch {
    /* fall through */
  }
  const out = new Map<string, ExecutorKind | null>();
  for (const t of actionTypes) {
    if (runtimeCovers(accountId, t)) out.set(t, "sdk");
    else if (webhookEnabled) out.set(t, "webhook");
    else if (stripeConfigured && stripeSupports(t)) out.set(t, "stripe");
    else out.set(t, null);
  }
  return out;
}

/**
 * Assemble the SYNCHRONOUS executors for an account (webhook -> Stripe).
 * The SDK path is asynchronous and handled by the dispatcher via the job
 * queue, so it never appears here. Secrets are decrypted transiently inside
 * this call and live only in the executor closures.
 */
export async function buildAccountRegistry(accountId: string): Promise<ExecutorRegistry> {
  const registry = new ExecutorRegistry();
  const store = getStore();

  try {
    const endpoint = await store.getCompensationEndpoint(accountId);
    if (endpoint?.enabled && isEncryptionConfigured()) {
      const signingSecret = decryptSecret(endpoint.encrypted_signing_secret);
      registry.register(buildWebhookExecutor({ url: endpoint.url, signingSecret }));
    }
  } catch {
    /* no webhook executor when config is unreadable */
  }

  try {
    const ciphertext = await store.getConnectorCiphertext(accountId, "stripe");
    if (ciphertext && isEncryptionConfigured()) {
      const restrictedKey = decryptSecret(ciphertext);
      registry.register(buildStripeExecutor({ restrictedKey }));
    }
  } catch {
    /* no Stripe executor when credentials are unreadable */
  }

  return registry;
}

export type { CompensationExecutor };

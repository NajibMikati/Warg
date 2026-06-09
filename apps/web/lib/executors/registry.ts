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
 *                     Liveness reads the durable sdk_runtimes table; the
 *                     in-memory registry is only a same-instance fast path.
 *   2. Webhook      — the account's enabled compensation endpoint.
 *   3. MCP          — the rule declares an inverse tool on a registered,
 *                     enabled MCP server (the compensation runs as a real
 *                     tool call through warg's MCP forwarding path).
 *   4. Stripe       — the built-in connector, when credentials exist and the
 *                     action type is one Stripe can act on.
 *
 * No match → recorded mode (projection only), labeled honestly in the UI.
 */

import { ExecutorRegistry, type CompensationExecutor } from "@accountability/core";
import { getStore, type InverseTool } from "@/lib/store";
import { decryptSecret, isEncryptionConfigured } from "@/lib/crypto";
import { runtimeCoversDurable, liveRuntimesDurable } from "./runtime-registry";
import { buildWebhookExecutor } from "./webhook";
import { buildStripeExecutor, stripeSupports } from "./stripe";
import { buildMcpExecutor } from "./mcp";

export type ExecutorKind = "sdk" | "webhook" | "mcp" | "stripe";

/**
 * Which executor WOULD handle this compensating action type, in matching
 * order. Pure lookup (no execution, no decryption beyond existence checks) —
 * used for the cone preview labels and the coverage panel. Pass the rule's
 * inverse_tool when known so the MCP kind can match.
 */
export async function executionModeFor(
  accountId: string,
  actionType: string,
  opts: { inverseTool?: InverseTool | null } = {},
): Promise<ExecutorKind | null> {
  if (await runtimeCoversDurable(accountId, actionType)) return "sdk";

  const store = getStore();
  try {
    const endpoint = await store.getCompensationEndpoint(accountId);
    if (endpoint?.enabled) return "webhook";
  } catch {
    /* endpoint table unreachable — fall through */
  }

  if (opts.inverseTool?.server && opts.inverseTool.tool) {
    try {
      const server = await store.getMcpServer(accountId, opts.inverseTool.server);
      if (server?.enabled) return "mcp";
    } catch {
      /* mcp table unreachable — fall through */
    }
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

/** One item to resolve in the batch lookup (key is echoed in the result map). */
export interface ModeLookupItem {
  key: string;
  actionType: string;
  inverseTool?: InverseTool | null;
}

/**
 * Batch variant: resolve the executor mode for many inverse actions with ONE
 * round of store lookups (used by the rules list / coverage panel).
 */
export async function executionModesFor(
  accountId: string,
  items: ModeLookupItem[],
): Promise<Map<string, ExecutorKind | null>> {
  const store = getStore();
  let webhookEnabled = false;
  let stripeConfigured = false;
  let runtimes: { action_types: string[] }[] = [];
  let mcpSlugs = new Set<string>();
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
  try {
    runtimes = await liveRuntimesDurable(accountId);
  } catch {
    /* fall through */
  }
  try {
    mcpSlugs = new Set(
      (await store.listMcpServers(accountId)).filter((s) => s.enabled).map((s) => s.slug),
    );
  } catch {
    /* fall through */
  }
  const covered = (t: string) => runtimes.some((r) => r.action_types.includes(t));
  const out = new Map<string, ExecutorKind | null>();
  for (const item of items) {
    const t = item.actionType;
    if (covered(t)) out.set(item.key, "sdk");
    else if (webhookEnabled) out.set(item.key, "webhook");
    else if (item.inverseTool?.server && item.inverseTool.tool && mcpSlugs.has(item.inverseTool.server))
      out.set(item.key, "mcp");
    else if (stripeConfigured && stripeSupports(t)) out.set(item.key, "stripe");
    else out.set(item.key, null);
  }
  return out;
}

/**
 * Assemble the SYNCHRONOUS executors for an account (webhook -> MCP ->
 * Stripe). The SDK path is asynchronous and handled by the dispatcher via
 * the job queue, so it never appears here. Secrets are decrypted transiently
 * inside this call and live only in the executor closures.
 */
export async function buildAccountRegistry(
  accountId: string,
  opts: { inverseTool?: InverseTool | null } = {},
): Promise<ExecutorRegistry> {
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

  if (opts.inverseTool?.server && opts.inverseTool.tool) {
    try {
      const server = await store.getMcpServer(accountId, opts.inverseTool.server);
      if (server?.enabled) {
        registry.register(buildMcpExecutor({ accountId, inverseTool: opts.inverseTool }));
      }
    } catch {
      /* no MCP executor when the server is unreadable */
    }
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

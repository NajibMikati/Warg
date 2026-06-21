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
 *   4. Connectors   — the native connector registry (Stripe, GitHub, Shopify,
 *                     Postgres, …), in order, when the customer's credentials
 *                     exist and the action type is one that connector can act on.
 *
 * No match → recorded mode (projection only), labeled honestly in the UI.
 */

import { ExecutorRegistry, type CompensationExecutor } from "@accountability/core";
import { getStore, type InverseTool } from "@/lib/store";
import { decryptSecret, isEncryptionConfigured } from "@/lib/crypto";
import { runtimeCoversDurable, liveRuntimesDurable } from "./runtime-registry";
import { buildWebhookExecutor } from "./webhook";
import { buildMcpExecutor } from "./mcp";
import { CONNECTORS } from "@/lib/connectors/registry";
import { buildConnectorExecutor } from "@/lib/connectors/executor";
import { resolveCredentials, apiBaseFor } from "@/lib/connectors/credentials";
import { connectorSupports, type Connector } from "@/lib/connectors/types";
import { getPostgresRunner } from "@/lib/connectors/postgres-runtime";
import { isComposioConfigured, userIdFor } from "@/lib/connectors/composio";

/** Executor kinds: the platform arms plus every native connector id. */
export type ExecutorKind = "sdk" | "webhook" | "mcp" | (typeof CONNECTORS)[number]["id"];

/**
 * Turn a connector's decrypted credential blob into a credentials object.
 * Stripe persists a single raw restricted key (legacy shape); every other
 * connector persists a JSON map of its declared credentialKeys.
 */
function configFromPlaintext(connector: Connector, plaintext: string): Record<string, unknown> | null {
  if (connector.id === "stripe") return { restricted_key: plaintext };
  try {
    const parsed = JSON.parse(plaintext) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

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

  if (isEncryptionConfigured()) {
    for (const connector of CONNECTORS) {
      if (!connectorSupports(connector, actionType)) continue;
      try {
        const ciphertext = await store.getConnectorCiphertext(accountId, connector.id);
        if (ciphertext) return connector.id;
      } catch {
        /* connector table unreachable — try the next connector */
      }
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
  const configured = new Set<string>();
  let runtimes: { action_types: string[] }[] = [];
  let mcpSlugs = new Set<string>();
  try {
    const endpoint = await store.getCompensationEndpoint(accountId);
    webhookEnabled = Boolean(endpoint?.enabled);
  } catch {
    /* fall through */
  }
  if (isEncryptionConfigured()) {
    for (const connector of CONNECTORS) {
      try {
        if (await store.getConnectorCiphertext(accountId, connector.id)) configured.add(connector.id);
      } catch {
        /* fall through — connector simply counts as unconfigured */
      }
    }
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
  const connectorFor = (t: string): ExecutorKind | null => {
    const c = CONNECTORS.find((conn) => configured.has(conn.id) && connectorSupports(conn, t));
    return c ? c.id : null;
  };
  const out = new Map<string, ExecutorKind | null>();
  for (const item of items) {
    const t = item.actionType;
    if (covered(t)) out.set(item.key, "sdk");
    else if (webhookEnabled) out.set(item.key, "webhook");
    else if (item.inverseTool?.server && item.inverseTool.tool && mcpSlugs.has(item.inverseTool.server))
      out.set(item.key, "mcp");
    else out.set(item.key, connectorFor(t));
  }
  return out;
}

/**
 * Assemble the SYNCHRONOUS executors for an account (webhook -> MCP ->
 * native connectors). The SDK path is asynchronous and handled by the dispatcher via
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

  // Native connectors, in registry order (Stripe first). Each acts with the
  // CUSTOMER's own decrypted credentials; a missing/unreadable key simply skips
  // that connector (recorded mode for its actions).
  if (isEncryptionConfigured()) {
    for (const connector of CONNECTORS) {
      try {
        const ciphertext = await store.getConnectorCiphertext(accountId, connector.id);
        if (!ciphertext) continue;
        const config = configFromPlaintext(connector, decryptSecret(ciphertext));
        const creds = resolveCredentials(connector, config);
        if (!creds.ok) continue;
        registry.register(
          buildConnectorExecutor(connector, {
            credentials: creds.credentials,
            apiBase: apiBaseFor(connector),
            sql:
              connector.id === "postgres"
                ? getPostgresRunner(creds.credentials.connection_string)
                : undefined,
            // Composio-executed connectors (Gmail, Sheets) act through the
            // account's Composio entity rather than a stored token.
            composio: isComposioConfigured()
              ? { userId: userIdFor(accountId) }
              : undefined,
          }),
        );
      } catch {
        /* no executor for this connector when credentials are unreadable */
      }
    }
  }

  return registry;
}

export type { CompensationExecutor };

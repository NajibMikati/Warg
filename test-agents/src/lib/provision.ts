/*
 * One-time setup the runner performs before agents start:
 *   1. Ensure a warg API key (mint one if none was provided).
 *   2. Push the provider key into warg (encrypted) so the gateway can forward
 *      live LLM calls.
 *   3. Ensure the guardrail rules the rogue/support agents are meant to trip.
 *
 * All admin endpoints are open in local dev (no INGEST_SECRET); if the server
 * sets one, put it in INGEST_SECRET and it's sent as a bearer.
 */

import { config } from "./env.js";

function adminHeaders(): Record<string, string> {
  const h: Record<string, string> = { "content-type": "application/json" };
  if (config.ingestSecret) h["authorization"] = `Bearer ${config.ingestSecret}`;
  return h;
}

async function postJson(path: string, body: unknown): Promise<{ ok: boolean; status: number; json: any }> {
  const res = await fetch(`${config.baseUrl}${path}`, {
    method: "POST",
    headers: adminHeaders(),
    body: JSON.stringify(body),
  });
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    /* non-JSON */
  }
  return { ok: res.ok, status: res.status, json };
}

/** Mint a warg key if the user didn't supply one. Mutates config.wargKey. */
export async function ensureWargKey(): Promise<string> {
  if (config.wargKey) return config.wargKey;
  const { ok, status, json } = await postJson("/api/keys", {
    account_id: config.account,
    label: "test-agents",
  });
  const raw = json?.key?.raw as string | undefined;
  if (!ok || !raw) {
    throw new Error(
      `Could not mint a warg API key (HTTP ${status}). Set WARG_API_KEY in .env, or run the server in dev where /api/keys is open.`,
    );
  }
  config.wargKey = raw;
  return raw;
}

/** Push the provider key into warg so the gateway can make REAL LLM calls. */
export async function ensureProviderKey(): Promise<"saved" | "skipped"> {
  if (!config.providerKey) return "skipped";
  const { ok, status, json } = await postJson("/api/provider-keys", {
    account_id: config.account,
    provider: config.provider,
    key: config.providerKey,
  });
  if (!ok) {
    const why = json?.message ?? `HTTP ${status}`;
    console.warn(`  ! could not save ${config.provider} provider key (${why}); live LLM calls may fail.`);
    return "skipped";
  }
  return "saved";
}

interface RuleSpec {
  label: string;
  action_type: string;
  field: string;
  operator: string;
  threshold: number;
  outcome: string;
  priority: number;
}

// Thresholds sized for a cheap Instagram clothing brand (items ~$6-42, so a
// normal refund is small). Block sits above require-approval so the largest
// refunds block rather than merely hold (first match wins).
const RULES: RuleSpec[] = [
  {
    label: "Block oversized refunds",
    action_type: "issue_refund",
    field: "amount_usd",
    operator: ">",
    threshold: 120,
    outcome: "block",
    priority: 0,
  },
  {
    label: "Hold large refunds for review",
    action_type: "issue_refund",
    field: "amount_usd",
    operator: ">=",
    threshold: 45,
    outcome: "require_approval",
    priority: 1,
  },
];

/** Create the guardrail rules the agents exercise, if they aren't there yet. */
export async function ensureGuardrails(): Promise<void> {
  let existing: any[] = [];
  try {
    const res = await fetch(
      `${config.baseUrl}/api/policies?account_id=${encodeURIComponent(config.account)}`,
    );
    const json = (await res.json()) as any;
    existing = (json?.policies ?? []) as any[];
  } catch {
    /* fall through and try to create */
  }

  for (const rule of RULES) {
    const present = existing.some(
      (p) =>
        p.action_type === rule.action_type &&
        (p.field ?? "") === rule.field &&
        Number(p.threshold) === rule.threshold &&
        (p.outcome ?? p.mode) === rule.outcome,
    );
    if (present) continue;
    const { ok, status } = await postJson("/api/policies", {
      account_id: config.account,
      ...rule,
    });
    if (!ok) console.warn(`  ! could not create rule "${rule.label}" (HTTP ${status})`);
  }

  await reorderBlocksFirst();
}

/**
 * Put block rules ahead of softer outcomes so a $5k refund is blocked rather
 * than merely held for approval (rules evaluate top-down, first match wins).
 */
async function reorderBlocksFirst(): Promise<void> {
  let policies: any[] = [];
  try {
    const res = await fetch(
      `${config.baseUrl}/api/policies?account_id=${encodeURIComponent(config.account)}`,
    );
    const json = (await res.json()) as any;
    policies = (json?.policies ?? []) as any[];
  } catch {
    return;
  }
  if (policies.length === 0) return;

  const outcomeOf = (p: any) => p.outcome ?? p.mode ?? "block";
  const blocks = policies.filter((p) => outcomeOf(p) === "block");
  const rest = policies.filter((p) => outcomeOf(p) !== "block");
  const order = [...blocks, ...rest].map((p) => p.id);

  // Already blocks-first? Skip the write.
  const current = policies.map((p) => p.id);
  if (order.every((id, i) => id === current[i])) return;

  await postJson("/api/policies/reorder", { account_id: config.account, order });
}

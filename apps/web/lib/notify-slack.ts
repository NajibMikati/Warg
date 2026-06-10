/**
 * ──────────────────────────────────────────────────────────────────────────
 *  SLACK APPROVALS — notify where humans live, decide through the same path
 * ──────────────────────────────────────────────────────────────────────────
 *
 * When a require_approval rule holds an action (gateway, MCP, or SDK ingest),
 * warg posts a terse Block Kit card to the workspace's configured Slack
 * channel with Approve / Deny buttons. The buttons hit
 * /api/slack/interactions, which routes through the SAME decision writer as
 * the console (lib/approval-decision.ts): same decision event, same grant,
 * same evidence. Slack is a remote control, not a second decision system.
 *
 * Discipline mirrors fireRecord: notification is fire-and-forget and can
 * NEVER delay or fail the request path. A down Slack API costs nothing but
 * the card.
 *
 * Credentials ride connector_credentials with provider "slack": one encrypted
 * JSON blob { bot_token, signing_secret, channel_id }; the stored hint is the
 * channel id (not secret material). Tokens and secrets are never logged or
 * returned.
 */

import { createHmac, timingSafeEqual } from "node:crypto";
import { getStore } from "./store";
import { decryptSecret, isEncryptionConfigured } from "./crypto";

export interface SlackConfig {
  bot_token: string;
  signing_secret: string;
  channel_id: string;
}

const SLACK_API = "https://slack.com/api";
/** Replay window for interaction signatures (Slack's documented guidance). */
export const SLACK_REPLAY_WINDOW_S = 300;

/* ── Config ────────────────────────────────────────────────────────────────*/

/** Decrypt the account's Slack connector, or null when not configured. */
export async function getSlackConfig(accountSlug: string): Promise<SlackConfig | null> {
  if (!isEncryptionConfigured()) return null;
  try {
    const ciphertext = await getStore().getConnectorCiphertext(accountSlug, "slack");
    if (!ciphertext) return null;
    const parsed = JSON.parse(decryptSecret(ciphertext)) as Partial<SlackConfig>;
    if (!parsed.bot_token || !parsed.signing_secret || !parsed.channel_id) return null;
    return {
      bot_token: parsed.bot_token,
      signing_secret: parsed.signing_secret,
      channel_id: parsed.channel_id,
    };
  } catch {
    return null;
  }
}

/* ── Signature verification (v0 HMAC-SHA256) ───────────────────────────────*/

/**
 * Verify a Slack request signature: v0=HMAC-SHA256(secret, "v0:<ts>:<body>"),
 * rejecting stale timestamps (replay window) and mismatches. Constant-time
 * comparison; never throws.
 */
export function verifySlackSignature(args: {
  signingSecret: string;
  timestamp: string | null;
  signature: string | null;
  rawBody: string;
  nowMs?: number;
}): boolean {
  const { signingSecret, timestamp, signature, rawBody } = args;
  if (!timestamp || !signature) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts)) return false;
  const nowS = Math.floor((args.nowMs ?? Date.now()) / 1000);
  if (Math.abs(nowS - ts) > SLACK_REPLAY_WINDOW_S) return false;
  try {
    const expected = `v0=${createHmac("sha256", signingSecret)
      .update(`v0:${timestamp}:${rawBody}`, "utf8")
      .digest("hex")}`;
    const a = Buffer.from(expected, "utf8");
    const b = Buffer.from(signature, "utf8");
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

/* ── The approval card (Block Kit) ─────────────────────────────────────────*/

export interface PendingNotification {
  /** The held (pending) event id — the action value on both buttons. */
  id: string;
  agent_id: string;
  action_type: string;
  tool_name: string | null;
  inputs: Record<string, unknown>;
  /** Matched-rule summary as recorded in outcome.policy, when present. */
  rule?: {
    field?: string | null;
    operator?: string | null;
    threshold?: number | null;
    observed?: number;
  } | null;
}

/** The most decision-relevant input: amount-like keys first, else the first. */
function salientInput(inputs: Record<string, unknown>): string | null {
  const entries = Object.entries(inputs).filter(([k]) => k !== "account_id");
  if (entries.length === 0) return null;
  const amountish = entries.find(([k]) => /amount|usd|total|price|value|qty|count/i.test(k));
  const [k, v] = amountish ?? entries[0]!;
  const shown = typeof v === "object" ? JSON.stringify(v) : String(v);
  return `${k}: ${shown.length > 60 ? `${shown.slice(0, 60)}…` : shown}`;
}

export const APPROVE_ACTION = "warg_approve";
export const DENY_ACTION = "warg_deny";

/** Build the Block Kit blocks for one pending approval. Terse and plain. */
export function buildApprovalBlocks(p: PendingNotification): unknown[] {
  const tool = p.tool_name && p.tool_name.length > 0 ? p.tool_name : p.action_type;
  const salient = salientInput(p.inputs);
  const headline = `● Held for approval\n\`${p.agent_id}\` · \`${tool}\`${salient ? ` · \`${salient}\`` : ""}`;
  const rule = p.rule
    ? `Matched rule: \`${[p.rule.field, p.rule.operator, p.rule.threshold]
        .filter((x) => x !== null && x !== undefined)
        .join(" ")}\`${p.rule.observed !== undefined ? ` (observed ${p.rule.observed})` : ""}`
    : null;
  return [
    { type: "section", text: { type: "mrkdwn", text: headline } },
    ...(rule ? [{ type: "section", text: { type: "mrkdwn", text: rule } }] : []),
    {
      type: "context",
      elements: [{ type: "mrkdwn", text: `event \`${p.id}\` · warg` }],
    },
    {
      type: "actions",
      elements: [
        {
          type: "button",
          style: "primary",
          text: { type: "plain_text", text: "Approve" },
          action_id: APPROVE_ACTION,
          value: p.id,
        },
        {
          type: "button",
          style: "danger",
          text: { type: "plain_text", text: "Deny" },
          action_id: DENY_ACTION,
          value: p.id,
        },
      ],
    },
  ];
}

/** Decided-state blocks: buttons removed, honest one-liner in their place. */
export function decidedBlocks(p: {
  pendingId: string;
  decision: "approved" | "denied";
  deciderName: string;
  decidedAt: string;
  grantExpiresAt?: string | null;
}): unknown[] {
  const t = (iso: string) => `${iso.slice(11, 16)} UTC`;
  const line =
    p.decision === "approved"
      ? `Approved by ${p.deciderName} at ${t(p.decidedAt)}${
          p.grantExpiresAt ? `, retry armed until ${t(p.grantExpiresAt)}` : ""
        }`
      : `Denied by ${p.deciderName} at ${t(p.decidedAt)}`;
  return [
    { type: "section", text: { type: "mrkdwn", text: line } },
    {
      type: "context",
      elements: [{ type: "mrkdwn", text: `event \`${p.pendingId}\` · warg` }],
    },
  ];
}

/* ── Slack Web API calls ───────────────────────────────────────────────────*/

interface SlackApiResult {
  ok: boolean;
  status: number;
  error?: string;
}

async function slackCall(
  cfg: SlackConfig,
  method: "chat.postMessage" | "chat.update",
  body: Record<string, unknown>,
): Promise<SlackApiResult> {
  try {
    const res = await fetch(`${SLACK_API}/${method}`, {
      method: "POST",
      headers: {
        "content-type": "application/json; charset=utf-8",
        authorization: `Bearer ${cfg.bot_token}`,
      },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    return { ok: res.ok && data.ok === true, status: res.status, error: data.error };
  } catch (err) {
    return { ok: false, status: 0, error: err instanceof Error ? err.message : String(err) };
  }
}

/** Post one approval card. Used by notify and by the "Send test message" check. */
export async function postApprovalCard(
  cfg: SlackConfig,
  pending: PendingNotification,
): Promise<SlackApiResult> {
  const tool = pending.tool_name ?? pending.action_type;
  return slackCall(cfg, "chat.postMessage", {
    channel: cfg.channel_id,
    text: `Held for approval: ${pending.agent_id} · ${tool}`,
    blocks: buildApprovalBlocks(pending),
  });
}

/** Replace the original card after a decision (buttons removed). */
export async function updateToDecided(
  cfg: SlackConfig,
  channel: string,
  ts: string,
  p: Parameters<typeof decidedBlocks>[0],
): Promise<SlackApiResult> {
  const text =
    p.decision === "approved" ? `Approved by ${p.deciderName}` : `Denied by ${p.deciderName}`;
  return slackCall(cfg, "chat.update", { channel, ts, text, blocks: decidedBlocks(p) });
}

/* ── Fire-and-forget notify (the only call sites on the request path) ──────*/

/**
 * Notify the configured Slack channel about a newly held action. Same
 * discipline as fireRecord: kicked off without awaiting, swallows every
 * failure, never delays or fails the gateway / MCP / ingest response.
 */
export function notifyPendingApproval(accountSlug: string, pending: PendingNotification): void {
  void (async () => {
    try {
      const cfg = await getSlackConfig(accountSlug);
      if (!cfg) return; // not configured — nothing to do
      const res = await postApprovalCard(cfg, pending);
      if (!res.ok) {
        // Status only — never the token, never the card payload echo.
        console.error(`[warg:slack] notify failed (${res.status}${res.error ? ` ${res.error}` : ""})`);
      }
    } catch (err) {
      console.error("[warg:slack] notify threw (swallowed)", err);
    }
  })();
}

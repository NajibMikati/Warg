/**
 * SLACK INTERACTIONS — /api/slack/interactions
 *
 * The request URL behind the Approve / Deny buttons on warg's approval cards.
 * Slack POSTs application/x-www-form-urlencoded with a `payload` JSON field.
 *
 * Order of operations (nothing happens before verification):
 *   1. Read the raw body. Parse the payload WITHOUT trusting it, only to find
 *      which pending event (and therefore which account's signing secret)
 *      this interaction belongs to. No side effects yet.
 *   2. Verify the v0 HMAC-SHA256 signature against the raw body with that
 *      account's signing secret, inside a 5 minute replay window. Reject
 *      anything stale or mismatched with 401.
 *   3. Route the decision through the SAME writer the console uses
 *      (lib/approval-decision.ts): one decision event, one grant, identical
 *      evidence. The decision metadata records approved_via: "slack" and the
 *      Slack user identity.
 *   4. Idempotent: an already-decided event records nothing; the message is
 *      updated to the decided state either way, so a double click converges.
 *   5. chat.update replaces the card's buttons with the decided line.
 */

import { getStore } from "@/lib/store";
import { decideApproval } from "@/lib/approval-decision";
import {
  getSlackConfig,
  verifySlackSignature,
  updateToDecided,
  APPROVE_ACTION,
  DENY_ACTION,
} from "@/lib/notify-slack";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface InteractionPayload {
  type?: string;
  user?: { id?: string; username?: string; name?: string };
  channel?: { id?: string };
  message?: { ts?: string };
  actions?: { action_id?: string; value?: string }[];
}

function ack(status = 200): Response {
  // Slack only needs a fast 2xx; the card update happens via chat.update.
  return new Response(null, { status });
}

export async function POST(request: Request): Promise<Response> {
  const rawBody = await request.text();

  // Parse, untrusted, to locate the pending event → account → signing secret.
  let payload: InteractionPayload | null = null;
  try {
    const encoded = new URLSearchParams(rawBody).get("payload");
    if (encoded) payload = JSON.parse(encoded) as InteractionPayload;
  } catch {
    payload = null;
  }
  if (!payload || payload.type !== "block_actions") return ack(400);

  const action = payload.actions?.[0];
  const pendingId = action?.value;
  const decision =
    action?.action_id === APPROVE_ACTION
      ? ("approve" as const)
      : action?.action_id === DENY_ACTION
        ? ("deny" as const)
        : null;
  if (!pendingId || !decision) return ack(400);

  let held;
  try {
    held = await getStore().getById(pendingId);
  } catch {
    held = null;
  }
  if (!held) return ack(404);
  const accountSlug = String(
    (held.metadata as { account_id?: string })?.account_id ?? "default",
  );

  const cfg = await getSlackConfig(accountSlug);
  if (!cfg) return ack(401);

  // Never process an unverified payload: v0 HMAC over the RAW body, bounded
  // by the replay window.
  const verified = verifySlackSignature({
    signingSecret: cfg.signing_secret,
    timestamp: request.headers.get("x-slack-request-timestamp"),
    signature: request.headers.get("x-slack-signature"),
    rawBody,
  });
  if (!verified) return ack(401);

  const slackUserId = payload.user?.id ?? "unknown";
  const slackUserName = payload.user?.username ?? payload.user?.name ?? slackUserId;

  let result;
  try {
    result = await decideApproval({
      accountId: accountSlug,
      eventId: pendingId,
      decision,
      identity: {
        via: "slack",
        decided_by: `slack:${slackUserName}`,
        approver: { slack_user_id: slackUserId, slack_user_name: slackUserName },
      },
    });
  } catch {
    return ack(500);
  }
  if (!result.ok) return ack(result.error === "not_found" ? 404 : 409);

  // Converge the card to the decided state (also on double click: the FIRST
  // decision's identity and time win, since nothing new was recorded).
  const meta = result.event.metadata as {
    decided_by?: string;
    decided_at?: string;
    approver?: { slack_user_name?: string };
  };
  const deciderName =
    meta.approver?.slack_user_name ?? (meta.decided_by ?? "a reviewer").replace(/^slack:/, "");
  if (payload.channel?.id && payload.message?.ts) {
    await updateToDecided(cfg, payload.channel.id, payload.message.ts, {
      pendingId,
      decision: result.decision,
      deciderName,
      decidedAt: meta.decided_at ?? result.event.timestamp,
      grantExpiresAt: result.grant?.expires_at ?? null,
    }).catch(() => {});
  }

  return ack(200);
}

/**
 * SLACK CONNECTOR (Composio) - the cleanest "post then truly undo" demo.
 *
 * A Slack message an agent posts is genuinely reversible: it carries a timestamp
 * (`ts`) that, with its channel, identifies it exactly, so deleting it restores
 * the prior state. Like Sheets, this connector REFUSES to guess - it deletes
 * only when it has both the channel and the ts; otherwise it declines (recorded
 * mode), never a fabricated undo.
 *
 * It also owns a forward compensation: post a notice to a channel when an action
 * is undone (the saga-correct way to announce a reversal). That is opt-in via a
 * rule, exactly like Gmail's correction email.
 *
 * Authentication is one-click OAuth through Composio (app "slack"); execution
 * runs through Composio's tool API (SLACK_*) against the account's connected
 * workspace, so warg stores no long-lived Slack token - the connection itself is
 * the credential and the connector declares no credentialKeys.
 *
 * Note: this is the OUTBOUND (act-on-Slack) arm. Inbound approvals - posting
 * Approve/Deny cards and verifying button clicks - need a signing secret Composio
 * does not grant, so that remains its own setup (notify-slack.ts). The two are
 * orthogonal and coexist under the same "slack" provider row.
 *
 * Compensating actions it owns:
 *   - delete_slack_message  reverses a post by deleting it (needs channel + ts)
 *   - post_slack_message    a forward notice posted on undo (needs a channel)
 */

import type { CompensationContext, CompensationResult } from "@accountability/core";
import { str } from "./http";
import { executeComposioTool } from "./composio-execute";
import type { CompensationPlan, Connector, ConnectorRuntime, InverseOutcome } from "./types";

/** Channel id from the compensation inputs or the original event/outcome. */
function channelOf(ctx: CompensationContext): string | null {
  const inputs = ctx.compensation.inputs ?? {};
  const original = (ctx.original?.inputs ?? {}) as Record<string, unknown>;
  const outcome = (ctx.original?.outcome ?? {}) as Record<string, unknown>;
  return str(
    inputs.channel ??
      inputs.channel_id ??
      original.channel ??
      original.channel_id ??
      outcome.channel ??
      outcome.channel_id,
  );
}

/** Reverse a post by deleting the exact message (channel + ts). */
function deleteMessagePlan(ctx: CompensationContext): InverseOutcome {
  const inputs = ctx.compensation.inputs ?? {};
  const original = (ctx.original?.inputs ?? {}) as Record<string, unknown>;
  const outcome = (ctx.original?.outcome ?? {}) as Record<string, unknown>;
  const channel = channelOf(ctx);
  // The ts is the only safe target: prefer the ts the post reported, then an
  // explicit ts on the inputs. Without it the connector will not guess.
  const ts = str(
    inputs.ts ??
      inputs.message_ts ??
      outcome.ts ??
      outcome.message_ts ??
      original.ts ??
      original.message_ts,
  );
  if (!channel || !ts) {
    return {
      decline: "Slack needs the channel and the message ts to delete a posted message.",
    };
  }
  return {
    summary: "slack.delete_message",
    destructive: true,
    request: {
      tool: "SLACK_DELETES_A_MESSAGE_FROM_A_CHAT",
      args: { channel, ts },
      outcome: { slack_deleted: ts, slack_channel: channel },
    },
  };
}

/** Post a notice to a channel as a forward compensation (announce the undo). */
function postMessagePlan(ctx: CompensationContext): InverseOutcome {
  const inputs = ctx.compensation.inputs ?? {};
  const original = (ctx.original?.inputs ?? {}) as Record<string, unknown>;
  const channel = channelOf(ctx);
  if (!channel) {
    return { decline: "Slack needs a channel to post a notice." };
  }
  const note = str(inputs.markdown_text ?? inputs.text ?? inputs.note ?? original.note);
  const text = note ?? "A previous action was undone. This notice records the reversal.";
  return {
    summary: "slack.post_message",
    destructive: true,
    request: {
      tool: "SLACK_CHAT_POST_MESSAGE",
      args: { channel, markdown_text: text },
      outcome: { slack_posted_to: channel },
    },
  };
}

export const slackConnector: Connector = {
  id: "slack",
  name: "Slack",
  category: "Communication",
  capabilities: ["compensates", "routes-approvals"],
  // No stored token: Composio holds and refreshes the Slack connection. The
  // connection row (saved at OAuth callback) is the only credential.
  credentialKeys: [],
  auth: {
    kind: "oauth2",
    composioApp: "slack",
    scopes: ["chat:write"],
  },
  actions: [
    {
      type: "delete_slack_message",
      compensable: true,
      destructive: true,
      inverse: deleteMessagePlan,
    },
    {
      type: "post_slack_message",
      compensable: true,
      destructive: true,
      inverse: postMessagePlan,
    },
  ],

  async perform(
    plan: CompensationPlan,
    _ctx: CompensationContext,
    runtime: ConnectorRuntime,
  ): Promise<CompensationResult> {
    const userId = runtime.composio?.userId;
    if (!userId) {
      return {
        executed: false,
        outcome: { reason: "Slack connection is unavailable (Composio not configured)." },
      };
    }
    const req = plan.request as {
      tool: string;
      args: Record<string, unknown>;
      outcome?: Record<string, unknown>;
    };
    const result = await executeComposioTool({
      userId,
      toolSlug: req.tool,
      args: req.args,
      fetchImpl: runtime.fetchImpl,
    });
    if (!result.ok) {
      return {
        executed: false,
        outcome: { reason: "Slack compensation did not execute.", ...(req.outcome ?? {}) },
        error: result.error,
      };
    }
    return { executed: true, outcome: { ...(req.outcome ?? {}), composio: req.tool } };
  },
};

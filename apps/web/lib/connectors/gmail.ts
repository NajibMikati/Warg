/**
 * GMAIL CONNECTOR - honest compensation for an irreversible action.
 *
 * A sent email cannot be unsent, so warg never claims it can. What it CAN do,
 * when you opt in, is the saga-correct compensation: send a follow-up
 * correction/retraction to the same recipient, recorded on the chain and linked
 * to the original. This connector owns one compensating action:
 *   - send_correction_email   the forward inverse of an email send.
 *
 * Email stays `irreversible` by default in the reversibility rules (we do not
 * presume every send is correctable). To make a send compensable, an account
 * sets a rule: send_email -> compensable, inverse send_correction_email. Then an
 * undo fires this correction. That keeps the default honest and the capability
 * explicit.
 *
 * Like the Sheets connector, it executes through Composio's tool API
 * (GMAIL_SEND_EMAIL) rather than a stored Google token (which expires hourly),
 * so it declares no credentialKeys - the connection itself is the credential.
 */

import type { CompensationContext, CompensationResult } from "@accountability/core";
import { str } from "./http";
import { executeComposioTool } from "./composio-execute";
import type { CompensationPlan, Connector, ConnectorRuntime, InverseOutcome } from "./types";

/** Build the correction email from the original send's inputs. */
function correctionPlan(ctx: CompensationContext): InverseOutcome {
  const inputs = ctx.compensation.inputs ?? {};
  const original = (ctx.original?.inputs ?? {}) as Record<string, unknown>;
  const recipient = str(
    inputs.recipient_email ??
      inputs.to ??
      inputs.recipient ??
      original.recipient_email ??
      original.to ??
      original.recipient,
  );
  if (!recipient) {
    return { decline: "Gmail needs the original recipient to send a correction." };
  }
  const originalSubject = str(inputs.subject ?? original.subject);
  const subject = originalSubject ? `Correction: ${originalSubject}` : "Correction to a previous message";
  // An explicit retraction line is allowed to be overridden by a captured note.
  const note = str(inputs.correction_body ?? inputs.note);
  const body =
    note ??
    "Please disregard our previous message. It was sent in error and is being retracted. We apologize for any confusion.";
  return {
    summary: "gmail.send_correction",
    destructive: true,
    request: {
      tool: "GMAIL_SEND_EMAIL",
      args: { recipient_email: recipient, subject, body, is_html: false },
      outcome: { gmail_correction_to: recipient },
    },
  };
}

export const gmailConnector: Connector = {
  id: "gmail",
  name: "Gmail",
  category: "Communication",
  capabilities: ["compensates"],
  // No stored token: Composio holds and refreshes the Google connection.
  credentialKeys: [],
  auth: {
    kind: "oauth2",
    composioApp: "gmail",
    scopes: ["https://www.googleapis.com/auth/gmail.send"],
  },
  actions: [
    {
      type: "send_correction_email",
      compensable: true,
      destructive: true,
      inverse: correctionPlan,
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
        outcome: { reason: "Gmail connection is unavailable (Composio not configured)." },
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
        outcome: { reason: "Gmail correction did not send.", ...(req.outcome ?? {}) },
        error: result.error,
      };
    }
    return { executed: true, outcome: { ...(req.outcome ?? {}), composio: req.tool } };
  },
};

/**
 * SLACK TEST MESSAGE — /api/slack/test
 *
 * POST { account_id? } → posts a sample approval card to the configured
 * channel so the operator can confirm the bot token and channel id work
 * before a real hold ever fires. Admin-gated like every console write.
 * Returns Slack's verdict (ok / error name), never the token.
 */

import { NextResponse } from "next/server";
import { checkSecret } from "@/lib/auth";
import { getSlackConfig, postApprovalCard } from "@/lib/notify-slack";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<NextResponse> {
  if (!checkSecret(request).ok) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  let accountSlug = "default";
  try {
    const body = (await request.json()) as { account_id?: string };
    if (body?.account_id) accountSlug = body.account_id;
  } catch {
    /* empty body is fine */
  }

  const cfg = await getSlackConfig(accountSlug);
  if (!cfg) {
    return NextResponse.json(
      { ok: false, error: "not_configured", message: "Save the Slack connector first." },
      { status: 400 },
    );
  }

  const res = await postApprovalCard(cfg, {
    id: "evt_sample_0000",
    agent_id: "sample-agent",
    action_type: "tool_call",
    tool_name: "issue_refund",
    inputs: { amount_usd: 4200, customer: "cus_sample" },
    rule: { field: "amount_usd", operator: ">", threshold: 4000, observed: 4200 },
  });

  return NextResponse.json(
    res.ok
      ? { ok: true, status: res.status }
      : { ok: false, status: res.status, error: res.error ?? "slack_error" },
    { status: res.ok ? 200 : 502 },
  );
}

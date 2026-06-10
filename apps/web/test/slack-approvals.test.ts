/**
 * Phase 3: Slack approvals.
 *
 *   - Signature verification: valid passes, a tampered body fails, a stale
 *     timestamp (outside the 5 minute replay window) fails.
 *   - The interactions route is idempotent: two Approve posts for the same
 *     pending event record exactly ONE approval_decision event and ONE grant.
 *   - Deny arms nothing.
 *   - Approver identity (approved_via: "slack" + slack user id/name) lands in
 *     the decision event metadata.
 *   - notifyPendingApproval is fire-and-forget: a Slack API that throws never
 *     fails the ingest path that triggered it.
 *
 * Runs against the dev file store in a temp directory; fetch is stubbed so
 * slack.com is never touched.
 */

import { describe, it, expect, beforeAll, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createHmac } from "node:crypto";
import type { SealedEvent } from "@accountability/core";
import type { EventStore } from "../lib/store";

const ACCOUNT = "default";
const SIGNING_SECRET = "test-signing-secret-0123";
const BOT_TOKEN = "xoxb-test-token-0123456789";
const CHANNEL = "C0TESTCHAN";

let store: EventStore;
let slackLib: typeof import("../lib/notify-slack");
let interactions: typeof import("../app/api/slack/interactions/route");
let connectorsRoute: typeof import("../app/api/connectors/route");
let eventsRoute: typeof import("../app/api/events/route");

/** Every stubbed Slack Web API call: [method, body]. */
const slackCalls: { url: string; body: Record<string, unknown> }[] = [];
/** When true, the stubbed Slack API throws (network down). */
let slackDown = false;

beforeAll(async () => {
  process.chdir(mkdtempSync(path.join(tmpdir(), "warg-slack-")));
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.SUPABASE_ANON_KEY;
  delete process.env.INGEST_SECRET;
  process.env.APP_ENCRYPTION_KEY = "slack-approvals-test-key";

  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: unknown, init?: { body?: unknown }) => {
      const u = String(url);
      if (u.startsWith("https://slack.com/")) {
        if (slackDown) throw new Error("ECONNREFUSED slack.com");
        slackCalls.push({ url: u, body: JSON.parse(String(init?.body ?? "{}")) });
        return new Response(JSON.stringify({ ok: true, ts: "1700000000.000100" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      throw new Error(`unexpected fetch in test: ${u}`);
    }),
  );

  store = (await import("../lib/store")).getStore();
  store.touchApiKey = async () => {};
  slackLib = await import("../lib/notify-slack");
  interactions = await import("../app/api/slack/interactions/route");
  connectorsRoute = await import("../app/api/connectors/route");
  eventsRoute = await import("../app/api/events/route");

  // Save the Slack connector through the real API (encrypted blob, channel hint).
  const res = await connectorsRoute.POST(
    new Request("http://localhost/api/connectors", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        account_id: ACCOUNT,
        provider: "slack",
        slack: { bot_token: BOT_TOKEN, signing_secret: SIGNING_SECRET, channel_id: CHANNEL },
      }),
    }),
  );
  expect(res.status).toBe(201);
  const saved = (await res.json()) as { connector: { key_hint: string } };
  // Hint is the channel id, never secret material.
  expect(saved.connector.key_hint).toBe(CHANNEL);
});

/* ── helpers ────────────────────────────────────────────────────────────────*/

let seq = 0;
async function seedPending(): Promise<SealedEvent> {
  seq += 1;
  const e: SealedEvent = {
    id: `pend-${seq}-${crypto.randomUUID()}`,
    timestamp: new Date().toISOString(),
    agent_id: "support-agent",
    session_id: `slack-sess-${seq}`,
    action_type: "issue_refund",
    tool_name: "issue_refund",
    inputs: { amount_usd: 4200 + seq },
    reasoning: null,
    authority: "account:default",
    outcome: {
      held_for_approval: true,
      policy: { field: "amount_usd", operator: ">", threshold: 4000, observed: 4200 + seq },
    },
    status: "pending",
    metadata: { account_id: ACCOUNT },
    prev_hash: null,
    hash: `seed-hash-slack-${seq}`,
  };
  const res = await store.appendBatch(e.session_id, null, [e]);
  expect(res.status).toBe("ok");
  return e;
}

function interactionBody(
  pendingId: string,
  action: "warg_approve" | "warg_deny",
): string {
  const payload = {
    type: "block_actions",
    user: { id: "U0APPROVER", username: "casey", name: "Casey" },
    channel: { id: CHANNEL },
    message: { ts: "1700000000.000100" },
    actions: [{ action_id: action, value: pendingId }],
  };
  return `payload=${encodeURIComponent(JSON.stringify(payload))}`;
}

function sign(body: string, ts = Math.floor(Date.now() / 1000)): Record<string, string> {
  const sig = `v0=${createHmac("sha256", SIGNING_SECRET).update(`v0:${ts}:${body}`).digest("hex")}`;
  return {
    "content-type": "application/x-www-form-urlencoded",
    "x-slack-request-timestamp": String(ts),
    "x-slack-signature": sig,
  };
}

function postInteraction(body: string, headers: Record<string, string>): Promise<Response> {
  return interactions.POST(
    new Request("http://localhost/api/slack/interactions", { method: "POST", headers, body }),
  );
}

async function decisionsFor(pendingId: string): Promise<SealedEvent[]> {
  const { events } = await store.query({
    account_id: ACCOUNT,
    action_type: "approval_decision",
    limit: 500,
    offset: 0,
  });
  return events.filter(
    (e) => (e.metadata as { pending_event_id?: string })?.pending_event_id === pendingId,
  ) as SealedEvent[];
}

/* ── Signature verification ─────────────────────────────────────────────────*/

describe("slack signature verification", () => {
  const body = "payload=%7B%7D";

  it("accepts a valid v0 signature", () => {
    const ts = String(Math.floor(Date.now() / 1000));
    const sig = `v0=${createHmac("sha256", SIGNING_SECRET).update(`v0:${ts}:${body}`).digest("hex")}`;
    expect(
      slackLib.verifySlackSignature({
        signingSecret: SIGNING_SECRET,
        timestamp: ts,
        signature: sig,
        rawBody: body,
      }),
    ).toBe(true);
  });

  it("rejects a tampered body", () => {
    const ts = String(Math.floor(Date.now() / 1000));
    const sig = `v0=${createHmac("sha256", SIGNING_SECRET).update(`v0:${ts}:${body}`).digest("hex")}`;
    expect(
      slackLib.verifySlackSignature({
        signingSecret: SIGNING_SECRET,
        timestamp: ts,
        signature: sig,
        rawBody: `${body}&tampered=1`,
      }),
    ).toBe(false);
  });

  it("rejects a stale timestamp outside the 5 minute replay window", () => {
    const ts = String(Math.floor(Date.now() / 1000) - 301);
    const sig = `v0=${createHmac("sha256", SIGNING_SECRET).update(`v0:${ts}:${body}`).digest("hex")}`;
    expect(
      slackLib.verifySlackSignature({
        signingSecret: SIGNING_SECRET,
        timestamp: ts,
        signature: sig,
        rawBody: body,
      }),
    ).toBe(false);
  });

  it("the route rejects tampered and stale interactions without recording anything", async () => {
    const pending = await seedPending();
    const body = interactionBody(pending.id, "warg_approve");

    // Tampered: headers signed for a DIFFERENT body.
    const tampered = await postInteraction(body, sign(`${body}&x=1`));
    expect(tampered.status).toBe(401);

    // Stale: correctly signed but outside the replay window.
    const stale = await postInteraction(body, sign(body, Math.floor(Date.now() / 1000) - 400));
    expect(stale.status).toBe(401);

    expect(await decisionsFor(pending.id)).toHaveLength(0);
    expect(await store.getApprovalGrant(pending.id)).toBeNull();
  });
});

/* ── Deciding from Slack ────────────────────────────────────────────────────*/

describe("slack interactions decide through the shared path", () => {
  it("approve records ONE decision + ONE grant even when posted twice (double click)", async () => {
    const pending = await seedPending();
    const body = interactionBody(pending.id, "warg_approve");

    const first = await postInteraction(body, sign(body));
    expect(first.status).toBe(200);
    const second = await postInteraction(body, sign(body));
    expect(second.status).toBe(200);

    const decisions = await decisionsFor(pending.id);
    expect(decisions).toHaveLength(1);
    expect(decisions[0]!.status).toBe("completed");

    const grant = await store.getApprovalGrant(pending.id);
    expect(grant).not.toBeNull();
    expect(grant!.status).toBe("armed");

    // Both interactions converge the card to the decided state.
    const updates = slackCalls.filter((c) => c.url.endsWith("chat.update"));
    expect(updates.length).toBeGreaterThanOrEqual(2);
    const lastUpdate = updates[updates.length - 1]!;
    expect(JSON.stringify(lastUpdate.body.blocks)).toContain("Approved by casey");
  });

  it("records approver identity (approved_via slack + user id/name) in the decision metadata", async () => {
    const pending = await seedPending();
    const body = interactionBody(pending.id, "warg_approve");
    await postInteraction(body, sign(body));

    const [decision] = await decisionsFor(pending.id);
    const meta = decision!.metadata as {
      approved_via?: string;
      decided_by?: string;
      approver?: { slack_user_id?: string; slack_user_name?: string };
    };
    expect(meta.approved_via).toBe("slack");
    expect(meta.decided_by).toBe("slack:casey");
    expect(meta.approver).toEqual({ slack_user_id: "U0APPROVER", slack_user_name: "casey" });
  });

  it("deny records the decision and arms nothing", async () => {
    const pending = await seedPending();
    const body = interactionBody(pending.id, "warg_deny");

    const res = await postInteraction(body, sign(body));
    expect(res.status).toBe(200);

    const decisions = await decisionsFor(pending.id);
    expect(decisions).toHaveLength(1);
    expect(decisions[0]!.status).toBe("blocked");
    expect(
      (decisions[0]!.metadata as { decision?: string }).decision,
    ).toBe("denied");
    expect(await store.getApprovalGrant(pending.id)).toBeNull();

    const update = slackCalls
      .filter((c) => c.url.endsWith("chat.update"))
      .map((c) => JSON.stringify(c.body.blocks))
      .pop();
    expect(update).toContain("Denied by casey");
  });
});

/* ── Fire-and-forget notify ─────────────────────────────────────────────────*/

describe("notify is fire-and-forget", () => {
  it("a pending SDK ingest posts the approval card", async () => {
    const before = slackCalls.filter((c) => c.url.endsWith("chat.postMessage")).length;
    const pending = {
      id: `ingest-${crypto.randomUUID()}`,
      timestamp: new Date().toISOString(),
      agent_id: "sdk-agent",
      session_id: `sdk-sess-${crypto.randomUUID()}`,
      action_type: "issue_refund",
      tool_name: "issue_refund",
      inputs: { amount_usd: 9000 },
      reasoning: null,
      authority: "user:demo",
      outcome: { held_for_approval: true },
      status: "pending",
      metadata: {},
      prev_hash: null,
      hash: "",
    };
    const { computeHash } = await import("@accountability/core");
    pending.hash = await computeHash(pending as never, null);

    const res = await eventsRoute.POST(
      new Request("http://localhost/api/events", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(pending),
      }),
    );
    expect(res.status).toBe(201);

    // The card goes out asynchronously; wait for the stub to see it.
    const deadline = Date.now() + 2000;
    let posts = slackCalls.filter((c) => c.url.endsWith("chat.postMessage"));
    while (posts.length <= before && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 25));
      posts = slackCalls.filter((c) => c.url.endsWith("chat.postMessage"));
    }
    expect(posts.length).toBeGreaterThan(before);
    const card = posts[posts.length - 1]!;
    expect(card.body.channel).toBe(CHANNEL);
    const blocks = JSON.stringify(card.body.blocks);
    expect(blocks).toContain(pending.id);
    expect(blocks).toContain("amount_usd: 9000");
  });

  it("a down Slack API never fails the request path", async () => {
    slackDown = true;
    try {
      const pending = {
        id: `ingest-${crypto.randomUUID()}`,
        timestamp: new Date().toISOString(),
        agent_id: "sdk-agent",
        session_id: `sdk-sess-${crypto.randomUUID()}`,
        action_type: "issue_refund",
        tool_name: "issue_refund",
        inputs: { amount_usd: 9001 },
        reasoning: null,
        authority: "user:demo",
        outcome: { held_for_approval: true },
        status: "pending",
        metadata: {},
        prev_hash: null,
        hash: "",
      };
      const { computeHash } = await import("@accountability/core");
      pending.hash = await computeHash(pending as never, null);

      const res = await eventsRoute.POST(
        new Request("http://localhost/api/events", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(pending),
        }),
      );
      // Ingest succeeds even though every Slack call threw.
      expect(res.status).toBe(201);

      // And the direct helper resolves quietly too.
      await expect(
        (async () => {
          slackLib.notifyPendingApproval(ACCOUNT, {
            id: "x",
            agent_id: "a",
            action_type: "t",
            tool_name: "t",
            inputs: {},
          });
        })(),
      ).resolves.toBeUndefined();
      // Give the swallowed rejection a tick to surface if it were going to.
      await new Promise((r) => setTimeout(r, 50));
    } finally {
      slackDown = false;
    }
  });
});

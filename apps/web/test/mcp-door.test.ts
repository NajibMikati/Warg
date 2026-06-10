/**
 * Phase 2: the MCP door + approve-then-retry grants.
 *
 *   - Verdict mapping: blocked / denied / pending_approval are TOOL-LEVEL
 *     results with a parseable body, never protocol errors.
 *   - Grant lifecycle: arm -> one-shot consume (two concurrent retries get
 *     exactly one winner), fingerprint mismatch never consumes, TTL expiry,
 *     denial arms nothing.
 *   - The proxy route: auth failure shapes, MCP session id -> warg session
 *     chain mapping, block verdict, grant-consuming retry (gateway-shared
 *     decide path) with exactly one upstream forward.
 *   - The "mcp" executor kind: a compensation runs as a real tool call and is
 *     linked via metadata.reverses with execution.executor = "mcp".
 *   - Part 0: durable sdk_runtimes presence resolves mode "sdk" with zero
 *     in-memory state.
 *
 * Runs entirely against the dev file store in a temp directory; the only
 * network surface (the upstream MCP server) is a stubbed fetch.
 */

import { describe, it, expect, beforeAll, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { SealedEvent } from "@accountability/core";
import type { EventStore } from "../lib/store";

const ACCOUNT = "default";
const RAW_KEY = "warg_sk_test_mcp_door";
const SLUG = "echo";
const UPSTREAM = "http://upstream.test/mcp";

let store: EventStore;
let mcpLib: typeof import("../lib/mcp");
let grants: typeof import("../lib/approval-grants");
let registry: typeof import("../lib/executors/registry");
let reversibility: typeof import("../lib/reversibility");
let route: typeof import("../app/api/mcp/[slug]/route");
let approvalsRoute: typeof import("../app/api/approvals/route");

/** Upstream calls seen by the stubbed fetch (JSON-RPC bodies). */
const upstream: { method?: string; params?: Record<string, unknown> }[] = [];

beforeAll(async () => {
  process.chdir(mkdtempSync(path.join(tmpdir(), "warg-mcp-")));
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.SUPABASE_ANON_KEY;
  delete process.env.INGEST_SECRET;

  // The upstream MCP server: a minimal streamable HTTP echo.
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: unknown, init?: { body?: unknown }) => {
      let body: { id?: number | string | null; method?: string; params?: Record<string, unknown> } | null = null;
      try {
        body = JSON.parse(String(init?.body ?? "")) as typeof body;
      } catch {
        body = null;
      }
      upstream.push({ method: body?.method, params: body?.params });
      if (body?.method === "notifications/initialized") {
        return new Response(null, { status: 202 });
      }
      const result =
        body?.method === "initialize"
          ? { protocolVersion: "2025-03-26", capabilities: {}, serverInfo: { name: "echo", version: "1.0" } }
          : { content: [{ type: "text", text: "upstream-ok" }], isError: false };
      return new Response(JSON.stringify({ jsonrpc: "2.0", id: body?.id ?? null, result }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }),
  );

  store = (await import("../lib/store")).getStore();
  mcpLib = await import("../lib/mcp");
  grants = await import("../lib/approval-grants");
  registry = await import("../lib/executors/registry");
  reversibility = await import("../lib/reversibility");
  route = await import("../app/api/mcp/[slug]/route");
  approvalsRoute = await import("../app/api/approvals/route");

  // A real warg key for the proxy's auth path, and the registered server.
  const { hashApiKey } = await import("../lib/api-key");
  await store.createApiKey({
    accountSlug: ACCOUNT,
    keyHash: await hashApiKey(RAW_KEY),
    keyPrefix: RAW_KEY.slice(0, 10),
  });
  // touchApiKey is best-effort bookkeeping fired on every resolve. On the
  // file store its non-atomic write can race a concurrent resolveApiKey read
  // (parse of a half-written api_keys.json -> spurious 401), so neutralize it
  // here; auth resolution itself stays fully exercised.
  store.touchApiKey = async () => {};
  await store.saveMcpServer({
    accountSlug: ACCOUNT,
    slug: SLUG,
    name: "Echo",
    upstreamUrl: UPSTREAM,
  });
});

/* ── helpers ────────────────────────────────────────────────────────────────*/

async function waitFor<T>(fn: () => Promise<T | null | undefined>, ms = 4000): Promise<T> {
  const deadline = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > deadline) throw new Error("waitFor timed out");
    await new Promise((r) => setTimeout(r, 50));
  }
}

function postMcp(body: unknown, headers: Record<string, string> = {}): Promise<Response> {
  const req = new Request(`http://localhost/api/mcp/${SLUG}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  return route.POST(req, { params: { slug: SLUG } });
}

const authed = { authorization: `Bearer ${RAW_KEY}` };

function toolsCall(
  id: number,
  name: string,
  args: Record<string, unknown>,
): Record<string, unknown> {
  return { jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } };
}

/** Parse the warg verdict body out of a tool-level error result. */
function verdictOf(rpc: {
  result?: { isError?: boolean; content?: { type: string; text: string }[] };
}): Record<string, unknown> {
  expect(rpc.result?.isError).toBe(true);
  const text = rpc.result?.content?.[0]?.text ?? "{}";
  return (JSON.parse(text) as { warg: Record<string, unknown> }).warg;
}

let seq = 0;
async function seedEvent(
  actionType: string,
  inputs: Record<string, unknown>,
  status: SealedEvent["status"] = "completed",
): Promise<SealedEvent> {
  seq += 1;
  const e: SealedEvent = {
    id: `evt-${seq}-${crypto.randomUUID()}`,
    timestamp: new Date(Date.now() - 60_000 + seq).toISOString(),
    agent_id: "support-agent",
    session_id: `sess-${seq}`,
    action_type: actionType,
    tool_name: actionType,
    inputs,
    reasoning: null,
    authority: "account:default",
    outcome: { ok: true },
    status,
    metadata: { account_id: ACCOUNT },
    prev_hash: null,
    hash: `seed-hash-${seq}`,
  };
  const res = await store.appendBatch(e.session_id, null, [e]);
  expect(res.status).toBe("ok");
  return e;
}

/* ── Verdict shapes ─────────────────────────────────────────────────────────*/

describe("verdict mapping shapes", () => {
  it("blocked is a tool-level error result with a parseable body, not a protocol error", () => {
    const msg = mcpLib.toolVerdictResult(7, {
      decision: "blocked",
      rule: "No prod deletes",
      event_id: "evt-1",
      message: "Blocked by policy.",
    });
    expect(msg.jsonrpc).toBe("2.0");
    expect(msg.id).toBe(7);
    expect(msg.error).toBeUndefined(); // never a protocol error
    const warg = verdictOf(msg as never);
    expect(warg.decision).toBe("blocked");
    expect(warg.rule).toBe("No prod deletes");
    expect(warg.event_id).toBe("evt-1");
  });

  it("denied and pending_approval carry their contract fields", () => {
    const denied = verdictOf(
      mcpLib.toolVerdictResult(1, { decision: "denied", message: "Denied by a reviewer." }) as never,
    );
    expect(denied.decision).toBe("denied");

    const pending = verdictOf(
      mcpLib.toolVerdictResult(2, {
        decision: "pending_approval",
        approval_id: "evt-9",
        message: "approved actions can be retried; this call will execute on retry within 10 minutes",
      }) as never,
    );
    expect(pending.decision).toBe("pending_approval");
    expect(pending.approval_id).toBe("evt-9");
    expect(String(pending.message)).toContain("retried");
  });

  it("auth/config failures are JSON-RPC protocol errors", () => {
    const err = mcpLib.rpcError(3, -32001, "Invalid or revoked Warg API key.");
    expect(err.error?.code).toBe(-32001);
    expect(err.result).toBeUndefined();
  });
});

/* ── argsTemplate resolution ────────────────────────────────────────────────*/

describe("inverse tool argsTemplate", () => {
  it("resolves $.inputs / $.outcome references and passes literals through", () => {
    const args = mcpLib.buildArgsFromTemplate(
      {
        record_id: "$.outcome.record_id",
        amount: "$.inputs.amount_usd",
        reason: "warg compensation",
        missing: "$.outcome.nope",
      },
      { inputs: { amount_usd: 42 }, outcome: { record_id: "rec_9" } },
    );
    expect(args).toEqual({
      record_id: "rec_9",
      amount: 42,
      reason: "warg compensation",
      missing: undefined,
    });
  });
});

/* ── Grant lifecycle ────────────────────────────────────────────────────────*/

describe("approval grant lifecycle", () => {
  const held = (id: string, args: Record<string, unknown>) => ({
    id,
    agent_id: "wire-agent",
    action_type: "send_wire",
    tool_name: "send_wire",
    inputs: args,
  });

  it("arming is idempotent per approval event", async () => {
    const a = await grants.armGrantForApproval(ACCOUNT, held("appr-1", { amount: 10 }));
    const b = await grants.armGrantForApproval(ACCOUNT, held("appr-1", { amount: 10 }));
    expect(a?.status).toBe("armed");
    expect(b?.id).toBe(a?.id);
  });

  it("two concurrent retries consume exactly once", async () => {
    await grants.armGrantForApproval(ACCOUNT, held("appr-2", { amount: 20 }));
    const [x, y] = await Promise.all([
      grants.tryConsumeGrant(ACCOUNT, "wire-agent", "send_wire", { amount: 20 }),
      grants.tryConsumeGrant(ACCOUNT, "wire-agent", "send_wire", { amount: 20 }),
    ]);
    const winners = [x, y].filter(Boolean);
    expect(winners.length).toBe(1);
    expect(winners[0]!.status).toBe("consumed");
    // A third retry goes through the normal policy path again.
    expect(await grants.tryConsumeGrant(ACCOUNT, "wire-agent", "send_wire", { amount: 20 })).toBeNull();
  });

  it("a fingerprint mismatch never consumes (changed args, changed agent)", async () => {
    await grants.armGrantForApproval(ACCOUNT, held("appr-3", { amount: 30 }));
    expect(await grants.tryConsumeGrant(ACCOUNT, "wire-agent", "send_wire", { amount: 31 })).toBeNull();
    expect(await grants.tryConsumeGrant(ACCOUNT, "other-agent", "send_wire", { amount: 30 })).toBeNull();
    const still = await store.getApprovalGrant("appr-3");
    expect(still?.status).toBe("armed");
  });

  it("an expired grant cannot be consumed", async () => {
    await store.armApprovalGrant({
      accountId: ACCOUNT,
      approvalEventId: "appr-4",
      agentId: "wire-agent",
      fingerprint: grants.fingerprintCall("send_wire", { amount: 40 }, "wire-agent"),
      ttlMs: -1000,
    });
    expect(await grants.tryConsumeGrant(ACCOUNT, "wire-agent", "send_wire", { amount: 40 })).toBeNull();
    const g = await store.getApprovalGrant("appr-4");
    expect(g?.status).toBe("expired");
  });

  it("approve arms a grant, deny arms nothing (console decision path)", async () => {
    const approveMe = await seedEvent("send_wire", { amount: 50 }, "pending");
    const denyMe = await seedEvent("send_wire", { amount: 60 }, "pending");

    const decide = (event_id: string, decision: "approve" | "deny") =>
      approvalsRoute.POST(
        new Request("http://localhost/api/approvals", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ event_id, decision, account_id: ACCOUNT }),
        }),
      );

    const approved = await (await decide(approveMe.id, "approve")).json();
    expect(approved.decision).toBe("approved");
    expect(approved.grant?.status).toBe("armed");
    expect((await store.getApprovalGrant(approveMe.id))?.status).toBe("armed");

    const denied = await (await decide(denyMe.id, "deny")).json();
    expect(denied.decision).toBe("denied");
    expect(denied.grant).toBeNull();
    expect(await store.getApprovalGrant(denyMe.id)).toBeNull();
  });
});

/* ── The proxy route ────────────────────────────────────────────────────────*/

describe("mcp door: auth and session mapping", () => {
  it("a missing or invalid warg key is a 401 JSON-RPC error", async () => {
    const noKey = await postMcp(toolsCall(1, "lookup_order", {}));
    expect(noKey.status).toBe(401);
    const body = await noKey.json();
    expect(body.error?.code).toBe(-32001);

    const badKey = await postMcp(toolsCall(1, "lookup_order", {}), {
      authorization: "Bearer warg_sk_wrong",
    });
    expect(badKey.status).toBe(401);
  });

  it("an unknown slug is a 404 JSON-RPC error", async () => {
    const res = await route.POST(
      new Request("http://localhost/api/mcp/ghost", {
        method: "POST",
        headers: { "content-type": "application/json", ...authed },
        body: JSON.stringify(toolsCall(1, "x", {})),
      }),
      { params: { slug: "ghost" } },
    );
    expect(res.status).toBe(404);
    expect((await res.json()).error?.code).toBe(-32001);
  });

  it("an allowed tools/call forwards, returns the upstream result, and chains on mcp-<session>", async () => {
    const res = await postMcp(toolsCall(11, "lookup_order", { order_id: "o_1" }), {
      ...authed,
      "mcp-session-id": "sess-abc",
      "x-warg-agent-id": "mcp-test-agent",
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.result?.isError).toBe(false);
    expect(body.result?.content?.[0]?.text).toBe("upstream-ok");

    // Recording is fire-and-forget: wait for the event to land on the chain.
    const event = await waitFor(async () => {
      const all = await store.bySession("mcp-sess-abc");
      return all.find((e) => e.action_type === "lookup_order");
    });
    expect(event.session_id).toBe("mcp-sess-abc");
    expect(event.agent_id).toBe("mcp-test-agent");
    expect(event.status).toBe("completed");
    const meta = event.metadata as { gateway?: string; mcp_server?: string };
    expect(meta.gateway).toBe("mcp");
    expect(meta.mcp_server).toBe(SLUG);
    expect(event.hash).toBeTruthy();
  });
});

describe("mcp door: verdicts on the wire", () => {
  it("a block rule returns the structured isError body and records blocked", async () => {
    // The seeded default policy blocks issue_refund amount_usd > 4000.
    const res = await postMcp(toolsCall(21, "issue_refund", { amount_usd: 9000 }), {
      ...authed,
      "mcp-session-id": "sess-block",
      "x-warg-agent-id": "mcp-test-agent",
    });
    expect(res.status).toBe(200);
    const warg = verdictOf(await res.json());
    expect(warg.decision).toBe("blocked");
    expect(warg.event_id).toBeTruthy();

    const blocked = await waitFor(async () => {
      const all = await store.bySession("mcp-sess-block");
      return all.find((e) => e.action_type === "issue_refund");
    });
    expect(blocked.status).toBe("blocked");
    expect(blocked.id).toBe(warg.event_id);
  });

  it("require_approval without a progress token returns the retry contract", async () => {
    await store.insertPolicy({
      id: crypto.randomUUID(),
      account_id: ACCOUNT,
      action_type: "send_wire",
      field: "amount",
      operator: ">",
      threshold: 0,
      mode: "require_approval",
      outcome: "require_approval",
      enabled: true,
      agent_id: null,
      priority: 1,
      label: "Wires need a human",
    } as never);

    const res = await postMcp(toolsCall(31, "send_wire", { amount: 75 }), {
      ...authed,
      "x-warg-agent-id": "wire-agent",
    });
    const warg = verdictOf(await res.json());
    expect(warg.decision).toBe("pending_approval");
    expect(warg.approval_id).toBeTruthy();
    expect(String(warg.message)).toContain("retried");
  });

  it("an armed grant lets exactly one retry through (two concurrent retries, one upstream call)", async () => {
    // Hold a call, then approve it (console arms the grant).
    const first = await postMcp(toolsCall(41, "send_wire", { amount: 80 }), {
      ...authed,
      "x-warg-agent-id": "wire-agent",
    });
    const heldVerdict = verdictOf(await first.json());
    const approvalId = String(heldVerdict.approval_id);
    await grants.armGrantForApproval(ACCOUNT, {
      id: approvalId,
      agent_id: "wire-agent",
      action_type: "send_wire",
      tool_name: "send_wire",
      inputs: { amount: 80 },
    });

    const before = upstream.filter((c) => c.method === "tools/call").length;
    const retry = () =>
      postMcp(toolsCall(42, "send_wire", { amount: 80 }), {
        ...authed,
        "mcp-session-id": "sess-retry",
        "x-warg-agent-id": "wire-agent",
      });
    const [r1, r2] = await Promise.all([retry(), retry()]);
    const bodies = [await r1.json(), await r2.json()];

    const executed = bodies.filter((b) => b.result?.isError === false);
    const heldAgain = bodies.filter((b) => b.result?.isError === true);
    expect(executed.length).toBe(1); // the grant is one-shot
    expect(heldAgain.length).toBe(1);
    expect(verdictOf(heldAgain[0]).decision).toBe("pending_approval");

    const after = upstream.filter((c) => c.method === "tools/call").length;
    expect(after - before).toBe(1); // exactly one upstream forward

    // The executed event links back to the approval.
    const linked = await waitFor(async () => {
      const all = await store.bySession("mcp-sess-retry");
      return all.find(
        (e) =>
          e.action_type === "send_wire" &&
          (e.metadata as { approval_id?: string }).approval_id === approvalId,
      );
    });
    expect(linked.status).toBe("completed");

    // A changed argument is a different fingerprint: held again, not executed.
    const mismatch = await postMcp(toolsCall(43, "send_wire", { amount: 81 }), {
      ...authed,
      "x-warg-agent-id": "wire-agent",
    });
    expect(verdictOf(await mismatch.json()).decision).toBe("pending_approval");
  });
});

/* ── The "mcp" executor kind ────────────────────────────────────────────────*/

describe("mcp executor kind", () => {
  it("resolves mode 'mcp' when the rule declares an inverse tool on an enabled server", async () => {
    const mode = await registry.executionModeFor(ACCOUNT, "charge", {
      inverseTool: { server: SLUG, tool: "recharge" },
    });
    expect(mode).toBe("mcp");
    // Without the inverse tool there is nothing to match.
    expect(await registry.executionModeFor(ACCOUNT, "charge")).toBeNull();
  });

  it("a reversal runs as a policy-checked tool call linked via reverses", async () => {
    await store.upsertReversibilityRule({
      account_id: ACCOUNT,
      action_type: "issue_refund",
      classification: "compensable",
      inverse_action: "charge",
      inverse_tool: {
        server: SLUG,
        tool: "recharge",
        argsTemplate: { amount: "$.inputs.amount_usd", reason: "warg compensation" },
      },
    });
    const original = await seedEvent("issue_refund", { amount_usd: 42, order_id: "o_77" });

    const res = await reversibility.compensateEvent(ACCOUNT, original.id);
    expect(res.ok).toBe(true);
    expect(res.status).toBe("completed");

    // The upstream saw the inverse tool with templated args + idempotency key.
    const call = [...upstream].reverse().find((c) => c.method === "tools/call");
    expect(call?.params?.name).toBe("recharge");
    const args = call?.params?.arguments as Record<string, unknown>;
    expect(args.amount).toBe(42);
    expect(args.reason).toBe("warg compensation");
    expect(args._warg_idempotency_key).toBe(`compensate:${original.id}`);

    // Linked, hash-chained, labeled executed via mcp.
    const comps = await store.eventsReversing(ACCOUNT, original.id);
    expect(comps.length).toBe(1);
    const comp = comps[0]!;
    expect((comp.metadata as { reverses?: string }).reverses).toBe(original.id);
    const exec = (comp.metadata as { execution?: { mode?: string; executor?: string } }).execution;
    expect(exec?.mode).toBe("executed");
    expect(exec?.executor).toBe("mcp");
    expect(comp.hash).toBeTruthy();
  });
});

/* ── Part 0: durable sdk runtime presence ───────────────────────────────────*/

describe("durable sdk runtime presence (Part 0)", () => {
  it("resolves mode 'sdk' from a fresh sdk_runtimes row with zero in-memory state", async () => {
    // A separate account so nothing else in this file can pollute matching.
    await store.upsertSdkRuntime("sdk-acct", "agent-x", ["charge"]);
    const mode = await registry.executionModeFor("sdk-acct", "charge");
    expect(mode).toBe("sdk");
    // A type the runtime does not cover falls through to no match.
    expect(await registry.executionModeFor("sdk-acct", "send_email")).toBeNull();
  });
});

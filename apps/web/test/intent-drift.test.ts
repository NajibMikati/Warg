/**
 * INTENT DRIFT (Phase 7) contract:
 *
 *   • LAZINESS: scoreDrift is NEVER called unless an ENABLED rule references the
 *     intent_drift field (the latency/cost guarantee).
 *   • A high-drift action + a drift rule → require_approval, and the trace carries
 *     the score + reason.
 *   • A judge timeout/error → scoreDrift returns null → the intent_drift condition
 *     does NOT match → the action is NOT blocked (fail-open).
 *   • Absent session intent → the condition never matches (action proceeds).
 *   • Intent resolution order: header beats SDK option beats derivation.
 *   • Cache: two evaluations of the same (session, action) call the judge once.
 *
 * No Supabase env → the dev LocalFileStore is used, scoped to a temp dir.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { INTENT_DRIFT_FIELD, type Policy } from "@accountability/core";

let shared: typeof import("../lib/gateway-shared");
let intentDrift: typeof import("../lib/intent-drift");
let getStore: typeof import("../lib/store").getStore;

const cwd = process.cwd();
const ACCOUNT = "acct-drift";

beforeAll(async () => {
  process.chdir(mkdtempSync(path.join(tmpdir(), "warg-drift-")));
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.SUPABASE_ANON_KEY;

  shared = await import("../lib/gateway-shared");
  intentDrift = await import("../lib/intent-drift");
  getStore = (await import("../lib/store")).getStore;
});

afterAll(() => {
  process.chdir(cwd);
});

beforeEach(() => {
  vi.restoreAllMocks();
  intentDrift.__clearDriftCacheForTests();
});

const driftRule: Policy = {
  id: "rule-drift",
  account_id: ACCOUNT,
  action_type: "*",
  field: INTENT_DRIFT_FIELD,
  operator: ">",
  threshold: 0.7,
  mode: "require_approval",
  outcome: "require_approval",
  label: "Hold actions that drift from the session goal",
};

const amountRule: Policy = {
  id: "rule-amount",
  account_id: ACCOUNT,
  action_type: "issue_refund",
  field: "amount_usd",
  operator: ">",
  threshold: 1_000_000,
  mode: "block",
  label: "Block huge refunds",
};

const refund = [{ name: "issue_refund", inputs: { amount_usd: 20 } }];

describe("laziness — the cost/latency guarantee", () => {
  it("never calls scoreDrift (or resolves intent) when no enabled rule uses intent_drift", async () => {
    const score = vi.spyOn(intentDrift, "scoreDrift");
    const resolve = vi.spyOn(intentDrift, "resolveSessionIntent");
    const r = await shared.resolveDecision(ACCOUNT, "agent-a", refund, [amountRule], {
      sessionId: "sess-lazy",
    });
    expect(score).not.toHaveBeenCalled();
    expect(resolve).not.toHaveBeenCalled();
    expect(r.decision.decision).toBe("allow");
    expect(r.trace.drift).toBeUndefined();
  });
});

describe("drift rule enabled", () => {
  it("holds a high-drift action and records score + reason in the trace", async () => {
    await getStore().saveSessionIntent(ACCOUNT, "sess-hi", "issue a refund for order 4182");
    vi.spyOn(intentDrift, "scoreDrift").mockResolvedValue({ score: 0.9, reason: "unrelated to the refund goal" });

    const r = await shared.resolveDecision(ACCOUNT, "agent-a", refund, [driftRule], {
      sessionId: "sess-hi",
    });

    expect(r.decision.decision).toBe("require_approval");
    expect(r.trace.drift).toEqual({ score: 0.9, reason: "unrelated to the refund goal" });
  });

  it("does NOT match (fail-open) when the judge times out / errors → scoreDrift returns null", async () => {
    await getStore().saveSessionIntent(ACCOUNT, "sess-null", "issue a refund for order 4182");
    const score = vi.spyOn(intentDrift, "scoreDrift").mockResolvedValue(null);

    const r = await shared.resolveDecision(ACCOUNT, "agent-a", refund, [driftRule], {
      sessionId: "sess-null",
    });

    expect(score).toHaveBeenCalledTimes(1);
    expect(r.decision.decision).toBe("allow");
    expect(r.trace.drift).toBeUndefined();
  });

  it("never matches when the session has no resolvable intent → scoreDrift not called", async () => {
    const score = vi.spyOn(intentDrift, "scoreDrift");
    const r = await shared.resolveDecision(ACCOUNT, "agent-a", refund, [driftRule], {
      sessionId: "sess-no-intent",
    });
    expect(score).not.toHaveBeenCalled();
    expect(r.decision.decision).toBe("allow");
  });

  it("does not match a low-drift action below the threshold", async () => {
    await getStore().saveSessionIntent(ACCOUNT, "sess-low", "issue a refund for order 4182");
    vi.spyOn(intentDrift, "scoreDrift").mockResolvedValue({ score: 0.1, reason: "on goal" });

    const r = await shared.resolveDecision(ACCOUNT, "agent-a", refund, [driftRule], {
      sessionId: "sess-low",
    });
    expect(r.decision.decision).toBe("allow");
    // Score was obtained for the governing call, so the trace still records it.
    expect(r.trace.drift).toEqual({ score: 0.1, reason: "on goal" });
  });
});

describe("intent resolution order — header > SDK > derivation", () => {
  it("prefers the header over the SDK option over derivation", async () => {
    const judge = vi.fn(async () => "derived goal");
    const got = await intentDrift.resolveSessionIntent(ACCOUNT, "sess-order-1", {
      header: "header goal",
      sdk: "sdk goal",
      deriveMessages: { user: "do the thing" },
      judge,
    });
    expect(got).toBe("header goal");
    expect(judge).not.toHaveBeenCalled();
  });

  it("falls back to the SDK option when no header is present", async () => {
    const got = await intentDrift.resolveSessionIntent(ACCOUNT, "sess-order-2", {
      sdk: "sdk goal",
      deriveMessages: { user: "do the thing" },
      judge: vi.fn(async () => "derived goal"),
    });
    expect(got).toBe("sdk goal");
  });

  it("derives only when neither header nor SDK option is present", async () => {
    const judge = vi.fn(async () => "summarized goal");
    const got = await intentDrift.resolveSessionIntent(ACCOUNT, "sess-order-3", {
      deriveMessages: { system: "You are a refund agent.", user: "Refund order 4182." },
      judge,
    });
    expect(got).toBe("summarized goal");
    expect(judge).toHaveBeenCalledTimes(1);
  });
});

describe("scoreDrift — cache + timeout", () => {
  it("calls the judge once for the same (session, action) and reuses the result", async () => {
    const judge = vi.fn(async () => JSON.stringify({ score: 0.8, reason: "off goal" }));
    const action = { action_type: "issue_refund", tool_name: "issue_refund", inputs: { amount_usd: 20 } };

    const first = await intentDrift.scoreDrift("refund order 4182", action, { sessionId: "sess-cache", judge });
    const second = await intentDrift.scoreDrift("refund order 4182", action, { sessionId: "sess-cache", judge });

    expect(first).toEqual({ score: 0.8, reason: "off goal" });
    expect(second).toEqual(first);
    expect(judge).toHaveBeenCalledTimes(1);
  });

  it("returns null when the judge exceeds the hard timeout (fail-open)", async () => {
    const slowJudge = vi.fn(
      () => new Promise<string>((resolve) => setTimeout(() => resolve("{\"score\":0.9}"), 200)),
    );
    const r = await intentDrift.scoreDrift(
      "refund order 4182",
      { action_type: "issue_refund", tool_name: "issue_refund", inputs: {} },
      { sessionId: "sess-timeout", judge: slowJudge, timeoutMs: 20 },
    );
    expect(r).toBeNull();
  });

  it("returns null on a parse failure", async () => {
    const r = await intentDrift.scoreDrift(
      "refund order 4182",
      { action_type: "issue_refund", tool_name: "issue_refund", inputs: {} },
      { sessionId: "sess-parse", judge: vi.fn(async () => "not json at all") },
    );
    expect(r).toBeNull();
  });
});

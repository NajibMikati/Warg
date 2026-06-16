/**
 * RESTRUCTURING I — lifecycle wiring (Part A) contract:
 *
 *   • resolveDecision builds ONE structured DecisionTrace from policy + tier,
 *     and the gateway and MCP doors (which both call it with the same inputs)
 *     produce IDENTICAL traces for the same logical action.
 *   • recordEvent stamps metadata.reversibility_class at capture (covered by the
 *     hash), and a caller-supplied class in extraMeta wins.
 *   • A class-based policy rule ("require approval when class == irreversible")
 *     fires through the shared decision path.
 *   • Backward-compatible: a session mixing a stamped event (recordEvent) and an
 *     UNSTAMPED event (no reversibility_class) still verifies end to end — the
 *     hash/append path is untouched.
 *
 * No Supabase env → the dev LocalFileStore is used, scoped to a temp dir.
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  computeHash,
  verifyChain,
  REVERSIBILITY_CLASS_FIELD,
  type Policy,
  type SealedEvent,
} from "@accountability/core";

let resolveDecision: typeof import("../lib/gateway-shared").resolveDecision;
let recordEvent: typeof import("../lib/gateway-shared").recordEvent;
let getStore: typeof import("../lib/store").getStore;
let appendToSession: typeof import("../lib/store").appendToSession;

const cwd = process.cwd();

beforeAll(async () => {
  process.chdir(mkdtempSync(path.join(tmpdir(), "warg-lifecycle-")));
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.SUPABASE_ANON_KEY;

  const shared = await import("../lib/gateway-shared");
  resolveDecision = shared.resolveDecision;
  recordEvent = shared.recordEvent;
  const store = await import("../lib/store");
  getStore = store.getStore;
  appendToSession = store.appendToSession;
});

afterAll(() => {
  process.chdir(cwd);
});

const irreversibleRule: Policy = {
  id: "rule-irrev",
  account_id: "acct-life",
  action_type: "*",
  field: REVERSIBILITY_CLASS_FIELD,
  operator: "==",
  threshold: 0,
  value: "irreversible",
  mode: "require_approval",
  label: "Require approval for irreversible actions",
};

describe("resolveDecision — unified trace", () => {
  it("classifies, matches a class rule, and builds the trace", async () => {
    const r = await resolveDecision(
      "acct-life",
      "agent-a",
      [{ name: "send_email", inputs: { to: "x@y.z" } }],
      [irreversibleRule],
    );
    expect(r.decision.decision).toBe("require_approval");
    expect(r.governingClass).toBe("irreversible");
    expect(r.trace.classified).toBe("irreversible");
    expect(r.trace.final).toBe("require_approval");
    expect(r.trace.policy).not.toBe("no match");
    if (r.trace.policy !== "no match") {
      expect(r.trace.policy.matched).toBe("Require approval for irreversible actions");
      expect(r.trace.policy.rule_id).toBe("rule-irrev");
    }
  });

  it("produces an IDENTICAL trace from the gateway and MCP paths (same call)", async () => {
    const args = [
      "acct-life",
      "agent-a",
      [{ name: "issue_refund", inputs: { amount_usd: 4200 } }],
      [irreversibleRule],
    ] as const;
    const gateway = await resolveDecision(...args);
    const mcp = await resolveDecision(...args);
    expect(mcp.trace).toEqual(gateway.trace);
    // A compensable refund is NOT irreversible → the class rule does not fire.
    expect(gateway.trace.classified).toBe("compensable");
    expect(gateway.trace.policy).toBe("no match");
    expect(gateway.trace.final).toBe("allow");
  });

  it("reports no match (allow) when the class is not irreversible", async () => {
    const r = await resolveDecision(
      "acct-life",
      "agent-a",
      [{ name: "search", inputs: {} }],
      [irreversibleRule],
    );
    expect(r.decision.decision).toBe("allow");
    expect(r.trace.classified).toBe("idempotent");
  });
});

describe("recordEvent — class stamped at capture", () => {
  it("stamps metadata.reversibility_class from the action", async () => {
    const session = "sess-stamp";
    await recordEvent({
      accountSlug: "acct-life",
      agentId: "agent-a",
      sessionId: session,
      authority: "account:acct-life",
      door: "openai",
      action_type: "issue_refund",
      tool_name: "issue_refund",
      inputs: { amount_usd: 10 },
      outcome: { ok: true },
      status: "completed",
    });
    const { events } = await getStore().query({ account_id: "acct-life", session_id: session, limit: 10, offset: 0 });
    expect(events).toHaveLength(1);
    expect((events[0]!.metadata as { reversibility_class?: string }).reversibility_class).toBe(
      "compensable",
    );
  });

  it("lets a caller-supplied class in extraMeta win", async () => {
    const session = "sess-override";
    await recordEvent({
      accountSlug: "acct-life",
      agentId: "agent-a",
      sessionId: session,
      authority: "account:acct-life",
      door: "mcp",
      action_type: "issue_refund",
      tool_name: "issue_refund",
      inputs: {},
      outcome: {},
      status: "completed",
      extraMeta: { reversibility_class: "pivot" },
    });
    const { events } = await getStore().query({ account_id: "acct-life", session_id: session, limit: 10, offset: 0 });
    expect((events[0]!.metadata as { reversibility_class?: string }).reversibility_class).toBe("pivot");
  });
});

describe("backward compatibility — mixed stamped/unstamped chain verifies", () => {
  it("verifies a session with an unstamped event followed by a stamped one", async () => {
    const store = getStore();
    const session = "sess-mixed";

    // (1) A legacy-style UNSTAMPED event appended directly (no reversibility_class).
    await appendToSession(
      store,
      session,
      async (prevHash) => {
        const draft = {
          id: crypto.randomUUID(),
          timestamp: new Date().toISOString(),
          agent_id: "agent-a",
          session_id: session,
          action_type: "tool_call",
          tool_name: "lookup",
          inputs: { q: "order" },
          reasoning: null,
          authority: "account:acct-life",
          outcome: { ok: true },
          status: "completed" as const,
          metadata: { account_id: "acct-life", gateway: "openai" },
          prev_hash: prevHash,
          hash: null,
        };
        const hash = await computeHash(draft, prevHash);
        return { ...draft, hash } satisfies SealedEvent;
      },
      "acct-life",
    );

    // (2) A modern STAMPED event through the shared helper.
    await recordEvent({
      accountSlug: "acct-life",
      agentId: "agent-a",
      sessionId: session,
      authority: "account:acct-life",
      door: "openai",
      action_type: "send_email",
      tool_name: "send_email",
      inputs: { to: "a@b.c" },
      outcome: { ok: true },
      status: "completed",
    });

    const { events } = await store.query({ account_id: "acct-life", session_id: session, limit: 10, offset: 0 });
    const chron = [...events].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    expect(chron).toHaveLength(2);

    const v = await verifyChain(chron);
    expect(v.valid).toBe(true);

    const stamped = chron.find((e) => e.action_type === "send_email")!;
    const unstamped = chron.find((e) => e.action_type === "tool_call")!;
    expect((stamped.metadata as { reversibility_class?: string }).reversibility_class).toBe("irreversible");
    expect((unstamped.metadata as { reversibility_class?: string }).reversibility_class).toBeUndefined();
  });
});

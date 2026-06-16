/**
 * Phase 6 — redaction at ingest + fail-closed contract (server doors).
 *
 *   • recordEvent redacts inputs/outcome/reasoning BEFORE hashing: the STORED
 *     event contains only placeholders, metadata.redactions lists paths (not
 *     values), and the chain still verifies over the redacted form.
 *   • Redaction is non-mutating, so the object a door forwards is untouched.
 *   • Fail-open stays the default; per-rule on_error and per-agent fail_mode are
 *     opt-in, and the decision trace carries fail_closed when enforced.
 *
 * No Supabase env → the dev LocalFileStore is used, scoped to a temp dir.
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { verifyChain, type Policy } from "@accountability/core";

let shared: typeof import("../lib/gateway-shared");
let getStore: typeof import("../lib/store").getStore;

const cwd = process.cwd();

beforeAll(async () => {
  process.chdir(mkdtempSync(path.join(tmpdir(), "warg-redact-")));
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.SUPABASE_ANON_KEY;
  shared = await import("../lib/gateway-shared");
  getStore = (await import("../lib/store")).getStore;
});

afterAll(() => {
  process.chdir(cwd);
});

describe("redaction at ingest", () => {
  it("stores only placeholders, records paths, and still verifies", async () => {
    const forwarded = { card: "4111 1111 1111 1111", amount_usd: 4200 };
    await shared.recordEvent({
      accountSlug: "acct-redact",
      agentId: "agent-r",
      sessionId: "sess-redact",
      authority: "user",
      door: "openai",
      action_type: "issue_refund",
      tool_name: "issue_refund",
      inputs: forwarded,
      outcome: { ssn: "123-45-6789" },
      status: "completed",
    });

    const { events } = await getStore().query({
      account_id: "acct-redact",
      session_id: "sess-redact",
      limit: 10,
      offset: 0,
    });
    expect(events).toHaveLength(1);
    const e = events[0]!;

    // The STORED form is redacted; the legitimate amount survives.
    expect((e.inputs as Record<string, unknown>).card).toBe("[redacted:card]");
    expect((e.inputs as Record<string, unknown>).amount_usd).toBe(4200);
    expect((e.outcome as Record<string, unknown>).ssn).toBe("[redacted:ssn]");

    // metadata.redactions lists paths, never values.
    const meta = e.metadata as { redactions?: { path: string; type: string }[] };
    expect(meta.redactions).toContainEqual({ path: "inputs.card", type: "card" });
    expect(meta.redactions).toContainEqual({ path: "outcome.ssn", type: "ssn" });
    expect(JSON.stringify(meta.redactions)).not.toContain("4111");

    // The forwarded object is byte-identical (redaction never mutates input).
    expect(forwarded.card).toBe("4111 1111 1111 1111");

    // The hash chain covers the redacted form and verifies.
    const result = await verifyChain([e]);
    expect(result.events[0]!.valid).toBe(true);
  });
});

describe("fail-closed (opt-in only)", () => {
  // Inputs that throw when a rule reads the field → simulates a rule that errors.
  const throwingInputs = (field: string): Record<string, unknown> =>
    new Proxy(
      {},
      {
        get(_t, prop) {
          if (prop === field) throw new Error("boom");
          return undefined;
        },
        has() {
          return true;
        },
      },
    );

  const rule = (on_error?: "open" | "closed"): Policy => ({
    id: "r-throw",
    account_id: "acct-redact",
    action_type: "issue_refund",
    field: "amount_usd",
    operator: ">",
    threshold: 0,
    mode: "block",
    ...(on_error ? { on_error } : {}),
  });

  it("a throwing rule forwards by default (fail-open)", async () => {
    const r = await shared.resolveDecision(
      "acct-redact",
      "agent-r",
      [{ name: "issue_refund", inputs: throwingInputs("amount_usd") }],
      [rule()],
    );
    expect(r.decision.decision).toBe("allow");
  });

  it("a throwing rule with on_error closed BLOCKS and flags the trace", async () => {
    const r = await shared.resolveDecision(
      "acct-redact",
      "agent-r",
      [{ name: "issue_refund", inputs: throwingInputs("amount_usd") }],
      [rule("closed")],
    );
    expect(r.decision.decision).toBe("block");
    expect(r.decision.failClosed).toBe(true);
    expect(r.trace.fail_closed).toBe(true);
  });

  it("per-agent fail_mode governs an ENGINE-level error in decide()", () => {
    const boom = () => {
      throw new Error("engine boom");
    };
    const calls = [{ name: "issue_refund", inputs: { amount_usd: 1 } }];
    // classOf throws → the decide path itself errors (engine-level).
    expect(shared.decide([rule()], calls, "agent-r", boom, "open").decision).toBe("allow");
    const closed = shared.decide([rule()], calls, "agent-r", boom, "closed");
    expect(closed.decision).toBe("block");
    expect(closed.failClosed).toBe(true);
  });
});

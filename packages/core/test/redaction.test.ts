/**
 * Phase 6 — redaction engine contract.
 *
 * Detectors are conservative (Luhn-gated cards, dashed SSNs, key prefixes);
 * email/phone default OFF. Custom rules match by key-path glob OR regex. The
 * result is a NEW object (pure) and metadata.redactions lists PATHS, never
 * values.
 */

import { describe, it, expect } from "vitest";
import {
  redactParts,
  DEFAULT_REDACTION_CONFIG,
  type RedactionConfig,
} from "../src/redaction.js";

describe("built-in detectors", () => {
  it("redacts a Luhn-valid card but leaves a Luhn-invalid 16-digit number", () => {
    const r = redactParts(
      { inputs: { card: "4111 1111 1111 1111", order: "4111111111111112" } },
      DEFAULT_REDACTION_CONFIG,
    );
    expect(r.inputs.card).toBe("[redacted:card]");
    // 4111111111111112 fails the Luhn check → preserved (an order id, not a card).
    expect(r.inputs.order).toBe("4111111111111112");
    expect(r.redactions).toContainEqual({ path: "inputs.card", type: "card" });
  });

  it("redacts a dashed US SSN and common secret prefixes", () => {
    const r = redactParts(
      {
        inputs: { ssn: "123-45-6789", key: "sk_live_abcdEFGH12345678" },
        reasoning: "use Bearer abcdefghijklmnop to call the API",
      },
      DEFAULT_REDACTION_CONFIG,
    );
    expect(r.inputs.ssn).toBe("[redacted:ssn]");
    expect(r.inputs.key).toBe("[redacted:secret]");
    expect(r.reasoning).toContain("[redacted:secret]");
    expect(r.reasoning).not.toContain("abcdefghijklmnop");
  });

  it("leaves email alone by default but redacts it when enabled", () => {
    const off = redactParts({ inputs: { to: "a@b.com" } }, DEFAULT_REDACTION_CONFIG);
    expect(off.inputs.to).toBe("a@b.com");
    const on = redactParts(
      { inputs: { to: "a@b.com" } },
      { detectors: { email: true }, custom: [] },
    );
    expect(on.inputs.to).toBe("[redacted:email]");
  });

  it("never blanks a refund amount (the conservative-by-design promise)", () => {
    const r = redactParts({ inputs: { amount_usd: 4200, currency: "usd" } }, DEFAULT_REDACTION_CONFIG);
    expect(r.inputs.amount_usd).toBe(4200);
    expect(r.redactions).toHaveLength(0);
  });
});

describe("custom rules", () => {
  const config: RedactionConfig = {
    detectors: {},
    custom: [
      { name: "token", target: "inputs.*.token" },
      { name: "ccnum", pattern: "ACCT-\\d+" },
    ],
  };

  it("redacts a whole value by key-path glob", () => {
    const r = redactParts({ inputs: { creds: { token: "shhhh-secret" } } }, config);
    expect((r.inputs.creds as Record<string, unknown>).token).toBe("[redacted:custom:token]");
    expect(r.redactions).toContainEqual({ path: "inputs.creds.token", type: "custom:token" });
  });

  it("redacts a substring by regex anywhere", () => {
    const r = redactParts({ reasoning: "charged ACCT-99812 today" }, config);
    expect(r.reasoning).toBe("charged [redacted:custom:ccnum] today");
  });
});

describe("purity + honesty", () => {
  it("does not mutate the input and records paths, never values", () => {
    const inputs = { card: "4111 1111 1111 1111" };
    const r = redactParts({ inputs }, DEFAULT_REDACTION_CONFIG);
    // Original object untouched (so a forwarded payload built from it is intact).
    expect(inputs.card).toBe("4111 1111 1111 1111");
    expect(r.inputs).not.toBe(inputs);
    // The redaction record never carries the raw value.
    const serialized = JSON.stringify(r.redactions);
    expect(serialized).not.toContain("4111");
  });
});

import { describe, expect, it } from "vitest";
import { PolicyEngine, type Policy } from "../src/policy.js";

const blockRefund: Policy = {
  action_type: "issue_refund",
  field: "amount_usd",
  operator: ">",
  threshold: 4000,
  mode: "block",
};

describe("PolicyEngine", () => {
  it("allows when no rules are loaded (fail-open default)", () => {
    const e = new PolicyEngine();
    expect(e.evaluate("issue_refund", { amount_usd: 9999 }).decision).toBe("allow");
  });

  it("blocks a numeric field over the threshold", () => {
    const e = new PolicyEngine({ rules: [blockRefund] });
    const d = e.evaluate("issue_refund", { amount_usd: 4200 });
    expect(d.decision).toBe("block");
    expect(d.observed).toBe(4200);
    expect(d.rule?.field).toBe("amount_usd");
  });

  it("allows when at/below the threshold (strict >)", () => {
    const e = new PolicyEngine({ rules: [blockRefund] });
    expect(e.evaluate("issue_refund", { amount_usd: 4000 }).decision).toBe("allow");
  });

  it("does not match a different action", () => {
    const e = new PolicyEngine({ rules: [blockRefund] });
    expect(e.evaluate("send_email", { amount_usd: 99999 }).decision).toBe("allow");
  });

  it("skips the rule when the field is non-numeric (allows)", () => {
    const e = new PolicyEngine({ rules: [blockRefund] });
    expect(e.evaluate("issue_refund", { amount_usd: "lots" }).decision).toBe("allow");
  });

  it("coerces numeric strings", () => {
    const e = new PolicyEngine({ rules: [blockRefund] });
    expect(e.evaluate("issue_refund", { amount_usd: "5000" }).decision).toBe("block");
  });

  it("maps require_approval mode", () => {
    const e = new PolicyEngine({
      rules: [{ ...blockRefund, mode: "require_approval" }],
    });
    expect(e.evaluate("issue_refund", { amount_usd: 4200 }).decision).toBe(
      "require_approval",
    );
  });

  it("ignores disabled rules", () => {
    const e = new PolicyEngine({ rules: [{ ...blockRefund, enabled: false }] });
    expect(e.evaluate("issue_refund", { amount_usd: 9999 }).decision).toBe("allow");
  });
});

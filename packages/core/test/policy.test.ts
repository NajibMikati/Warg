import { describe, expect, it } from "vitest";
import {
  PolicyEngine,
  classifyAction,
  REVERSIBILITY_CLASS_FIELD,
  DEFAULT_REVERSIBILITY_CLASSES,
  type Policy,
} from "../src/policy.js";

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

describe("classifyAction (pure + deterministic)", () => {
  it("keys on the tool name when present, else action_type", () => {
    expect(classifyAction("tool_call", "issue_refund", {})).toBe("compensable");
    expect(classifyAction("send_email", null, {})).toBe("irreversible");
    expect(classifyAction("search", undefined, {})).toBe("idempotent");
  });

  it("treats unknown actions as irreversible (safe default)", () => {
    expect(classifyAction("frobnicate", "frobnicate", {})).toBe("irreversible");
  });

  it("is referentially transparent — inputs do not change the result", () => {
    const a = classifyAction("issue_refund", "issue_refund", { amount_usd: 1 });
    const b = classifyAction("issue_refund", "issue_refund", { amount_usd: 999999 });
    expect(a).toBe(b);
  });

  it("honours an override map", () => {
    const classes = { ...DEFAULT_REVERSIBILITY_CLASSES, place_order: "irreversible" as const };
    expect(classifyAction("place_order", "place_order", {}, classes)).toBe("irreversible");
  });
});

describe("reversibility_class policy condition (A2)", () => {
  const requireApprovalIrreversible: Policy = {
    action_type: "*",
    field: REVERSIBILITY_CLASS_FIELD,
    operator: "==",
    threshold: 0,
    value: "irreversible",
    mode: "require_approval",
    label: "Require approval for irreversible actions",
  };

  it("fires on any action when class == irreversible", () => {
    const e = new PolicyEngine({ rules: [requireApprovalIrreversible] });
    const d = e.evaluate("send_email", {}, { reversibilityClass: "irreversible" });
    expect(d.decision).toBe("require_approval");
    expect(d.rule?.label).toBe("Require approval for irreversible actions");
  });

  it("does not fire for a different class", () => {
    const e = new PolicyEngine({ rules: [requireApprovalIrreversible] });
    expect(e.evaluate("issue_refund", {}, { reversibilityClass: "compensable" }).decision).toBe(
      "allow",
    );
  });

  it("does not fire when the class is absent (backward-compatible)", () => {
    const e = new PolicyEngine({ rules: [requireApprovalIrreversible] });
    expect(e.evaluate("send_email", {}).decision).toBe("allow");
  });

  it("supports != on the class field", () => {
    const e = new PolicyEngine({
      rules: [{ ...requireApprovalIrreversible, operator: "!=", value: "idempotent" }],
    });
    expect(e.evaluate("send_email", {}, { reversibilityClass: "irreversible" }).decision).toBe(
      "require_approval",
    );
    expect(e.evaluate("search", {}, { reversibilityClass: "idempotent" }).decision).toBe("allow");
  });
});

/** Inputs that throw when the rule reads its field — simulates a rule that errors. */
function throwingInputs(field: string): Record<string, unknown> {
  return new Proxy(
    {},
    {
      get(_t, prop) {
        if (prop === field) throw new Error("boom: field read failed");
        return undefined;
      },
      has() {
        return true;
      },
    },
  );
}

describe("per-rule fail-closed (on_error)", () => {
  const throwingRule: Policy = {
    action_type: "issue_refund",
    field: "amount_usd",
    operator: ">",
    threshold: 0,
    mode: "block",
  };

  it("fails OPEN by default when a rule's evaluation throws (skips the rule)", () => {
    const e = new PolicyEngine({ rules: [throwingRule] });
    expect(e.evaluate("issue_refund", throwingInputs("amount_usd")).decision).toBe("allow");
  });

  it("fails CLOSED (blocks) when the throwing rule opts into on_error: closed", () => {
    const e = new PolicyEngine({ rules: [{ ...throwingRule, on_error: "closed" }] });
    const d = e.evaluate("issue_refund", throwingInputs("amount_usd"));
    expect(d.decision).toBe("block");
    expect(d.failClosed).toBe(true);
    expect(d.reason).toContain("fail-closed");
  });
});

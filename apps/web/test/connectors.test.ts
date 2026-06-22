/**
 * Connector platform tests:
 *   • the registry resolves the right inverse per connector (+ Stripe parity);
 *   • GitHub / Shopify / Postgres inverses build correct plans from prior state,
 *     and Postgres REFUSES when no prior state was captured;
 *   • catalog capability labels are honest (coming-soon never claims execute);
 *   • credential resolution reads the customer's config, never a warg key.
 */

import { describe, it, expect, afterEach } from "vitest";
import type { CompensationContext, SealedEvent } from "@accountability/core";
import { resolveInverse, connectorForAction, connectorById } from "../lib/connectors/registry";
import { buildConnectorExecutor } from "../lib/connectors/executor";
import { resolveCredentials, apiBaseFor } from "../lib/connectors/credentials";
import { isPlan, isDecline, type CompensationPlan, type SqlStatement } from "../lib/connectors/types";
import { stripeConnector } from "../lib/connectors/stripe";
import { githubConnector } from "../lib/connectors/github";
import { shopifyConnector } from "../lib/connectors/shopify";
import { postgresConnector } from "../lib/connectors/postgres";
import { googleSheetsConnector } from "../lib/connectors/googlesheets";
import { gmailConnector } from "../lib/connectors/gmail";
import { slackConnector } from "../lib/connectors/slack";
import { NATIVE_CARDS, SOON_CARDS, capabilityLabels, CAPABILITY_LABEL } from "../lib/connectors/catalog";

function ctx(
  actionType: string,
  inputs: Record<string, unknown> = {},
  original: Partial<SealedEvent> = {},
): CompensationContext {
  return {
    original: { id: "evt_1", inputs: {}, ...original } as SealedEvent,
    compensation: { action_type: actionType, inputs },
    idempotency_key: "compensate:evt_1",
    projection: null,
  };
}

const plan = (o: ReturnType<typeof resolveInverse>): CompensationPlan => {
  expect(o).not.toBeNull();
  expect(isPlan(o!.outcome)).toBe(true);
  return o!.outcome as CompensationPlan;
};

describe("registry: action ownership", () => {
  it("routes each compensating action to its connector", () => {
    expect(connectorForAction("issue_refund")?.id).toBe("stripe");
    expect(connectorForAction("cancel_subscription")?.id).toBe("stripe");
    expect(connectorForAction("close_pull_request")?.id).toBe("github");
    expect(connectorForAction("delete_ref")?.id).toBe("github");
    expect(connectorForAction("refund_order")?.id).toBe("shopify");
    expect(connectorForAction("restock_inventory")?.id).toBe("shopify");
    expect(connectorForAction("update_record")?.id).toBe("postgres");
    expect(connectorForAction("clear_sheet_values")?.id).toBe("googlesheets");
    expect(connectorForAction("restore_sheet_values")?.id).toBe("googlesheets");
    expect(connectorForAction("send_correction_email")?.id).toBe("gmail");
    expect(connectorForAction("delete_slack_message")?.id).toBe("slack");
    expect(connectorForAction("post_slack_message")?.id).toBe("slack");
    expect(connectorForAction("nonexistent")).toBeNull();
  });

  it("Google Sheets never shadows Postgres' generic record inverses", () => {
    // Distinct inverse names keep first-match resolution stable.
    expect(connectorForAction("create_record")?.id).toBe("postgres");
    expect(connectorForAction("delete_record")?.id).toBe("postgres");
  });

  it("connectorById finds native descriptors", () => {
    expect(connectorById("stripe")).toBe(stripeConnector);
    expect(connectorById("github")).toBe(githubConnector);
    expect(connectorById("nope")).toBeNull();
  });
});

describe("stripe inverse (parity with the old switch)", () => {
  it("builds a refund plan from the original payment_intent", () => {
    const out = resolveInverse(
      "issue_refund",
      ctx("issue_refund", { amount_usd: 12.5 }, { inputs: { payment_intent: "pi_1" } }),
    );
    expect(out?.connector.id).toBe("stripe");
    const p = plan(out);
    expect(p.request.method).toBe("POST");
    expect(p.request.path).toBe("/v1/refunds");
    expect((p.request.form as Record<string, string>).payment_intent).toBe("pi_1");
    expect((p.request.form as Record<string, string>).amount).toBe("1250");
  });

  it("declines (recorded) when a refund cannot be reversed", () => {
    const out = resolveInverse("charge", ctx("charge", { amount_usd: 10, customer: "Dana" }));
    expect(isDecline(out!.outcome)).toBe(true);
    expect((out!.outcome as { decline: string }).decline).toContain("cannot reverse a refund");
  });
});

describe("github inverses", () => {
  it("closes a pull request it opened", () => {
    const out = resolveInverse(
      "close_pull_request",
      ctx("close_pull_request", { owner: "acme", repo: "web", number: 42 }),
    );
    const p = plan(out);
    expect(p.request.method).toBe("PATCH");
    expect(p.request.path).toBe("/repos/acme/web/pulls/42");
    expect((p.request.json as { state: string }).state).toBe("closed");
    expect(p.destructive).toBe(false);
  });

  it("deletes a ref it created", () => {
    const out = resolveInverse("delete_ref", ctx("delete_ref", { owner: "acme", repo: "web", branch: "feature/x" }));
    const p = plan(out);
    expect(p.request.method).toBe("DELETE");
    expect(p.request.path).toBe("/repos/acme/web/git/refs/heads/feature%2Fx");
  });

  it("declines without owner/repo/number", () => {
    const out = resolveInverse("close_issue", ctx("close_issue", { owner: "acme" }));
    expect(isDecline(out!.outcome)).toBe(true);
  });
});

describe("shopify inverses", () => {
  it("refunds an order", () => {
    const out = resolveInverse("refund_order", ctx("refund_order", { order_id: "5566" }));
    const p = plan(out);
    expect(p.request.method).toBe("POST");
    expect(p.request.path).toBe("/orders/5566/refunds.json");
    expect(p.destructive).toBe(true);
  });

  it("restocks inventory by the original quantity", () => {
    const out = resolveInverse(
      "restock_inventory",
      ctx("restock_inventory", { inventory_item_id: "ii_1", location_id: "loc_1", quantity: 3 }),
    );
    const p = plan(out);
    expect((p.request.json as { available_adjustment: number }).available_adjustment).toBe(3);
  });

  it("declines a refund without an order id", () => {
    const out = resolveInverse("refund_order", ctx("refund_order", {}));
    expect(isDecline(out!.outcome)).toBe(true);
  });
});

describe("postgres: transactional, refuses without prior state", () => {
  it("restores prior column values inside a transaction", () => {
    const out = resolveInverse(
      "update_record",
      ctx("update_record", { table: "users", id: 7 }),
      { name: "Ada", tier: "free" },
    );
    const p = plan(out);
    const stmts = p.request.statements as SqlStatement[];
    expect(stmts).toHaveLength(1);
    expect(stmts[0]!.text).toBe('UPDATE "users" SET "name" = $1, "tier" = $2 WHERE "id" = $3');
    expect(stmts[0]!.params).toEqual(["Ada", "free", 7]);
    expect(p.destructive).toBe(true);
  });

  it("re-inserts a deleted row", () => {
    const out = resolveInverse(
      "create_record",
      ctx("create_record", { table: "users" }),
      { id: 7, name: "Ada" },
    );
    const p = plan(out);
    const stmts = p.request.statements as SqlStatement[];
    expect(stmts[0]!.text).toBe('INSERT INTO "users" ("id", "name") VALUES ($1, $2)');
    expect(stmts[0]!.params).toEqual([7, "Ada"]);
  });

  it("deletes a created row by primary key", () => {
    const out = resolveInverse(
      "delete_record",
      ctx("delete_record", { table: "users", id: 7 }),
      { id: 7 },
    );
    const p = plan(out);
    const stmts = p.request.statements as SqlStatement[];
    expect(stmts[0]!.text).toBe('DELETE FROM "users" WHERE "id" = $1');
    expect(stmts[0]!.params).toEqual([7]);
  });

  it("REFUSES every inverse when no prior state was captured", () => {
    for (const action of ["update_record", "create_record", "delete_record"]) {
      const out = resolveInverse(action, ctx(action, { table: "users", id: 7 }));
      expect(isDecline(out!.outcome)).toBe(true);
      expect((out!.outcome as { decline: string }).decline).toContain("no confirmed prior row state");
    }
  });

  it("rejects an invalid table identifier rather than interpolating it", () => {
    const out = resolveInverse(
      "update_record",
      ctx("update_record", { table: "users; drop table users", id: 1 }),
      { name: "x" },
    );
    expect(isDecline(out!.outcome)).toBe(true);
  });
});

describe("connector executor: declines record, plans perform", () => {
  it("maps a decline to recorded mode (executed:false, no error)", async () => {
    const exec = buildConnectorExecutor(postgresConnector, { credentials: {}, apiBase: "" });
    const result = await exec.execute(ctx("update_record", { table: "users", id: 1 }));
    expect(result.executed).toBe(false);
    expect(result.error).toBeUndefined();
    expect(String(result.outcome.reason)).toContain("no confirmed prior row state");
  });

  it("records (never fabricates) when no Postgres runner is wired", async () => {
    const exec = buildConnectorExecutor(postgresConnector, { credentials: {}, apiBase: "" });
    const result = await exec.execute(
      ctx("update_record", { table: "users", id: 1, _previous: { name: "y" } }),
    );
    expect(result.executed).toBe(false);
    expect(String(result.outcome.reason)).toContain("No Postgres transactional runner");
  });

  it("runs the statements through an injected transactional runner", async () => {
    const seen: SqlStatement[][] = [];
    const exec = buildConnectorExecutor(postgresConnector, {
      credentials: { connection_string: "postgres://test" },
      apiBase: "",
      sql: async (statements) => {
        seen.push(statements);
        return { ok: true, rowsAffected: 1 };
      },
    });
    const result = await exec.execute(
      ctx("update_record", { table: "users", id: 1, _previous: { name: "y" } }),
    );
    expect(result.executed).toBe(true);
    expect(result.outcome.rows_affected).toBe(1);
    expect(seen[0]![0]!.text).toContain('UPDATE "users"');
  });
});

describe("google sheets inverses (reversible, refuses to guess)", () => {
  it("clears the written range it appended", () => {
    const out = resolveInverse(
      "clear_sheet_values",
      ctx("clear_sheet_values", { spreadsheet_id: "ss_1", range: "Sheet1!A2:C2" }),
    );
    expect(out?.connector.id).toBe("googlesheets");
    const p = plan(out);
    expect((p.request as { tool: string }).tool).toBe("GOOGLESHEETS_CLEAR_VALUES");
    const args = (p.request as { args: Record<string, unknown> }).args;
    expect(args.spreadsheet_id).toBe("ss_1");
    expect(args.range).toBe("Sheet1!A2:C2");
    expect(p.destructive).toBe(true);
  });

  it("declines a clear without the written range", () => {
    const out = resolveInverse("clear_sheet_values", ctx("clear_sheet_values", { spreadsheet_id: "ss_1" }));
    expect(isDecline(out!.outcome)).toBe(true);
  });

  it("restores captured prior cell values", () => {
    const out = resolveInverse(
      "restore_sheet_values",
      ctx("restore_sheet_values", { spreadsheet_id: "ss_1", sheet_name: "Sheet1", first_cell_location: "A1" }),
      { values: [["Ada", "Lovelace"]] },
    );
    const p = plan(out);
    expect((p.request as { tool: string }).tool).toBe("GOOGLESHEETS_VALUES_UPDATE");
    const args = (p.request as { args: Record<string, unknown> }).args;
    expect(args.spreadsheet_id).toBe("ss_1");
    expect(args.sheet_name).toBe("Sheet1");
    expect(args.first_cell_location).toBe("A1");
    expect(args.values).toEqual([["Ada", "Lovelace"]]);
  });

  it("refuses to restore when no prior values were captured", () => {
    const out = resolveInverse(
      "restore_sheet_values",
      ctx("restore_sheet_values", { spreadsheet_id: "ss_1", sheet_name: "Sheet1" }),
    );
    expect(isDecline(out!.outcome)).toBe(true);
    expect((out!.outcome as { decline: string }).decline).toContain("no confirmed prior cell values");
  });
});

describe("gmail inverse (compensable correction)", () => {
  it("builds a correction to the original recipient", () => {
    const out = resolveInverse(
      "send_correction_email",
      ctx("send_correction_email", { to: "dana@acme.com", subject: "Your refund" }),
    );
    expect(out?.connector.id).toBe("gmail");
    const p = plan(out);
    expect((p.request as { tool: string }).tool).toBe("GMAIL_SEND_EMAIL");
    const args = (p.request as { args: Record<string, unknown> }).args;
    expect(args.recipient_email).toBe("dana@acme.com");
    expect(args.subject).toBe("Correction: Your refund");
    expect(typeof args.body).toBe("string");
  });

  it("declines without a recipient to correct", () => {
    const out = resolveInverse("send_correction_email", ctx("send_correction_email", { subject: "x" }));
    expect(isDecline(out!.outcome)).toBe(true);
  });
});

describe("slack inverses (reversible, refuses to guess)", () => {
  it("deletes the exact message it posted (channel + ts)", () => {
    const out = resolveInverse(
      "delete_slack_message",
      ctx("delete_slack_message", { channel: "C123", ts: "1700000000.000100" }),
    );
    expect(out?.connector.id).toBe("slack");
    const p = plan(out);
    expect((p.request as { tool: string }).tool).toBe("SLACK_DELETES_A_MESSAGE_FROM_A_CHAT");
    const args = (p.request as { args: Record<string, unknown> }).args;
    expect(args.channel).toBe("C123");
    expect(args.ts).toBe("1700000000.000100");
  });

  it("declines a delete without the message ts", () => {
    const out = resolveInverse("delete_slack_message", ctx("delete_slack_message", { channel: "C123" }));
    expect(isDecline(out!.outcome)).toBe(true);
  });

  it("posts a notice to a channel as a forward compensation", () => {
    const out = resolveInverse(
      "post_slack_message",
      ctx("post_slack_message", { channel: "C123", note: "Reversed the refund." }),
    );
    expect(out?.connector.id).toBe("slack");
    const p = plan(out);
    expect((p.request as { tool: string }).tool).toBe("SLACK_CHAT_POST_MESSAGE");
    const args = (p.request as { args: Record<string, unknown> }).args;
    expect(args.channel).toBe("C123");
    expect(args.markdown_text).toBe("Reversed the refund.");
  });

  it("declines a post without a channel", () => {
    const out = resolveInverse("post_slack_message", ctx("post_slack_message", { note: "x" }));
    expect(isDecline(out!.outcome)).toBe(true);
  });
});

describe("composio-executed connectors run through the tool API", () => {
  afterEach(() => {
    delete process.env.COMPOSIO_API_KEY;
  });

  it("executes a Sheets clear via Composio and reports executed", async () => {
    process.env.COMPOSIO_API_KEY = "composio-test-key";
    const calls: { url: string; body: unknown }[] = [];
    const fetchImpl = (async (url: unknown, init?: RequestInit) => {
      calls.push({ url: String(url), body: JSON.parse(String(init?.body ?? "{}")) });
      return new Response(JSON.stringify({ successful: true, data: { clearedRange: "Sheet1!A2:C2" } }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }) as unknown as typeof fetch;

    const exec = buildConnectorExecutor(googleSheetsConnector, {
      credentials: {},
      apiBase: "",
      composio: { userId: "warg:default" },
      fetchImpl,
    });
    const result = await exec.execute(
      ctx("clear_sheet_values", { spreadsheet_id: "ss_1", range: "Sheet1!A2:C2" }),
    );
    expect(result.executed).toBe(true);
    expect(result.outcome.composio).toBe("GOOGLESHEETS_CLEAR_VALUES");
    expect(calls[0]!.url).toContain("/api/v3/tools/execute/GOOGLESHEETS_CLEAR_VALUES");
    expect((calls[0]!.body as { user_id: string }).user_id).toBe("warg:default");
  });

  it("records (not executes) when the tool reports a failure", async () => {
    process.env.COMPOSIO_API_KEY = "composio-test-key";
    const fetchImpl = (async () =>
      new Response(JSON.stringify({ successful: false, error: "range not found" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })) as unknown as typeof fetch;

    const exec = buildConnectorExecutor(gmailConnector, {
      credentials: {},
      apiBase: "",
      composio: { userId: "warg:default" },
      fetchImpl,
    });
    const result = await exec.execute(
      ctx("send_correction_email", { to: "dana@acme.com", subject: "Hi" }),
    );
    expect(result.executed).toBe(false);
    expect(result.error).toContain("range not found");
  });

  it("does not execute when Composio is unconfigured (records instead)", async () => {
    // No composio runtime context ⇒ the connector cannot act.
    const exec = buildConnectorExecutor(gmailConnector, { credentials: {}, apiBase: "" });
    const result = await exec.execute(
      ctx("send_correction_email", { to: "dana@acme.com", subject: "Hi" }),
    );
    expect(result.executed).toBe(false);
    expect(String(result.outcome.reason)).toContain("unavailable");
  });

  it("executes a Slack delete via Composio and reports executed", async () => {
    process.env.COMPOSIO_API_KEY = "composio-test-key";
    const calls: { url: string; body: unknown }[] = [];
    const fetchImpl = (async (url: unknown, init?: RequestInit) => {
      calls.push({ url: String(url), body: JSON.parse(String(init?.body ?? "{}")) });
      return new Response(JSON.stringify({ successful: true, data: { ok: true } }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }) as unknown as typeof fetch;

    const exec = buildConnectorExecutor(slackConnector, {
      credentials: {},
      apiBase: "",
      composio: { userId: "warg:default" },
      fetchImpl,
    });
    const result = await exec.execute(
      ctx("delete_slack_message", { channel: "C123", ts: "1700000000.000100" }),
    );
    expect(result.executed).toBe(true);
    expect(result.outcome.composio).toBe("SLACK_DELETES_A_MESSAGE_FROM_A_CHAT");
    expect(calls[0]!.url).toContain("/api/v3/tools/execute/SLACK_DELETES_A_MESSAGE_FROM_A_CHAT");
    expect((calls[0]!.body as { user_id: string }).user_id).toBe("warg:default");
  });
});

describe("catalog: honest capability labels", () => {
  it("native cards derive their labels from the real descriptor", () => {
    for (const card of NATIVE_CARDS) {
      const connector = connectorById(card.connectorId!)!;
      expect(card.labels).toEqual(capabilityLabels(connector));
      // A native compensating connector must claim "Executes undo" truthfully.
      if (connector.capabilities.includes("compensates")) {
        expect(card.labels).toContain(CAPABILITY_LABEL.compensates);
      }
    }
  });

  it("coming-soon cards never claim a live capability", () => {
    expect(SOON_CARDS.length).toBeGreaterThanOrEqual(13);
    for (const card of SOON_CARDS) {
      expect(card.status).toBe("soon");
      expect(card.labels).toEqual(["Coming soon"]);
      expect(card.labels).not.toContain(CAPABILITY_LABEL.compensates);
      expect(card.drawer).toBeUndefined();
    }
  });
});

describe("credentials: customer config only, never a warg key", () => {
  it("reads exactly the declared keys from the customer's config", () => {
    const r = resolveCredentials(githubConnector, { token: "ghp_customer", extra: "ignored" });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.credentials).toEqual({ token: "ghp_customer" });
  });

  it("reports missing keys instead of inventing a value", () => {
    const r = resolveCredentials(shopifyConnector, { shop: "acme.myshopify.com" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.missing).toEqual(["access_token"]);
  });

  it("never falls back to a hardcoded key when config is empty", () => {
    const r = resolveCredentials(stripeConnector, null);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.missing).toEqual(["restricted_key"]);
  });

  it("resolves the API base from a sandbox env override, else the default", () => {
    expect(apiBaseFor(stripeConnector, { env: {} })).toBe("https://api.stripe.com");
    expect(apiBaseFor(stripeConnector, { env: { WARG_STRIPE_API_BASE: "http://localhost:12111" } })).toBe(
      "http://localhost:12111",
    );
    expect(apiBaseFor(githubConnector, { override: "http://mock" })).toBe("http://mock");
  });
});

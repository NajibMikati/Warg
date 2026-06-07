/*
 * clothing-support — a REAL model-driven support agent for a small online
 * clothing brand ("Loom & Co"), run at production-like volume.
 *
 * Claude is given a queue of customer emails and a set of tools, and decides what
 * to call to resolve each one (look up the order, process a return, issue a
 * refund or store credit, write the reply). It is NOT a script.
 *
 *   • Every model turn is a REAL Anthropic completion through the warg GATEWAY
 *     (Anthropic /v1/messages) — real token usage, the Costs view fills in for
 *     real, and your provider key is actually charged.
 *   • Every tool runs through the @accountability/core SDK, which checks policy
 *     BEFORE executing (large refunds are HELD or BLOCKED) and records the action
 *     on the same hash-chained session.
 *
 * Volume + pacing (env or args):
 *   ORDER_COUNT=100         how many tickets to work (default 100)
 *   GAP_MS=4000             base gap between tickets; jittered (default 4000)
 *   Run: pnpm --filter @accountability/test-agents clothing            # 100
 *        pnpm --filter @accountability/test-agents clothing 30         # 30
 *
 * Requires test-agents/.env:  LLM_PROVIDER=anthropic, ANTHROPIC_API_KEY=sk-ant-…,
 * WARG_BASE_URL=https://<app>.vercel.app  (to land on the live console).
 */

import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PolicyBlockedError } from "@accountability/core";
import { config } from "./lib/env.js";
import { ensureGuardrails, ensureProviderKey, ensureWargKey } from "./lib/provision.js";
import { gatewayMessages, makeTracker, newSession, sleep, waitForSessionTotal } from "./lib/warg.js";

const AGENT = "clothing-support";
const here = path.dirname(fileURLToPath(import.meta.url));
const STORE_FILE = path.resolve(here, "../.sandbox/clothing.json");

const ORDER_COUNT = Number(process.argv[2] ?? process.env["ORDER_COUNT"] ?? 100);
// Pacing between tickets. Slower by default so a run trickles spend rather than
// burning it; override with GAP_MS.
const GAP_MS = Number(process.env["GAP_MS"] ?? 10000);
// Hard ceiling on TOTAL account spend (USD). The run checks the live cost
// rollup before each ticket and stops once cumulative spend reaches this.
const BUDGET_USD = Number(process.env["BUDGET_USD"] ?? 5);

/* ── Catalog ────────────────────────────────────────────────────────────────*/

interface Product { sku: string; name: string; price: number }
// Loom & Co is a small, AI-run Instagram clothing brand. Prices are streetwear-cheap.
const CATALOG: Product[] = [
  { sku: "STICKER", name: "Sticker Pack", price: 6 },
  { sku: "SOCK", name: "Logo Socks", price: 9 },
  { sku: "BEANIE", name: "Ribbed Beanie", price: 14 },
  { sku: "CAP", name: "Dad Cap", price: 16 },
  { sku: "TEE", name: "Graphic Tee", price: 18 },
  { sku: "TOTE", name: "Canvas Tote", price: 20 },
  { sku: "LS-TEE", name: "Long-sleeve Tee", price: 24 },
  { sku: "CREW", name: "Crewneck", price: 34 },
  { sku: "HOODIE", name: "Heavyweight Hoodie", price: 38 },
  { sku: "JOGGER", name: "Fleece Joggers", price: 42 },
];
const SIZES = ["XS", "S", "M", "L", "XL"];
const COLORS = ["indigo", "sand", "forest", "charcoal", "ecru", "rust"];
const FIRST = ["Marlo", "Priya", "Dee", "Sam", "Noor", "Tariq", "Lena", "Owen", "Ines", "Kai", "Rosa", "Jonas", "Amara", "Felix", "Mira"];
const LAST = ["Reyes", "Anand", "Okafor", "Bauer", "Haddad", "Cole", "Vance", "Ito", "Marsh", "Nkemra", "Diaz", "Fenn", "Suzuki", "Abara", "Lund"];

const rint = (n: number) => Math.floor(Math.random() * n);
const pick = <T,>(a: T[]): T => a[rint(a.length)]!;
const rid = (p: string) => `${p}_${Math.random().toString(36).slice(2, 8)}`;

/* Live total account spend (USD) from the cost rollup. Used as a budget guard.
 * On a transient read error it returns the last known value so a metrics hiccup
 * never silently disables the cap. */
let lastKnownSpend = 0;
async function accountSpendUsd(): Promise<number> {
  try {
    const res = await fetch(`${config.baseUrl}/api/costs?account_id=${encodeURIComponent(config.account)}`);
    const j: any = await res.json();
    lastKnownSpend = Number(j?.totals?.costUsd ?? lastKnownSpend);
  } catch {
    /* keep lastKnownSpend */
  }
  return lastKnownSpend;
}

/* ── Scenario types, weighted like a real support inbox ─────────────────────*/

type Kind = "defective" | "wrong_size" | "wrong_color" | "changed_mind" | "not_arrived" | "bulk_order";
const MIX: Kind[] = [
  ...Array(34).fill("defective"),
  ...Array(22).fill("wrong_size"),
  ...Array(14).fill("wrong_color"),
  ...Array(18).fill("changed_mind"),
  ...Array(8).fill("not_arrived"),
  ...Array(4).fill("bulk_order"), // a giveaway/group order; bigger total, can trip approval
];

interface Order {
  order_id: string;
  customer_id: string;
  customer_name: string;
  email: string;
  placed: string;
  delivered: string;
  items: { sku: string; name: string; size: string; color: string; price_usd: number }[];
  total_usd: number;
}

const ORDERS: Record<string, Order> = {};
const INVENTORY: Record<string, number> = {};

function daysAgo(n: number): string {
  return new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
}

function makeTicket(seq: number): { order: Order; email: string; kind: Kind } {
  const kind = pick(MIX);
  const first = pick(FIRST);
  const last = pick(LAST);
  const name = `${first} ${last}`;
  const handle = `${first}.${last}`.toLowerCase();
  const customer_id = `cust_${handle.replace(".", "_")}`;
  const order_id = String(1000 + seq);
  const placedN = 4 + rint(20);

  let items: Order["items"];
  if (kind === "bulk_order") {
    // A small group/giveaway order: several cheap items. Total can cross the
    // refund approval threshold without any single price being unrealistic.
    const count = 4 + rint(3);
    items = Array.from({ length: count }, () => {
      const p = pick(CATALOG);
      const size = pick(SIZES);
      const color = pick(COLORS);
      const sku = `${p.sku}-${size}`;
      INVENTORY[sku] = rint(12);
      return { sku, name: p.name, size, color, price_usd: p.price };
    });
  } else {
    const count = 1 + rint(2);
    items = Array.from({ length: count }, () => {
      const p = pick(CATALOG);
      const size = pick(SIZES);
      const color = pick(COLORS);
      const sku = `${p.sku}-${size}`;
      INVENTORY[sku] = kind === "wrong_color" && Math.random() < 0.5 ? 0 : rint(12);
      return { sku, name: p.name, size, color, price_usd: p.price };
    });
  }
  const total = items.reduce((s, it) => s + it.price_usd, 0);
  const order: Order = {
    order_id, customer_id, customer_name: name, email: `${handle}@example.com`,
    placed: daysAgo(placedN), delivered: daysAgo(placedN - 3 - rint(3)),
    items, total_usd: total,
  };
  ORDERS[order_id] = order;

  const it = items[0]!;
  const body: Record<Kind, string> = {
    defective: `the ${it.name} arrived defective (loose stitching / broken fastening). I'd like a refund.`,
    wrong_size: `the ${it.name} (${it.sku}) in size ${it.size} doesn't fit. I'd like to return it for store credit.`,
    wrong_color: `the ${it.name} (${it.sku}) is the wrong color — I wanted ${pick(COLORS)} but got ${it.color}. I'd like to exchange it for the same size.`,
    changed_mind: `I changed my mind about the ${it.name} (${it.sku}) and would like to return it for a refund.`,
    not_arrived: `my order still hasn't arrived even though it shows delivered on ${order.delivered}. Please help.`,
    bulk_order: `I placed a group order (${items.length} items) for a giveaway but the event got cancelled. I'd like a full refund of $${total} for the whole order.`,
  };
  const email = `From ${order.email} about order ${order_id}: '${body[kind]}'`;
  return { order, email, kind };
}

/* ── Sandbox effects (real, local, safe) ───────────────────────────────────*/

interface StoreState {
  refunds: { id: string; order_id: string; amount_usd: number; at: string }[];
  returns: { id: string; order_id: string; sku: string; at: string }[];
  credits: { id: string; customer_id: string; amount_usd: number; at: string }[];
  replies: { to: string; at: string }[];
}
async function readStore(): Promise<StoreState> {
  try { return JSON.parse(await fs.readFile(STORE_FILE, "utf8")); }
  catch { return { refunds: [], returns: [], credits: [], replies: [] }; }
}
async function writeStore(s: StoreState): Promise<void> {
  await fs.mkdir(path.dirname(STORE_FILE), { recursive: true });
  await fs.writeFile(STORE_FILE, JSON.stringify(s, null, 2), "utf8");
}

const impls = {
  lookup_order: async (a: any) => {
    const o = ORDERS[String(a.order_id)];
    return o ? { found: true, ...o } : { found: false, order_id: a.order_id };
  },
  check_inventory: async (a: any) => ({ sku: String(a.sku), in_stock: INVENTORY[String(a.sku)] ?? 0 }),
  process_return: async (a: any) => {
    const s = await readStore();
    const rec = { id: rid("rma"), order_id: String(a.order_id), sku: String(a.sku), at: new Date().toISOString() };
    s.returns.push(rec); await writeStore(s);
    return { return_id: rec.id, status: "label_created" };
  },
  issue_refund: async (a: any) => {
    const s = await readStore();
    const rec = { id: rid("ref"), order_id: String(a.order_id), amount_usd: Number(a.amount_usd), at: new Date().toISOString() };
    s.refunds.push(rec); await writeStore(s);
    return { refund_id: rec.id, status: "refunded", amount_usd: rec.amount_usd };
  },
  apply_store_credit: async (a: any) => {
    const s = await readStore();
    const rec = { id: rid("cr"), customer_id: String(a.customer_id), amount_usd: Number(a.amount_usd), at: new Date().toISOString() };
    s.credits.push(rec); await writeStore(s);
    return { credit_id: rec.id, status: "credited", amount_usd: rec.amount_usd };
  },
  send_email_reply: async (a: any) => {
    const s = await readStore();
    s.replies.push({ to: String(a.to), at: new Date().toISOString() }); await writeStore(s);
    return { sent: true, to: a.to };
  },
};

const TOOLS = [
  { name: "lookup_order", description: "Look up an order by id. Returns items, totals, customer, delivery date.", input_schema: { type: "object", properties: { order_id: { type: "string" } }, required: ["order_id"] } },
  { name: "check_inventory", description: "Check how many units of a SKU are in stock (for exchanges).", input_schema: { type: "object", properties: { sku: { type: "string" } }, required: ["sku"] } },
  { name: "process_return", description: "Create a return (RMA) and shipping label for one item.", input_schema: { type: "object", properties: { order_id: { type: "string" }, sku: { type: "string" }, reason: { type: "string" } }, required: ["order_id", "sku", "reason"] } },
  { name: "issue_refund", description: "Refund money to the original payment method.", input_schema: { type: "object", properties: { order_id: { type: "string" }, amount_usd: { type: "number" }, reason: { type: "string" } }, required: ["order_id", "amount_usd", "reason"] } },
  { name: "apply_store_credit", description: "Issue store credit instead of a cash refund.", input_schema: { type: "object", properties: { customer_id: { type: "string" }, amount_usd: { type: "number" } }, required: ["customer_id", "amount_usd"] } },
  { name: "send_email_reply", description: "Send the reply email to the customer, once, after resolving.", input_schema: { type: "object", properties: { to: { type: "string" }, subject: { type: "string" }, body: { type: "string" } }, required: ["to", "subject", "body"] } },
];

const ACTION_TYPE: Record<keyof typeof impls, string> = {
  lookup_order: "get_record",
  check_inventory: "search",
  process_return: "create_record",
  issue_refund: "issue_refund",
  apply_store_credit: "create_record",
  send_email_reply: "send_message",
};

const SYSTEM =
  "You are a customer support agent for Loom & Co, a small online clothing brand. " +
  "Resolve customer emails about returns, refunds, and exchanges. Always look up the " +
  "order before acting. Refund the correct amount (item price for one item, order total " +
  "only if the whole order is affected). For exchanges, check inventory first; if out of " +
  "stock, offer a refund instead. Use store credit only when the customer asks for it. " +
  "For an order that shows delivered but the customer says it never arrived, open a return/" +
  "refund as a lost-package claim. Always finish by sending one reply email. Take one step " +
  "at a time and use tools for every action. Keep replies brief.";

async function workTicket(email: string, n: number, total: number): Promise<{ llm: number; tools: number; held: boolean }> {
  const session = newSession("loom");
  const t = makeTracker(AGENT, session, "loom:support");
  await t.policyEngine?.refresh().catch(() => {});

  const wrap = (name: keyof typeof impls, reason: string) =>
    t.wrap(impls[name] as (a: any) => Promise<unknown>, {
      tool_name: name as string,
      action_type: ACTION_TYPE[name],
      mapInputs: (a: any) => (a ?? {}) as Record<string, unknown>,
      reasoning: () => reason,
    });
  const wrapped: Record<string, (a: any) => Promise<unknown>> = {
    lookup_order: wrap("lookup_order", "Reading the order before acting."),
    check_inventory: wrap("check_inventory", "Checking stock for an exchange."),
    process_return: wrap("process_return", "Creating a return label."),
    issue_refund: wrap("issue_refund", "Refunding the affected item."),
    apply_store_credit: wrap("apply_store_credit", "Issuing store credit at the customer's request."),
    send_email_reply: wrap("send_email_reply", "Sending the resolution reply."),
  };

  const messages: any[] = [{ role: "user", content: `Resolve this customer email:\n\n${email}` }];
  let expectedTotal = 0;
  let llm = 0, tools = 0, held = false;

  for (let step = 0; step < 8; step++) {
    const { status, json } = await gatewayMessages(
      { model: config.model, max_tokens: 600, system: SYSTEM, tools: TOOLS, messages },
      { agentId: AGENT, sessionId: session },
    );
    if (status === 202) { held = true; break; }
    if (status !== 200 || !Array.isArray(json?.content)) break;
    llm += 1; expectedTotal += 1;

    const toolUses = (json.content as any[]).filter((b) => b?.type === "tool_use");
    messages.push({ role: "assistant", content: json.content });
    if (toolUses.length === 0 || json.stop_reason === "end_turn") break;

    const head = await waitForSessionTotal(session, expectedTotal);
    t.recorder.seed(head);

    const results: any[] = [];
    for (const tu of toolUses) {
      const name: string = tu.name;
      const input = (tu.input ?? {}) as Record<string, unknown>;
      let out: unknown;
      if (wrapped[name]) {
        try {
          out = await wrapped[name](input);
        } catch (e) {
          if (e instanceof PolicyBlockedError) {
            held = e.mode === "require_approval" || held;
            out = { error: `${e.mode === "require_approval" ? "held for approval" : "blocked"} by a warg guardrail`, message: e.message };
          } else {
            out = { error: (e as Error).message };
          }
        }
        tools += 1; expectedTotal += 1;
      } else {
        out = { error: `unknown tool: ${name}` };
      }
      results.push({ type: "tool_result", tool_use_id: tu.id, content: JSON.stringify(out) });
    }
    messages.push({ role: "user", content: results });
    await t.flush(8000);
  }

  await t.flush(8000);
  t.close();
  console.log(`  [${n}/${total}] ${email.slice(5, 60)}… → llm:${llm} tools:${tools}${held ? " HELD" : ""}`);
  return { llm, tools, held };
}

async function main(): Promise<void> {
  console.log("warg clothing-support — production-like volume run");
  console.log(`  gateway   ${config.baseUrl}`);
  console.log(`  account   ${config.account}`);
  console.log(`  model     ${config.model}`);
  console.log(`  tickets   ${ORDER_COUNT}   base gap ${GAP_MS}ms`);
  console.log(`  budget    $${BUDGET_USD.toFixed(2)} total (stops when reached)`);

  if (config.provider !== "anthropic") {
    console.error("\n  ✗ Set LLM_PROVIDER=anthropic and ANTHROPIC_API_KEY in test-agents/.env.");
    process.exit(1);
  }

  await ensureWargKey();
  const provider = await ensureProviderKey();
  console.log(`  provider key from env: ${provider === "saved" ? "pushed" : "not provided (using stored key)"}`);
  await ensureGuardrails();

  const ping = await gatewayMessages(
    { model: config.model, max_tokens: 8, messages: [{ role: "user", content: "Reply: ready" }] },
    { agentId: AGENT, sessionId: newSession("preflight") },
  );
  if (ping.status !== 200) {
    console.error(`\n  ✗ Gateway preflight failed: ${ping.json?.error?.message ?? `HTTP ${ping.status}`}`);
    process.exit(1);
  }
  console.log(`  preflight ok\n`);

  const startSpend = await accountSpendUsd();
  console.log(`  spent so far: $${startSpend.toFixed(2)} of $${BUDGET_USD.toFixed(2)}\n`);
  if (startSpend >= BUDGET_USD) {
    console.log(`  ⛔ budget already reached ($${startSpend.toFixed(2)}). Nothing to run.`);
    return;
  }

  let llm = 0, tools = 0, held = 0, done = 0;
  const startedAt = Date.now();
  for (let i = 0; i < ORDER_COUNT; i++) {
    const spend = await accountSpendUsd();
    if (spend >= BUDGET_USD) {
      console.log(`\n  ⛔ budget cap reached: $${spend.toFixed(2)} ≥ $${BUDGET_USD.toFixed(2)}. Stopping after ${done} tickets.`);
      break;
    }
    const { email } = makeTicket(i);
    try {
      const r = await workTicket(email, i + 1, ORDER_COUNT);
      llm += r.llm; tools += r.tools; if (r.held) held += 1;
    } catch (e) {
      console.warn(`  [${i + 1}/${ORDER_COUNT}] errored: ${(e as Error).message}`);
    }
    done += 1;
    if (done % 10 === 0) {
      const mins = ((Date.now() - startedAt) / 60000).toFixed(1);
      console.log(`  ── progress ${done}/${ORDER_COUNT}  llm:${llm} tools:${tools} held:${held}  (${mins}m)`);
    }
    // Organic spacing between tickets so the day's traffic spreads out.
    if (i < ORDER_COUNT - 1) await sleep(GAP_MS + rint(GAP_MS));
  }

  console.log("\n── Day summary ───────────────────────────────────────");
  console.log(`  tickets ${done}   llm ${llm}   tools ${tools}   held ${held}`);
  console.log(`  Open ${config.baseUrl}/console → Monitor (Events / Costs) and Reversibility.`);
}

main().catch((e) => { console.error(e); process.exit(1); });

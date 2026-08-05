/*
 * Shared, framework-free formatting helpers for events. Kept out of page.tsx so
 * both the Events grid and the Run timeline can use them without a circular
 * import. Pure functions only.
 */

import type { AgentEvent } from "@/app/console/types";

export function fmtTime(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export function fmtClock(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

/** Human duration between two ISO timestamps, e.g. "1.4s", "2m 03s", "3h 12m",
 *  "13 days", "—". Rolls up units so a long-lived session never reads as
 *  "18702m 32s" — past an hour the seconds stop mattering, past two days the
 *  minutes do too. */
export function fmtDuration(startIso: string, endIso: string): string {
  const ms = new Date(endIso).getTime() - new Date(startIso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return "—";
  if (ms < 1000) return `${ms}ms`;
  const s = ms / 1000;
  if (s < 60) return `${s.toFixed(s < 10 ? 1 : 0)}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${String(Math.round(s % 60)).padStart(2, "0")}s`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h}h ${String(m % 60).padStart(2, "0")}m`;
  const d = Math.round(h / 24);
  return `${d} days`;
}

/**
 * Which door captured this event: "gateway" (the LLM proxy), "mcp" (the MCP
 * proxy / stdio wrapper), or "sdk" (in-process capture). Derived from
 * metadata.gateway: the gateway stamps its provider name, the MCP door stamps
 * "mcp", SDK-ingested events carry no gateway key.
 */
export function captureDoor(e: {
  metadata?: Record<string, unknown> | null;
}): "gateway" | "mcp" | "sdk" {
  const g = (e.metadata as { gateway?: unknown } | null | undefined)?.gateway;
  if (typeof g !== "string" || g.length === 0) return "sdk";
  return g === "mcp" ? "mcp" : "gateway";
}

export function summarize(e: AgentEvent): string {
  if (e.action_type === "llm_completion") {
    return e.reasoning?.trim() ? truncate(e.reasoning.trim(), 96) : "model decision";
  }
  const target = e.tool_name ?? "action";
  const bits = Object.entries(e.inputs ?? {})
    .filter(([k]) => k !== "account_id")
    .slice(0, 2)
    .map(([k, v]) => `${k}=${short(v)}`)
    .join(", ");
  return bits ? `${target}(${truncate(bits, 76)})` : target;
}

/* ── Plain-English narrative ──────────────────────────────────────────
 * A full-sentence description of what an event actually did, for the detail
 * view. Generic across agents: it humanizes the tool/action, pulls the few
 * inputs that matter (amount, order, recipient), and frames it by status
 * (completed / blocked / held / failed). */

const ACTION_PHRASE: Record<string, { inf: string; past: string }> = {
  issue_refund: { inf: "to issue a refund", past: "issued a refund" },
  process_return: { inf: "to process a return", past: "processed a return" },
  apply_store_credit: { inf: "to apply store credit", past: "applied store credit" },
  send_email_reply: { inf: "to send an email reply", past: "sent an email reply" },
  send_message: { inf: "to send a message", past: "sent a message" },
  lookup_order: { inf: "to look up an order", past: "looked up an order" },
  check_inventory: { inf: "to check inventory", past: "checked inventory" },
  create_record: { inf: "to create a record", past: "created a record" },
  charge: { inf: "to charge a card", past: "charged a card" },
};

function humanizeAction(key: string): { inf: string; past: string } {
  const words = key.replace(/[_-]+/g, " ").trim() || "an action";
  return { inf: `to run ${words}`, past: `ran ${words}` };
}

function fmtUsd(v: unknown): string | null {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  if (!Number.isFinite(n)) return null;
  return `$${n.toFixed(2)}`;
}

function pick(obj: Record<string, unknown>, keys: string[]): unknown {
  for (const k of keys) if (obj?.[k] !== undefined && obj[k] !== null) return obj[k];
  return undefined;
}

/** A trailing clause like " of $29.00 for order 1042" (leading space included). */
function actionDetail(e: AgentEvent): string {
  const inp = e.inputs ?? {};
  const out = e.outcome ?? {};
  const parts: string[] = [];

  const amount = fmtUsd(pick(inp, ["amount_usd", "amount", "total", "value"]) ?? pick(out, ["amount_usd", "amount"]));
  if (amount) parts.push(`of ${amount}`);

  const order = pick(inp, ["order_id", "order", "orderId", "order_number"]);
  if (order !== undefined) parts.push(`for order ${short(order)}`);

  const sku = pick(inp, ["sku", "product", "product_id", "item"]);
  if (sku !== undefined && order === undefined) parts.push(`for ${short(sku)}`);

  const to = pick(inp, ["to", "recipient", "customer", "email", "customer_email"]);
  if (to !== undefined && /send|email|message|reply/.test((e.tool_name ?? e.action_type ?? ""))) {
    parts.push(`to ${short(to)}`);
  }

  return parts.length ? ` ${parts.join(" ")}` : "";
}

export function describeEvent(e: AgentEvent): string {
  const agent = e.agent_id;

  if (e.action_type === "llm_completion") {
    const r = e.reasoning?.trim();
    if (e.status === "blocked") return `${agent} called the model, but a guardrail policy blocked the result before it was used.`;
    return r
      ? `${agent} called the model, which decided: “${truncate(r, 160)}”`
      : `${agent} called the model to decide its next step.`;
  }

  const key = (e.tool_name ?? e.action_type ?? "").toLowerCase();
  const phrase = ACTION_PHRASE[key] ?? humanizeAction(key);
  const detail = actionDetail(e);

  switch (e.status) {
    case "completed":
      return `${agent} ${phrase.past}${detail}. The action ran and was recorded as evidence.`;
    case "blocked":
      return `${agent} tried ${phrase.inf}${detail}, but a guardrail policy blocked it before it ran.`;
    case "pending":
      return `${agent} requested approval ${phrase.inf}${detail}. It is held until a person approves or denies it.`;
    case "failed":
      return `${agent} tried ${phrase.inf}${detail}, but the action did not complete.`;
    default:
      return `${agent} ${phrase.past}${detail}.`;
  }
}

/**
 * The salient business quantity for an action, as a prominent fact line:
 * "$4,200.00 · order #1188 · refund". Returns null when no money/order/customer
 * is present (so the panel can omit the line entirely). Reuses the same field
 * detection as describeEvent so the wedge (money-moving actions) reads loud.
 */
export function impactLine(e: AgentEvent): string | null {
  const inp = e.inputs ?? {};
  const out = e.outcome ?? {};
  const parts: string[] = [];

  const amountRaw = pick(inp, ["amount_usd", "amount", "total", "value"]) ?? pick(out, ["amount_usd", "amount", "total"]);
  const amountNum =
    typeof amountRaw === "number" ? amountRaw : typeof amountRaw === "string" ? Number(amountRaw) : NaN;
  if (Number.isFinite(amountNum)) {
    parts.push(amountNum.toLocaleString("en-US", { style: "currency", currency: "USD" }));
  }

  const order = pick(inp, ["order_id", "order", "orderId", "order_number"]);
  if (order !== undefined) parts.push(`order #${short(order)}`);

  const customer = pick(inp, ["customer", "customer_id", "customer_email"]);
  if (customer !== undefined) parts.push(`customer ${short(customer)}`);

  if (parts.length === 0) return null;

  // Trailing tag: the action itself, humanized (e.g. "issue refund").
  const key = (e.tool_name ?? e.action_type ?? "").replace(/[_-]+/g, " ").trim();
  if (key && key !== "tool call" && key !== "llm completion") parts.push(key);

  return parts.join(" · ");
}

export function short(v: unknown): string {
  if (v === null || v === undefined) return "null";
  if (typeof v === "object") return Array.isArray(v) ? `[${v.length}]` : "{…}";
  return truncate(String(v), 30);
}

export function truncate(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

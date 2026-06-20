/**
 * SHOPIFY CONNECTOR — compensable commerce inverses.
 *
 *   • refund_order      — reverses an order/charge (POST a refund for the order).
 *   • restock_inventory — reverses an inventory decrement by adjusting the level
 *                         back up by the same quantity.
 *
 * Acts against the customer's own shop with their Admin API access token. The
 * shop domain is part of the customer's connector config, so the API base is
 * built per-customer (or overridden by WARG_SHOPIFY_API_BASE for a dev sandbox).
 */

import type { CompensationContext, CompensationResult } from "@accountability/core";
import { performHttpPlan, str } from "./http";
import type { CompensationPlan, Connector, ConnectorRuntime, InverseOutcome } from "./types";

function id(ctx: CompensationContext, ...keys: string[]): string | null {
  const inputs = ctx.compensation.inputs ?? {};
  const original = (ctx.original?.inputs ?? {}) as Record<string, unknown>;
  for (const k of keys) {
    const v = str(inputs[k]) ?? str(original[k]);
    if (v) return v;
  }
  return null;
}

function quantity(ctx: CompensationContext): number | null {
  const inputs = ctx.compensation.inputs ?? {};
  const original = (ctx.original?.inputs ?? {}) as Record<string, unknown>;
  const raw = inputs.quantity ?? inputs.qty ?? original.quantity ?? original.qty;
  if (typeof raw === "number" && Number.isInteger(raw) && raw > 0) return raw;
  return null;
}

function refundOrderPlan(ctx: CompensationContext): InverseOutcome {
  const orderId = id(ctx, "order_id", "order", "id");
  if (!orderId) return { decline: "Shopify needs the order id to refund it." };
  return {
    summary: "shopify.refund_order",
    destructive: true,
    request: {
      method: "POST",
      path: `/orders/${encodeURIComponent(orderId)}/refunds.json`,
      // notify:false keeps the compensation silent; restock is a separate inverse.
      json: { refund: { notify: false, note: `warg compensation ${ctx.idempotency_key}` } },
      outcome: { shopify_order_id: orderId },
      idField: "shopify_refund_id",
    },
  };
}

function restockPlan(ctx: CompensationContext): InverseOutcome {
  const inventoryItemId = id(ctx, "inventory_item_id", "inventory_item");
  const locationId = id(ctx, "location_id", "location");
  const qty = quantity(ctx);
  if (!inventoryItemId || !locationId || qty === null) {
    return {
      decline: "Shopify needs inventory_item_id, location_id, and a quantity to restock.",
    };
  }
  return {
    summary: "shopify.restock_inventory",
    destructive: false,
    request: {
      method: "POST",
      path: `/inventory_levels/adjust.json`,
      json: {
        location_id: locationId,
        inventory_item_id: inventoryItemId,
        available_adjustment: qty,
      },
      outcome: { shopify_inventory_item_id: inventoryItemId, restocked: qty },
    },
  };
}

export const shopifyConnector: Connector = {
  id: "shopify",
  name: "Shopify",
  category: "Payments",
  capabilities: ["compensates", "captures"],
  apiBaseEnv: "WARG_SHOPIFY_API_BASE",
  credentialKeys: ["shop", "access_token"],
  // One-click OAuth: the granted token populates `access_token`; the shop domain
  // comes from Nango's connection_config subdomain, normalized to a full domain.
  // Both land in the same encrypted config a pasted token + shop would write.
  auth: {
    kind: "oauth2",
    provider: "shopify",
    scopes: ["read_orders", "write_orders", "write_inventory"],
    tokenMapping: {
      access_token: "credentials.access_token",
      shop: "connection_config.subdomain",
    },
    normalize(config) {
      const shop = config.shop;
      if (shop && !shop.includes(".")) config.shop = `${shop}.myshopify.com`;
      return config;
    },
  },
  actions: [
    { type: "refund_order", compensable: true, destructive: true, inverse: refundOrderPlan },
    {
      type: "restock_inventory",
      compensable: true,
      destructive: false,
      inverse: restockPlan,
    },
  ],

  async perform(
    plan: CompensationPlan,
    ctx: CompensationContext,
    runtime: ConnectorRuntime,
  ): Promise<CompensationResult> {
    const base =
      runtime.apiBase ||
      `https://${runtime.credentials.shop}/admin/api/2024-01`;
    return performHttpPlan(plan, {
      connectorName: "Shopify",
      apiBase: base,
      headers: { "x-shopify-access-token": runtime.credentials.access_token ?? "" },
      idempotencyKey: ctx.idempotency_key,
      fetchImpl: runtime.fetchImpl,
    });
  },
};

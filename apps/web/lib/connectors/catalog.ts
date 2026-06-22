/**
 * CONNECTOR CATALOG — what the console shows, honestly.
 *
 * Capability labels for NATIVE connectors are derived from their real
 * descriptors (capabilityLabels), so a card can never claim something the
 * connector cannot do. Coming-soon cards carry exactly one label — "Coming
 * soon" — and never pretend to execute. The universal MCP proxy is listed
 * separately: anything without a native connector is still captured and
 * governed through it.
 *
 * This module is presentational data only (no secrets, no I/O). The console
 * connectors page renders from it.
 */

import { connectorById } from "./registry";
import type { Connector, ConnectorCapability, ConnectorCategory } from "./types";

/** The honest, fixed label vocabulary. */
export const CAPABILITY_LABEL: Record<ConnectorCapability, string> = {
  compensates: "Executes undo",
  captures: "Captures actions",
  "routes-approvals": "Routes approvals",
  "mcp-only": "Captures via MCP",
};

/** Labels for a native connector, straight from its descriptor (cannot lie). */
export function capabilityLabels(connector: Connector): string[] {
  return connector.capabilities.map((c) => CAPABILITY_LABEL[c]);
}

export type CatalogStatus = "configurable" | "soon";
export type CatalogDrawer =
  | "stripe"
  | "slack"
  | "webhook"
  | "runtime"
  | "github"
  | "shopify"
  | "postgres";

export interface CatalogCard {
  /** BrandMark name (must have a real logo in brand-marks). */
  name: string;
  category: ConnectorCategory;
  description: string;
  status: CatalogStatus;
  /** Honest capability labels (single "Coming soon" for soon cards). */
  labels: string[];
  drawer?: CatalogDrawer;
  /** Native descriptor id, when this card is backed by a real connector. */
  connectorId?: string;
  /** True when the connector supports one-click OAuth (api-key paste is the fallback). */
  oauth?: boolean;
  /** Label for the secondary action on an OAuth card (defaults to "Use API key"). */
  secondaryLabel?: string;
}

/** Build a configurable card whose labels come from a real connector descriptor. */
function native(
  connectorId: string,
  name: string,
  description: string,
  drawer: CatalogDrawer,
): CatalogCard {
  const connector = connectorById(connectorId);
  const labels = connector ? capabilityLabels(connector) : [];
  return {
    name,
    category: connector?.category ?? "Developer",
    description,
    status: "configurable",
    labels,
    drawer,
    connectorId,
    oauth: connector?.auth?.kind === "oauth2",
  };
}

/**
 * An OAuth-only native card: one-click Connect with no API-key paste fallback
 * (Composio holds the connection; there is nothing to paste). No drawer, so the
 * console renders Connect / Reconnect / Disconnect straight from the card.
 */
function nativeOAuth(connectorId: string, name: string, description: string): CatalogCard {
  const connector = connectorById(connectorId);
  const labels = connector ? capabilityLabels(connector) : [];
  return {
    name,
    category: connector?.category ?? "Productivity",
    description,
    status: "configurable",
    labels,
    connectorId,
    oauth: true,
  };
}

function soon(name: string, category: ConnectorCategory, description: string): CatalogCard {
  return { name, category, description, status: "soon", labels: ["Coming soon"] };
}

/**
 * Functional, non-descriptor connectors (approvals routing + the SDK/webhook
 * execution arms). Their labels are hand-set because they are platform
 * primitives rather than external-system descriptors, but they are still real.
 */
/**
 * Slack carries two orthogonal arms under one card. The PRIMARY action is
 * one-click Composio OAuth (the outbound connector: post a message on undo,
 * delete one it posted). The SECONDARY action opens the approvals setup drawer
 * (inbound: Approve/Deny cards), which needs a signing secret Composio does not
 * grant. Both share the same "slack" provider row and coexist.
 */
export const SLACK_CARD: CatalogCard = {
  ...native(
    "slack",
    "Slack",
    "Post a notice on undo, delete a message it posted, or route approvals to a channel.",
    "slack",
  ),
  secondaryLabel: "Approvals setup",
};

/**
 * The universal connector. Anything without a native connector is still
 * captured and governed through the MCP proxy — so breadth is never a wall.
 */
export const MCP_UNIVERSAL = {
  name: "MCP proxy",
  title: "Any MCP server",
  description:
    "The universal connector. Any tool reachable over MCP is captured and governed, and a declared inverse tool runs the undo. No native connector required.",
  labels: [CAPABILITY_LABEL["mcp-only"], CAPABILITY_LABEL["routes-approvals"], CAPABILITY_LABEL.compensates],
} as const;

/** The native, descriptor-backed connectors shipped on the platform. */
export const NATIVE_CARDS: CatalogCard[] = [
  native("stripe", "Stripe", "Refund charges, cancel subscriptions, debit balances with a restricted key.", "stripe"),
  native("github", "GitHub", "Close pull requests and issues it opened; delete branches it created.", "github"),
  native("shopify", "Shopify", "Refund orders and restock inventory with your Admin API token.", "shopify"),
  native("postgres", "Postgres", "Restore rows inside a transaction from captured prior state. Refuses without it.", "postgres"),
  nativeOAuth("googlesheets", "Google Sheets", "Clear an appended range or restore captured prior cell values. Refuses without coordinates."),
  nativeOAuth("gmail", "Gmail", "Send a follow-up correction to the same recipient when an email send is undone."),
];

/** Honest roadmap cards — every one shows its real product logo, none pretend to
 * execute (single "Coming soon" label). Grouped to fill each category cleanly. */
export const SOON_CARDS: CatalogCard[] = [
  // Communication
  soon("Twilio", "Communication", "Send SMS notifications for held actions."),
  soon("SendGrid", "Communication", "Email approvers when an action is held."),
  soon("Zendesk", "Communication", "Open and resolve tickets on compensation."),
  soon("Intercom", "Communication", "Reopen or close conversations on undo."),
  soon("Discord", "Communication", "Post approval prompts to a channel."),
  soon("Mailchimp", "Communication", "Unschedule or revert sent campaigns."),
  // Developer
  soon("Linear", "Developer", "Reopen or cancel issues on undo."),
  soon("Jira", "Developer", "Transition issues back on compensation."),
  soon("GitLab", "Developer", "Close merge requests and revert pushes."),
  soon("Zapier", "Developer", "Trigger an inverse Zap on compensation."),
  // Infrastructure
  soon("AWS", "Infrastructure", "Roll back infrastructure changes."),
  soon("Datadog", "Infrastructure", "Mute and resolve monitors on undo."),
  soon("Sentry", "Infrastructure", "Resolve or unresolve issues on undo."),
  soon("PagerDuty", "Infrastructure", "Resolve incidents on compensation."),
  // Productivity
  soon("Notion", "Productivity", "Archive or restore pages on undo."),
  soon("Airtable", "Productivity", "Revert row and field edits."),
  soon("Asana", "Productivity", "Reopen or delete tasks on undo."),
  soon("Trello", "Productivity", "Restore cards moved or archived."),
  soon("ClickUp", "Productivity", "Revert task status changes."),
  soon("Calendly", "Productivity", "Cancel scheduled events on undo."),
  // Data
  soon("MongoDB", "Data", "Restore documents from captured prior state."),
  // CRM
  soon("HubSpot", "CRM", "Reverse contact and deal updates."),
  soon("Salesforce", "CRM", "Roll back records and opportunities."),
  // Payments
  soon("QuickBooks", "Payments", "Void invoices and refund payments."),
];

/*
 * INTEGRATION ENTRIES - the single source for the /integrations surface and its
 * per-connector pages. Built straight from the connector catalog and registry
 * descriptors so names, capability labels, and the executable inverses can never
 * drift from what the platform actually does. The marketing grid, featured
 * cards, hero, and /integrations/[slug] pages all read from here.
 */

import { connectorById } from "./connectors/registry";
import { NATIVE_CARDS, SLACK_CARD, SOON_CARDS, type CatalogCard } from "./connectors/catalog";

export interface IntegrationEntry {
  /** URL slug: the connector id when live, else a slugified name. */
  slug: string;
  /** BrandMark/ConnectorLogo name (must have a real logo). */
  name: string;
  category: string;
  description: string;
  status: "live" | "soon";
  /** Honest capability labels (single "Coming soon" for roadmap entries). */
  labels: string[];
  /** Native descriptor id when backed by a real connector. */
  connectorId?: string;
  /** The compensating action types the connector can execute (its inverses). */
  actionTypes: string[];
  /** One-click OAuth connector (vs api-key paste). */
  oauth: boolean;
}

/** One shared page container: same max-width + horizontal padding everywhere. */
export const CONTAINER = "mx-auto w-full max-w-6xl px-5 lg:px-8";

function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function fromCard(card: CatalogCard): IntegrationEntry {
  const connector = card.connectorId ? connectorById(card.connectorId) : null;
  return {
    slug: card.connectorId ?? slugify(card.name),
    name: card.name,
    category: card.category,
    description: card.description,
    status: card.status === "soon" ? "soon" : "live",
    labels: card.labels,
    connectorId: card.connectorId,
    actionTypes: connector ? connector.actions.map((a) => a.type) : [],
    oauth: Boolean(card.oauth),
  };
}

/** Live, descriptor-backed connectors (Stripe, GitHub, Shopify, Postgres, Sheets, Gmail, Slack). */
export const LIVE_INTEGRATIONS: IntegrationEntry[] = [...NATIVE_CARDS, SLACK_CARD].map(fromCard);

/** Roadmap connectors: a lighter "coming soon" page, no fake connect. */
export const SOON_INTEGRATIONS: IntegrationEntry[] = SOON_CARDS.map(fromCard);

export const ALL_INTEGRATIONS: IntegrationEntry[] = [...LIVE_INTEGRATIONS, ...SOON_INTEGRATIONS];

/** The three flagship connectors featured at the top of the page. */
export const FEATURED_SLUGS = ["stripe", "github", "shopify"] as const;

export function integrationBySlug(slug: string): IntegrationEntry | null {
  return ALL_INTEGRATIONS.find((e) => e.slug === slug) ?? null;
}

/** Humanize a descriptor action type for display: "delete_slack_message" -> "Delete slack message". */
export function humanizeAction(actionType: string): string {
  const s = actionType.replace(/_/g, " ").trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

"use client";

/*
 * Brand marks, real, full-color product logos on a crisp white app-icon tile
 * (the marketplace standard: Vercel/Raycast/Linear integration grids). Logos
 * come from Simple Icons where they ship one; the brands Simple Icons drops for
 * trademark reasons (Slack, Twilio, SendGrid, Salesforce, AWS, OpenAI) render
 * their OFFICIAL multi-color mark from brand-logos.tsx. There is no lettered
 * fallback for a cited service, every external product shows its real logo.
 */

import {
  SiStripe,
  SiShopify,
  SiZendesk,
  SiGithub,
  SiGmail,
  SiPostgresql,
  SiNotion,
  SiGooglesheets,
  SiHubspot,
  SiLinear,
  SiAnthropic,
  SiN8n,
  SiGitlab,
  SiJira,
  SiAirtable,
  SiIntercom,
  SiMongodb,
  SiDatadog,
  SiAsana,
  SiTrello,
  SiClickup,
  SiMailchimp,
  SiSentry,
  SiPagerduty,
  SiCalendly,
  SiQuickbooks,
  SiZapier,
  SiDiscord,
} from "@icons-pack/react-simple-icons";
import type { ComponentType } from "react";
import { cn } from "@/lib/utils";
import { OFFICIAL_LOGOS, type LogoProps } from "./brand-logos";

// Loose enough to accept both Phosphor (ForwardRef) and Simple Icons components.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type IconCmp = React.ComponentType<any>;

interface Brand {
  /** Single-color Simple Icon, tinted with the brand color. */
  icon?: IconCmp;
  /** Official full-color logo component (wins over `icon` when present). */
  logo?: ComponentType<LogoProps>;
  /** Brand color, used for the single-color Simple Icon. */
  color: string;
}

/* Each entry renders the brand's real product mark in its own color. */
export const BRAND: Record<string, Brand> = {
  Stripe: { icon: SiStripe as IconCmp, color: "#635BFF" },
  Slack: { logo: OFFICIAL_LOGOS.Slack, color: "#611F69" },
  Shopify: { icon: SiShopify as IconCmp, color: "#5E8E3E" },
  Twilio: { logo: OFFICIAL_LOGOS.Twilio, color: "#F22F46" },
  SendGrid: { logo: OFFICIAL_LOGOS.SendGrid, color: "#1A82E2" },
  Zendesk: { icon: SiZendesk as IconCmp, color: "#03363D" },
  GitHub: { icon: SiGithub as IconCmp, color: "#181717" },
  AWS: { logo: OFFICIAL_LOGOS.AWS, color: "#FF9900" },
  Postgres: { icon: SiPostgresql as IconCmp, color: "#4169E1" },
  Notion: { icon: SiNotion as IconCmp, color: "#0F0F0F" },
  "Google Sheets": { icon: SiGooglesheets as IconCmp, color: "#0F9D58" },
  Gmail: { icon: SiGmail as IconCmp, color: "#EA4335" },
  HubSpot: { icon: SiHubspot as IconCmp, color: "#FF7A59" },
  Salesforce: { logo: OFFICIAL_LOGOS.Salesforce, color: "#00A1E0" },
  Linear: { icon: SiLinear as IconCmp, color: "#5E6AD2" },
  Anthropic: { icon: SiAnthropic as IconCmp, color: "#D97757" },
  n8n: { icon: SiN8n as IconCmp, color: "#EA4B71" },
  OpenAI: { logo: OFFICIAL_LOGOS.OpenAI, color: "#000000" },
  GitLab: { icon: SiGitlab as IconCmp, color: "#FC6D26" },
  Jira: { icon: SiJira as IconCmp, color: "#0052CC" },
  Airtable: { icon: SiAirtable as IconCmp, color: "#18BFFF" },
  Intercom: { icon: SiIntercom as IconCmp, color: "#1F8DED" },
  MongoDB: { icon: SiMongodb as IconCmp, color: "#47A248" },
  Datadog: { icon: SiDatadog as IconCmp, color: "#632CA6" },
  Asana: { icon: SiAsana as IconCmp, color: "#F06A6A" },
  Trello: { icon: SiTrello as IconCmp, color: "#0052CC" },
  ClickUp: { icon: SiClickup as IconCmp, color: "#7B68EE" },
  Mailchimp: { icon: SiMailchimp as IconCmp, color: "#332E2E" },
  Sentry: { icon: SiSentry as IconCmp, color: "#362D59" },
  PagerDuty: { icon: SiPagerduty as IconCmp, color: "#06AC38" },
  Calendly: { icon: SiCalendly as IconCmp, color: "#006BFF" },
  QuickBooks: { icon: SiQuickbooks as IconCmp, color: "#2CA01C" },
  Zapier: { icon: SiZapier as IconCmp, color: "#FF4F00" },
  Discord: { icon: SiDiscord as IconCmp, color: "#5865F2" },
};

/*
 * Logo Link (Context.dev) is the source for external brand logos. Most domains
 * derive from the brand name (slug + ".com"); these are the exceptions, either a
 * non-".com" domain, or `null` to skip Logo Link where the bundled mark reads
 * better (Google sub-brands resolve to the generic Google logo by domain).
 */
const LOGO_DOMAIN_OVERRIDES: Record<string, string | null> = {
  Postgres: "postgresql.org",
  Linear: "linear.app",
  Sentry: "sentry.io",
  Notion: "notion.so",
  AWS: "aws.amazon.com",
  Jira: "atlassian.com",
  Datadog: "datadoghq.com",
  QuickBooks: "quickbooks.intuit.com",
  Gmail: "gmail.com",
  // Logo Link has no clean Google Sheets icon by domain (sheets/workspace
  // resolve to Gmail's envelope, docs to the generic Google "G"), so Sheets
  // keeps its bundled official mark.
  "Google Sheets": null,
};

/** The domain Logo Link should fetch for a brand name, or null to skip it. */
export function logoDomainFor(name: string): string | null {
  if (name in LOGO_DOMAIN_OVERRIDES) return LOGO_DOMAIN_OVERRIDES[name];
  const slug = name.toLowerCase().replace(/[^a-z0-9]/g, "");
  return slug ? `${slug}.com` : null;
}

/*
 * An app-icon tile. Two framings:
 *   • "sm" / "md", the white app-icon tile (used inside drawers).
 *   • "card", the catalog-grid frame: an identical 32px hairline square
 *                   (8px radius, no shadow), same optical glyph size for every
 *                   connector, so a grid of brands reads as one calm system
 *                   rather than a ransom note of mismatched logos.
 *
 * External brand logos come from Context.dev Logo Link: when
 * NEXT_PUBLIC_LOGOLINK_KEY is set and the brand has a domain, the live CDN logo
 * is embedded as an <img>, with the bundled Simple Icon / official mark kept
 * UNDERNEATH as a graceful fallback if the image fails. Internal glyph marks
 * (the SDK / MCP / webhook tiles, which pass `icon`) never use Logo Link.
 */
export function BrandMark({
  name,
  icon,
  color,
  size = "md",
}: {
  name: string;
  /** Override the registry icon (used for non-brand marks like the SDK). */
  icon?: IconCmp;
  /** Override the registry color. */
  color?: string;
  size?: "sm" | "md" | "card";
}) {
  const brand = BRAND[name];
  const Logo = !icon ? brand?.logo : undefined;
  const Icon = icon ?? brand?.icon;
  const c = color ?? brand?.color ?? "#6B7280";

  const logoLinkId = process.env.NEXT_PUBLIC_LOGOLINK_KEY;
  const domain = !icon ? logoDomainFor(name) : null;
  const useLogoLink = Boolean(domain && logoLinkId);

  // Fallback glyph fills more of the tile so a bundled mark (e.g. Sheets) reads
  // at a similar size to the full-bleed Logo Link app-icons next to it.
  const glyphSize = size === "card" ? 20 : size === "sm" ? 18 : 23;
  const glyph = Logo ? (
    <Logo size={glyphSize} color={c} />
  ) : Icon ? (
    <Icon size={glyphSize} color={c} />
  ) : (
    <span className="font-semibold leading-none" style={{ color: c, fontSize: glyphSize - 4 }}>
      {name.charAt(0).toUpperCase()}
    </span>
  );

  const frame =
    size === "card"
      ? "h-8 w-8 rounded-control border border-border bg-card"
      : size === "sm"
        ? "h-7 w-7 rounded-[7px] bg-white shadow-sm ring-1 ring-black/[0.06]"
        : "h-9 w-9 rounded-[9px] bg-white shadow-sm ring-1 ring-black/[0.06]";

  return (
    <span
      className={cn("relative grid shrink-0 place-items-center overflow-hidden", frame)}
      style={{ color: c }}
    >
      <span aria-hidden className="absolute inset-0 grid place-items-center">
        {glyph}
      </span>
      {useLogoLink && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`https://logos.context.dev/?publicClientId=${logoLinkId}&domain=${domain}`}
            alt={`${name} logo`}
            loading="lazy"
            className="absolute inset-0 h-full w-full object-cover"
            onError={(e) => {
              e.currentTarget.style.display = "none";
            }}
          />
        </>
      )}
    </span>
  );
}

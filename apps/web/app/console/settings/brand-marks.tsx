"use client";

/*
 * Brand marks — real, full-color product logos on a crisp white app-icon tile
 * (the marketplace standard: Vercel/Raycast/Linear integration grids). Logos
 * come from Simple Icons where they ship one; the brands Simple Icons drops for
 * trademark reasons (Slack, Twilio, SendGrid, Salesforce, AWS, OpenAI) render
 * their OFFICIAL multi-color mark from brand-logos.tsx. There is no lettered
 * fallback for a cited service — every external product shows its real logo.
 */

import {
  SiStripe,
  SiShopify,
  SiZendesk,
  SiGithub,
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
};

/* A crisp app-icon tile. White in both themes so colored and near-black logos
 * stay legible, with a hairline ring + soft shadow for depth. */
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
  size?: "sm" | "md";
}) {
  const brand = BRAND[name];
  const Logo = !icon ? brand?.logo : undefined;
  const Icon = icon ?? brand?.icon;
  const c = color ?? brand?.color ?? "#6B7280";
  const tile = size === "sm" ? "h-7 w-7 rounded-[7px]" : "h-9 w-9 rounded-[9px]";
  const glyph = size === "sm" ? 15 : 19;
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center bg-white shadow-sm ring-1 ring-black/[0.06]",
        tile,
      )}
      style={{ color: c }}
    >
      {Logo ? (
        <Logo size={glyph} color={c} />
      ) : Icon ? (
        <Icon size={glyph} color={c} />
      ) : (
        <span className="font-semibold leading-none" style={{ color: c, fontSize: glyph - 4 }}>
          {name.charAt(0).toUpperCase()}
        </span>
      )}
    </span>
  );
}

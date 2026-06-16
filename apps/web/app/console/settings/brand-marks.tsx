"use client";

/*
 * Brand marks — real, colored product logos on a crisp white app-icon tile
 * (the marketplace standard: Vercel/Raycast integration grids). Logos come from
 * Simple Icons where they exist; brands Simple Icons does not ship for trademark
 * reasons (Slack, Twilio, SendGrid, Salesforce, AWS, OpenAI) fall back to a
 * lettered tile tinted with the brand color, so the catalog never shows a broken
 * or grey blank.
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
} from "@icons-pack/react-simple-icons";
import { SlackLogo } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

// Loose enough to accept both Phosphor (ForwardRef) and Simple Icons components.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type IconCmp = React.ComponentType<any>;

interface Brand {
  icon?: IconCmp;
  /** Brand color, used for the logo (and the lettered fallback). */
  color: string;
}

/* Each entry uses the brand's own color so the mark reads as the real product. */
export const BRAND: Record<string, Brand> = {
  Stripe: { icon: SiStripe as IconCmp, color: "#635BFF" },
  Slack: { icon: SlackLogo as IconCmp, color: "#611F69" },
  Shopify: { icon: SiShopify as IconCmp, color: "#5E8E3E" },
  Twilio: { color: "#F22F46" },
  SendGrid: { color: "#1A82E2" },
  Zendesk: { icon: SiZendesk as IconCmp, color: "#03363D" },
  GitHub: { icon: SiGithub as IconCmp, color: "#181717" },
  AWS: { color: "#FF9900" },
  Postgres: { icon: SiPostgresql as IconCmp, color: "#4169E1" },
  Notion: { icon: SiNotion as IconCmp, color: "#0F0F0F" },
  "Google Sheets": { icon: SiGooglesheets as IconCmp, color: "#0F9D58" },
  HubSpot: { icon: SiHubspot as IconCmp, color: "#FF7A59" },
  Salesforce: { color: "#00A1E0" },
  Linear: { icon: SiLinear as IconCmp, color: "#5E6AD2" },
  Anthropic: { icon: SiAnthropic as IconCmp, color: "#D97757" },
  n8n: { icon: SiN8n as IconCmp, color: "#EA4B71" },
  OpenAI: { color: "#10A37F" },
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
  const Icon = icon ?? brand?.icon;
  const c = color ?? brand?.color ?? "#6B7280";
  const tile =
    size === "sm" ? "h-7 w-7 rounded-[7px]" : "h-9 w-9 rounded-[9px]";
  const glyph = size === "sm" ? 15 : 19;
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center bg-white shadow-sm ring-1 ring-black/[0.06]",
        tile,
      )}
    >
      {Icon ? (
        <Icon size={glyph} color={c} />
      ) : (
        <span
          className="font-semibold leading-none"
          style={{ color: c, fontSize: glyph - 4 }}
        >
          {name.charAt(0).toUpperCase()}
        </span>
      )}
    </span>
  );
}

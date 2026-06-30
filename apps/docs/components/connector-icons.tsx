import type { ReactNode } from "react";
import {
  SiStripe,
  SiGithub,
  SiShopify,
  SiPostgresql,
  SiGmail,
  SiGooglesheets,
} from "@icons-pack/react-simple-icons";
import { LogoLinkFill } from "./logo-link-icon";

/*
 * Connector brand logos for the docs sidebar (resolved by the Fumadocs loader's
 * `icon` hook, see lib/source.ts). Each mark sits in a small white app-icon tile
 * with a hairline ring — warg's established connector treatment (see the
 * marketing ConnectorLogo) — so a near-black mark like GitHub stays visible in
 * dark mode and the row reads as one calm system. External marks come from
 * Context.dev Logo Link (same source as the rest of the site) when the key is
 * set, with the bundled Simple Icon kept underneath as a fallback. These render
 * in the nav only; the page itself never shows the mark.
 */

const GLYPH = 11;

/* Logo Link domains per frontmatter icon name; null keeps the bundled mark. */
const DOMAINS: Record<string, string | null> = {
  stripe: "stripe.com",
  github: "github.com",
  shopify: "shopify.com",
  postgres: "postgresql.org",
  slack: "slack.com",
  gmail: "gmail.com",
  // No clean Sheets icon by domain in Logo Link, so it keeps its bundled mark.
  googlesheets: null,
};

function Tile({ name, color, children }: { name: string; color: string; children: ReactNode }) {
  return (
    <span
      className="relative grid size-[18px] shrink-0 place-items-center overflow-hidden rounded-[5px] bg-white ring-1 ring-black/10"
      style={{ color }}
    >
      <span aria-hidden className="absolute inset-0 grid place-items-center">
        {children}
      </span>
      <LogoLinkFill domain={DOMAINS[name] ?? null} alt={`${name} logo`} />
    </span>
  );
}

/** Slack's official multi-color mark (Simple Icons drops it for trademark). */
function SlackMark({ size = GLYPH }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 2447.6 2452.5" aria-hidden="true">
      <g clipRule="evenodd" fillRule="evenodd">
        <path d="m897.4 0c-135.3.1-244.8 109.9-244.7 245.2-.1 135.3 109.5 245.1 244.8 245.2h244.8v-245.1c.1-135.3-109.5-245.1-244.9-245.3.1 0 .1 0 0 0m0 654h-652.6c-135.3.1-244.9 109.9-244.8 245.2-.2 135.3 109.4 245.1 244.7 245.3h652.7c135.3-.1 244.9-109.9 244.8-245.2.1-135.4-109.5-245.2-244.8-245.3z" fill="#36c5f0" />
        <path d="m2447.6 899.2c.1-135.3-109.5-245.1-244.8-245.2-135.3.1-244.9 109.9-244.8 245.2v245.3h244.8c135.3-.1 244.9-109.9 244.8-245.3zm-652.7 0v-654c.1-135.2-109.4-245-244.7-245.2-135.3.1-244.9 109.9-244.8 245.2v654c-.2 135.3 109.4 245.1 244.7 245.3 135.3-.1 244.9-109.9 244.8-245.3z" fill="#2eb67d" />
        <path d="m1550.1 2452.5c135.3-.1 244.9-109.9 244.8-245.2.1-135.3-109.5-245.1-244.8-245.2h-244.8v245.2c-.1 135.2 109.5 245 244.8 245.2zm0-654.1h652.7c135.3-.1 244.9-109.9 244.8-245.2.2-135.3-109.4-245.1-244.7-245.3h-652.7c-135.3.1-244.9 109.9-244.8 245.2-.1 135.4 109.4 245.2 244.7 245.3z" fill="#ecb22e" />
        <path d="m0 1553.2c-.1 135.3 109.5 245.1 244.8 245.2 135.3-.1 244.9-109.9 244.8-245.2v-245.2h-244.8c-135.3.1-244.9 109.9-244.8 245.2zm652.7 0v654c-.2 135.3 109.4 245.1 244.7 245.3 135.3-.1 244.9-109.9 244.8-245.2v-653.9c.2-135.3-109.4-245.1-244.7-245.3-135.4 0-244.9 109.8-244.8 245.1 0 0 0 .1 0 0" fill="#e01e5a" />
      </g>
    </svg>
  );
}

/* Frontmatter `icon:` value -> the tiled brand mark. */
const ICONS: Record<string, ReactNode> = {
  stripe: <Tile name="stripe" color="#635BFF"><SiStripe size={GLYPH} color="#635BFF" /></Tile>,
  github: <Tile name="github" color="#181717"><SiGithub size={GLYPH} color="#181717" /></Tile>,
  shopify: <Tile name="shopify" color="#5E8E3E"><SiShopify size={GLYPH} color="#5E8E3E" /></Tile>,
  postgres: <Tile name="postgres" color="#4169E1"><SiPostgresql size={GLYPH} color="#4169E1" /></Tile>,
  slack: <Tile name="slack" color="#611F69"><SlackMark /></Tile>,
  gmail: <Tile name="gmail" color="#EA4335"><SiGmail size={GLYPH} color="#EA4335" /></Tile>,
  googlesheets: <Tile name="googlesheets" color="#0F9D58"><SiGooglesheets size={GLYPH} color="#0F9D58" /></Tile>,
};

/** Resolve a frontmatter icon name to a connector logo, or undefined. */
export function connectorIcon(name?: string): ReactNode | undefined {
  if (!name) return undefined;
  return ICONS[name];
}

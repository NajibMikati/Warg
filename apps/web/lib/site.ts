/*
 * Marketing-site config — the single source of truth for the public landing.
 *
 * Two surfaces, two hosts (wired in middleware.ts):
 *   trywarg.vercel.app            → the landing page (this site)
 *   dashboard.trywarg.vercel.app  → the console (app/console)
 *
 * The dashboard URL is overridable via NEXT_PUBLIC_DASHBOARD_URL for previews /
 * local dev; it falls back to the production subdomain.
 */
import {
  Pulse,
  SealCheck,
  ShieldCheck,
  ArrowCounterClockwise,
  Lightning,
  Code,
  BookOpen,
  BracketsCurly,
  ArrowsLeftRight,
  type Icon as PhosphorIcon,
} from "@phosphor-icons/react";

export const DASHBOARD_URL =
  process.env.NEXT_PUBLIC_DASHBOARD_URL ?? "https://dashboard.trywarg.vercel.app";

/** Nav is populated ONLY with surfaces Warg actually has: product areas + docs. */
export type NavLink = {
  label: string;
  href: string;
  description?: string;
  icon?: PhosphorIcon;
  external?: boolean;
};

export type NavMenu = {
  label: string;
  columns: { heading: string; links: NavLink[] }[];
};

export const PRODUCT_MENU: NavMenu = {
  label: "Product",
  columns: [
    {
      heading: "Accountability",
      links: [
        {
          label: "Monitor",
          href: `${DASHBOARD_URL}/console/monitor`,
          description: "Live, tamper-evident feed of every agent action.",
          icon: Pulse,
        },
        {
          label: "Integrity",
          href: `${DASHBOARD_URL}/console`,
          description: "Per-session hash chain that proves nothing was altered.",
          icon: SealCheck,
        },
      ],
    },
    {
      heading: "Control",
      links: [
        {
          label: "Governance",
          href: `${DASHBOARD_URL}/console/governance/rules`,
          description: "Policies, trust tiers, and human approvals.",
          icon: ShieldCheck,
        },
        {
          label: "Reversibility",
          href: `${DASHBOARD_URL}/console/reversibility`,
          description: "Map and undo what an agent has done.",
          icon: ArrowCounterClockwise,
        },
      ],
    },
  ],
};

export const DEVELOPERS_MENU: NavMenu = {
  label: "Developers",
  columns: [
    {
      heading: "Get started",
      links: [
        {
          label: "Quickstart",
          href: "/docs/quickstart",
          description: "Instrument an agent in minutes.",
          icon: Lightning,
        },
        {
          label: "SDK",
          href: "/docs/sdk",
          description: "Track any framework with one call.",
          icon: Code,
        },
        {
          label: "Concepts",
          href: "/docs/concepts",
          description: "The universal event schema.",
          icon: BookOpen,
        },
      ],
    },
    {
      heading: "Reference",
      links: [
        {
          label: "API reference",
          href: "/docs/api-reference",
          description: "Ingestion + verification endpoints.",
          icon: BracketsCurly,
        },
        {
          label: "Gateway",
          href: "/docs/gateway",
          description: "Drop-in proxy for provider calls.",
          icon: ArrowsLeftRight,
        },
      ],
    },
  ],
};

export const NAV_MENUS: NavMenu[] = [PRODUCT_MENU, DEVELOPERS_MENU];

export const NAV_LINKS: NavLink[] = [{ label: "Docs", href: "/docs" }];

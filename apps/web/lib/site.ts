/*
 * Marketing-site config — the single source of truth for the public landing.
 *
 * One deployment, two surfaces:
 *   trywarg.vercel.app          → the landing page (this site)
 *   dashboard-trywarg.vercel.app → the console (app/console)
 *
 * DASHBOARD_URL is the origin the console lives on. It defaults to the dashboard
 * host so the landing's CTAs open the console on its own URL. Override it with
 * NEXT_PUBLIC_DASHBOARD_URL (e.g. "" for same-origin relative links in local dev,
 * or https://dashboard.trywarg.com once a real custom domain is attached).
 * middleware.ts rewrites the bare root on a dashboard host to /console.
 */
import {
  Pulse,
  SealCheck,
  ShieldCheck,
  ArrowCounterClockwise,
  BookOpen,
  BracketsCurly,
  ClockCounterClockwise,
  Lifebuoy,
  Heartbeat,
  Briefcase,
  type Icon as PhosphorIcon,
} from "@phosphor-icons/react";

export const DASHBOARD_URL =
  process.env.NEXT_PUBLIC_DASHBOARD_URL ?? "https://dashboard-trywarg.vercel.app";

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
          description: "Live, tamper-evident feed of every action.",
          icon: Pulse,
        },
        {
          label: "Integrity",
          href: `${DASHBOARD_URL}/console`,
          description: "Per-session hash chain. Proof nothing was altered.",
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
      heading: "Resources",
      links: [
        {
          label: "Docs",
          href: "/docs",
          description: "Guides, reference, and the event model.",
          icon: BookOpen,
        },
        {
          label: "API reference",
          href: "/docs/api-reference",
          description: "Endpoints, event schema, responses.",
          icon: BracketsCurly,
        },
        {
          label: "Changelog",
          href: "/changelog",
          description: "What shipped recently.",
          icon: ClockCounterClockwise,
        },
      ],
    },
    {
      heading: "Company",
      links: [
        {
          label: "Support",
          href: "/support",
          description: "Get help from the team.",
          icon: Lifebuoy,
        },
        {
          label: "System status",
          href: "/status",
          description: "Live uptime for the gateway.",
          icon: Heartbeat,
        },
        {
          label: "Careers",
          href: "/careers",
          description: "Help build the accountability layer.",
          icon: Briefcase,
        },
      ],
    },
  ],
};

export const NAV_MENUS: NavMenu[] = [PRODUCT_MENU, DEVELOPERS_MENU];

/* Direct (no dropdown) top-level links. */
export const NAV_LINKS: NavLink[] = [
  { label: "Docs", href: "/docs" },
  { label: "Pricing", href: "/pricing" },
  { label: "Blog", href: "/blog" },
];

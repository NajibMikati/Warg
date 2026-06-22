"use client";

/*
 * INTEGRATIONS SECTIONS - featured cards, the explore-all grid, and the
 * universal + enterprise pair. Everything reads from the descriptor-driven
 * integration entries (capability labels are derived, never typed) and every
 * card links to its own /integrations/[slug] page. Marketing layer: warm bg,
 * hairline cards, scroll-reveal + hover-lift, one indigo accent. The featured
 * cards are the only deep surfaces (a restrained near-black to indigo gradient)
 * and float a small console-style surface mirroring what warg does.
 *
 * Layout discipline: every section aligns to one container (CONTAINER) with the
 * same max-width and horizontal padding, and shares one vertical rhythm, so the
 * page reads as composed columns rather than mis-sized blocks.
 */

import Link from "next/link";
import {
  ArrowUpRight,
  PlugsConnected,
  ChatCircleText,
  type Icon as PhosphorIcon,
} from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { Eyebrow, SectionHeading } from "@/components/marketing/product/primitives";
import { ConnectorLogo } from "./logo";
import {
  LIVE_INTEGRATIONS,
  SOON_INTEGRATIONS,
  integrationBySlug,
  FEATURED_SLUGS,
  CONTAINER,
  type IntegrationEntry,
} from "@/lib/integrations";
import { MCP_UNIVERSAL } from "@/lib/connectors/catalog";

const MCP_DOCS = "/docs/mcp";

/* Cards open the connector's own docs page (its home in the docs), not a
 * separate marketing page. Each integration lives under /docs/integrations. */
const hrefFor = (e: IntegrationEntry) => `/docs/integrations/${e.slug}`;

/* The integrations grid renders all present, not faded-in on scroll: the cards
 * should already be there. This is a plain layout wrapper (no scroll-in
 * animation); `delay` is accepted for call-site compatibility and ignored. */
function Reveal({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  return <div className={className}>{children}</div>;
}

function SectionHead({
  eyebrow,
  eyebrowIcon,
  title,
}: {
  eyebrow: string;
  eyebrowIcon?: PhosphorIcon;
  title: React.ReactNode;
}) {
  return (
    <Reveal className="mx-auto max-w-2xl text-center">
      <div className="flex justify-center">
        <Eyebrow icon={eyebrowIcon}>{eyebrow}</Eyebrow>
      </div>
      <SectionHeading className="mt-3">{title}</SectionHeading>
    </Reveal>
  );
}

/* ── Featured connectors ─────────────────────────────────────────────────── */

type MockRow = { call: string; value: string; state: string; tone: "verified" | "pending" };

const FEATURED: Record<string, { tagline: string; rows: MockRow[] }> = {
  stripe: {
    tagline: "Refund the charge the moment it shouldn't have happened.",
    rows: [
      { call: "refunds.create", value: "$420.00", state: "reversed", tone: "verified" },
      { call: "charge", value: "$420.00", state: "captured", tone: "pending" },
    ],
  },
  github: {
    tagline: "Close the pull request it opened, delete the branch it pushed.",
    rows: [
      { call: "pulls.close", value: "#1284", state: "closed", tone: "verified" },
      { call: "git.deleteRef", value: "feat/agent", state: "deleted", tone: "verified" },
    ],
  },
  shopify: {
    tagline: "Refund the order and restock exactly what it sold.",
    rows: [
      { call: "order.refund", value: "#10293", state: "refunded", tone: "verified" },
      { call: "inventory.adjust", value: "+12", state: "restocked", tone: "verified" },
    ],
  },
};

const FEATURED_GRADIENT = "linear-gradient(158deg, #0B0B10 0%, #15152A 58%, #26265C 100%)";

function MockSurface({ rows }: { rows: MockRow[] }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.06] p-2.5 backdrop-blur-sm">
      <div className="flex flex-col gap-1.5">
        {rows.map((r) => (
          <div key={r.call} className="flex items-center gap-2 rounded-lg bg-white/[0.04] px-2.5 py-2">
            <span
              className="h-1.5 w-1.5 shrink-0 rounded-full"
              style={{
                backgroundColor:
                  r.tone === "verified" ? "rgb(var(--verified))" : "rgb(var(--faint-foreground))",
              }}
            />
            <span className="truncate font-mono text-[11.5px] text-white/85">{r.call}</span>
            <span className="ml-auto shrink-0 font-mono text-[11.5px] tabular-nums text-white/55">
              {r.value}
            </span>
            <span className="shrink-0 font-mono text-[10.5px] uppercase tracking-wide text-white/40">
              {r.state}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function FeaturedCard({ entry, index }: { entry: IntegrationEntry; index: number }) {
  const f = FEATURED[entry.slug];
  if (!f) return null;
  return (
    <Reveal delay={index * 70} className="h-full">
      <Link
        href={hrefFor(entry)}
        aria-label={`${entry.name} integration`}
        className="group flex h-full min-h-[320px] flex-col overflow-hidden rounded-2xl border border-white/10 p-5 outline-none transition-[transform,box-shadow] duration-300 ease-out hover:-translate-y-1 hover:shadow-[0_22px_60px_-24px_rgba(20,20,55,0.65)] focus-visible:ring-2 focus-visible:ring-accent/60"
        style={{ background: FEATURED_GRADIENT }}
      >
        <MockSurface rows={f.rows} />
        <div className="mt-auto flex items-start gap-3 pt-6">
          <ConnectorLogo name={entry.name} size={44} />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[15px] font-medium tracking-[-0.01em] text-white">{entry.name}</span>
              <ArrowUpRight
                size={14}
                className="text-white/40 transition-colors duration-150 group-hover:text-white/80"
              />
            </div>
            <p className="mt-1 text-[13.5px] leading-relaxed text-white/70">{f.tagline}</p>
          </div>
        </div>
      </Link>
    </Reveal>
  );
}

export function FeaturedConnectors() {
  const featured = FEATURED_SLUGS.map(integrationBySlug).filter(Boolean) as IntegrationEntry[];
  return (
    <section className="px-5 py-14 sm:py-16">
      <div className={CONTAINER}>
        <SectionHead
          eyebrow="Featured connectors"
          title="The systems warg acts on, captured and reversible."
        />
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {featured.map((e, i) => (
            <FeaturedCard key={e.slug} entry={e} index={i} />
          ))}
        </div>
      </div>
    </section>
  );
}

/* ── Explore all connectors ──────────────────────────────────────────────── */

function CapabilityChip({ label, soon }: { label: string; soon?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium",
        soon
          ? "border-border bg-transparent text-faint"
          : "border-accent/20 bg-accent/[0.06] text-accent",
      )}
    >
      {label}
    </span>
  );
}

function GridCard({ entry, index }: { entry: IntegrationEntry; index: number }) {
  const soon = entry.status === "soon";
  return (
    <Reveal delay={Math.min(index, 8) * 40} className="h-full">
      <Link
        href={hrefFor(entry)}
        aria-label={`${entry.name} integration`}
        className={cn(
          "group flex h-full flex-col rounded-xl border border-border bg-card p-4 outline-none transition-[transform,border-color,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:border-border-strong hover:shadow-[0_10px_30px_-18px_rgba(16,18,29,0.4)] focus-visible:ring-2 focus-visible:ring-accent/50",
          soon && "opacity-[0.9]",
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <ConnectorLogo name={entry.name} size={40} />
          <ArrowUpRight
            size={15}
            className="text-faint transition-colors duration-150 group-hover:text-accent"
          />
        </div>
        <span className="mt-3 text-[14px] font-medium tracking-[-0.01em] text-foreground">
          {entry.name}
        </span>
        <p className="mt-1 line-clamp-2 min-h-[36px] text-[13px] leading-relaxed text-muted">
          {entry.description}
        </p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {entry.labels.map((l) => (
            <CapabilityChip key={l} label={l} soon={soon} />
          ))}
        </div>
      </Link>
    </Reveal>
  );
}

export function ExploreGrid() {
  return (
    <section id="explore" className="px-5 py-14 sm:py-16">
      <div className={CONTAINER}>
        <SectionHead
          eyebrow="Explore all connectors"
          eyebrowIcon={PlugsConnected}
          title="Find the connector for your stack."
        />
        <div className="mt-10 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {LIVE_INTEGRATIONS.map((e, i) => (
            <GridCard key={e.slug} entry={e} index={i} />
          ))}
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {SOON_INTEGRATIONS.map((e, i) => (
            <GridCard key={e.slug} entry={e} index={i} />
          ))}
        </div>
      </div>
    </section>
  );
}

/* ── Universal + enterprise ──────────────────────────────────────────────── */

function WideCard({
  icon: Icon,
  title,
  body,
  cta,
  href,
}: {
  icon: PhosphorIcon;
  title: string;
  body: string;
  cta: string;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="group flex flex-col rounded-2xl border border-border bg-card p-7 outline-none transition-[transform,border-color] duration-200 ease-out hover:-translate-y-0.5 hover:border-border-strong focus-visible:ring-2 focus-visible:ring-accent/50"
    >
      <span className="grid h-10 w-10 place-items-center rounded-lg border border-border bg-inset text-accent">
        <Icon size={20} />
      </span>
      <h3 className="mt-5 text-[18px] font-medium tracking-[-0.01em] text-foreground">{title}</h3>
      <p className="mt-2 max-w-md text-[14px] leading-relaxed text-muted">{body}</p>
      <span className="mt-5 inline-flex items-center gap-1 text-[14px] font-medium text-accent">
        {cta}
        <ArrowUpRight
          size={15}
          className="transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
        />
      </span>
    </Link>
  );
}

export function UniversalEnterprise() {
  return (
    <section className="px-5 py-14 sm:py-16">
      <div className={CONTAINER}>
        <Reveal className="grid gap-4 md:grid-cols-2">
          <WideCard
            icon={PlugsConnected}
            title="Any API. Any MCP server. Any tool."
            body={MCP_UNIVERSAL.description}
            cta="Read the MCP docs"
            href={MCP_DOCS}
          />
          <WideCard
            icon={ChatCircleText}
            title="Need something specific?"
            body="Tell us what your agents touch. We prioritize native connectors by what teams are actually building on, and the MCP connector covers it in the meantime."
            cta="Talk to us"
            href="/contact"
          />
        </Reveal>
      </div>
    </section>
  );
}

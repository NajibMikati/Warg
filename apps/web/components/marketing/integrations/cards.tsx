"use client";

/*
 * INTEGRATIONS SECTIONS - featured cards, the explore-all grid, and the
 * universal + enterprise pair. All connector data is read from the descriptor
 * catalog (capability labels are derived, never hand-typed) and every card links
 * to its docs page. Marketing layer: warm bg, hairline cards, scroll-reveal +
 * hover-lift, one accent. The featured cards are the only deep surfaces (a
 * restrained near-black to indigo gradient), each floating a small console-style
 * surface that mirrors what warg actually does with that connector.
 */

import Link from "next/link";
import {
  ArrowUpRight,
  PlugsConnected,
  ChatCircleText,
  type Icon as PhosphorIcon,
} from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { Eyebrow, SectionHeading, useInViewOnce } from "@/components/marketing/product/primitives";
import { BrandMark } from "@/app/console/settings/brand-marks";
import {
  NATIVE_CARDS,
  SLACK_CARD,
  SOON_CARDS,
  MCP_UNIVERSAL,
  type CatalogCard,
} from "@/lib/connectors/catalog";

const DOCS = "/docs/connectors";
const MCP_DOCS = "/docs/mcp";

/* One calm fade-up per block, gated on scroll-in (the marketing reveal). */
function Reveal({
  children,
  className,
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  const { ref, inView } = useInViewOnce<HTMLDivElement>();
  return (
    <div
      ref={ref}
      data-shown={inView ? "true" : undefined}
      className={cn("warg-reveal", className)}
      style={delay ? { transitionDelay: `${delay}ms` } : undefined}
    >
      {children}
    </div>
  );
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
      <SectionHeading className="mt-4">{title}</SectionHeading>
    </Reveal>
  );
}

/* ── Featured connectors ─────────────────────────────────────────────────── */

type MockRow = { call: string; value: string; state: string; tone: "verified" | "pending" };
type Featured = { name: string; tagline: string; rows: MockRow[] };

const FEATURED: Featured[] = [
  {
    name: "Stripe",
    tagline: "Refund the charge the moment it shouldn't have happened.",
    rows: [
      { call: "refunds.create", value: "$420.00", state: "reversed", tone: "verified" },
      { call: "charge", value: "$420.00", state: "captured", tone: "pending" },
    ],
  },
  {
    name: "GitHub",
    tagline: "Close the pull request it opened, delete the branch it pushed.",
    rows: [
      { call: "pulls.close", value: "#1284", state: "closed", tone: "verified" },
      { call: "git.deleteRef", value: "feat/agent", state: "deleted", tone: "verified" },
    ],
  },
  {
    name: "Shopify",
    tagline: "Refund the order and restock exactly what it sold.",
    rows: [
      { call: "order.refund", value: "#10293", state: "refunded", tone: "verified" },
      { call: "inventory.adjust", value: "+12", state: "restocked", tone: "verified" },
    ],
  },
];

const FEATURED_GRADIENT =
  "linear-gradient(158deg, #0B0B10 0%, #15152A 58%, #26265C 100%)";

function MockSurface({ rows }: { rows: MockRow[] }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.06] p-2.5 backdrop-blur-sm">
      <div className="flex flex-col gap-1.5">
        {rows.map((r) => (
          <div
            key={r.call}
            className="flex items-center gap-2 rounded-lg bg-white/[0.04] px-2.5 py-2"
          >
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

function FeaturedCard({ item, index }: { item: Featured; index: number }) {
  return (
    <Reveal delay={index * 80}>
      <Link
        href={DOCS}
        aria-label={`${item.name} connector docs`}
        className="group flex h-full min-h-[330px] flex-col overflow-hidden rounded-2xl border border-white/10 p-5 outline-none transition-[transform,box-shadow] duration-300 ease-out hover:-translate-y-1 hover:shadow-[0_18px_50px_-20px_rgba(20,20,55,0.6)] focus-visible:ring-2 focus-visible:ring-accent/60"
        style={{ background: FEATURED_GRADIENT }}
      >
        <MockSurface rows={item.rows} />
        <div className="mt-auto flex items-start gap-3 pt-6">
          <BrandMark name={item.name} size="md" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[15px] font-medium tracking-[-0.01em] text-white">
                {item.name}
              </span>
              <ArrowUpRight
                size={14}
                className="text-white/40 transition-colors duration-150 group-hover:text-white/80"
              />
            </div>
            <p className="mt-1 text-[13.5px] leading-relaxed text-white/70">{item.tagline}</p>
          </div>
        </div>
      </Link>
    </Reveal>
  );
}

export function FeaturedConnectors() {
  return (
    <section className="px-5 py-20 sm:py-24">
      <div className="mx-auto max-w-6xl">
        <SectionHead
          eyebrow="Featured connectors"
          title="The systems warg acts on, captured and reversible."
        />
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURED.map((f, i) => (
            <FeaturedCard key={f.name} item={f} index={i} />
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

function GridCard({ card, index }: { card: CatalogCard; index: number }) {
  const soon = card.status === "soon";
  return (
    <Reveal delay={Math.min(index, 8) * 45}>
      <Link
        href={DOCS}
        aria-label={`${card.name} connector docs`}
        className={cn(
          "group flex h-full flex-col rounded-xl border border-border bg-card p-4 outline-none transition-[transform,border-color] duration-200 ease-out hover:-translate-y-0.5 hover:border-border-strong focus-visible:ring-2 focus-visible:ring-accent/50",
          soon && "opacity-[0.85]",
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <BrandMark name={card.name} size="md" />
          <ArrowUpRight
            size={15}
            className="text-faint transition-colors duration-150 group-hover:text-accent"
          />
        </div>
        <span className="mt-3 text-[14px] font-medium tracking-[-0.01em] text-foreground">
          {card.name}
        </span>
        <p className="mt-1 line-clamp-2 min-h-[36px] text-[13px] leading-relaxed text-muted">
          {card.description}
        </p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {card.labels.map((l) => (
            <CapabilityChip key={l} label={l} soon={soon} />
          ))}
        </div>
      </Link>
    </Reveal>
  );
}

const LIVE_CARDS: CatalogCard[] = [...NATIVE_CARDS, SLACK_CARD];

export function ExploreGrid() {
  return (
    <section id="explore" className="px-5 py-20 sm:py-24">
      <div className="mx-auto max-w-6xl">
        <SectionHead
          eyebrow="Explore all connectors"
          eyebrowIcon={PlugsConnected}
          title="Find the connector for your stack."
        />
        <div className="mt-12 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {LIVE_CARDS.map((c, i) => (
            <GridCard key={c.name} card={c} index={i} />
          ))}
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {SOON_CARDS.map((c, i) => (
            <GridCard key={c.name} card={c} index={i} />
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
        <ArrowUpRight size={15} className="transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
      </span>
    </Link>
  );
}

export function UniversalEnterprise() {
  return (
    <section className="px-5 py-20 sm:py-24">
      <div className="mx-auto max-w-6xl">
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

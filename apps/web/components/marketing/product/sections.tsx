"use client";

/*
 * PRODUCT PAGE SECTIONS - the reusable Attio-structured scaffold.
 *
 * ProductHero (left-leaning eyebrow → headline → subhead → CTAs, with the product
 * visual floating to the right and bleeding off the edge) and FeatureRow
 * (alternating copy/visual) are the two blocks every /product/* page composes.
 * Monitor is the benchmark; Reversibility, Integrity and Governance drop their
 * own showcases into the SAME blocks.
 *
 * Reveal motion is one calm fade-up per block, gated on scroll-in (once), with a
 * reduced-motion fallback to opacity only - no per-element stagger inside copy.
 */

import Link from "next/link";
import { Check, type Icon as PhosphorIcon } from "@phosphor-icons/react";
import { DASHBOARD_URL } from "@/lib/site";
import { cn } from "@/lib/utils";
import { Eyebrow, SectionHeading, useInViewOnce } from "./primitives";

/* ── Reveal ──────────────────────────────────────────────────────────────────
 * Scroll-in entrance for every section block. The TRIGGER is the same one-shot
 * in-view hook every showcase uses (reliable), but the MOTION lives in CSS
 * (.warg-reveal) rather than Framer's `y` prop: CSS transitions run off the main
 * thread, so the rise never stutters behind layout/scroll work the way a
 * main-thread rAF animation does. Only transform + opacity move, so the block's
 * box is the same size before and after - no reflow, no flicker. data-shown
 * latches true the first time the block enters view and never flips back. */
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

/* ── Hero ──────────────────────────────────────────────────────────────────
 * Centered copy over one fully-visible product preview (Linear / Vercel / Attio
 * "the product is the demo" pattern). The preview is NEVER bled off-screen or
 * cropped: `preview` sets a max-width so wide console tables show in full and
 * narrow record cards stay focused. The preview animates on its own (streams,
 * verifies) - never on hover - and its frame is a fixed size, so the entrance is
 * a pure transform (opacity + translateY) with zero layout shift. */
export function ProductHero({
  eyebrow,
  eyebrowIcon,
  annotation,
  title,
  subtitle,
  visual,
  preview = "wide",
  primary = { label: "Start building", href: `${DASHBOARD_URL}/console` },
  secondary = { label: "Read the docs", href: "/docs" },
}: {
  eyebrow: string;
  eyebrowIcon?: PhosphorIcon;
  annotation?: string;
  title: React.ReactNode;
  subtitle: React.ReactNode;
  visual: React.ReactNode;
  /** Preview frame width: wide console tables vs a focused record card. */
  preview?: "wide" | "narrow";
  primary?: { label: string; href: string };
  secondary?: { label: string; href: string };
}) {
  // Entrance is CSS (.warg-hero-item) rather than JS: it runs off the main
  // thread, never gets stuck behind a busy thread on load, and matches the
  // landing hero. Each item rises with an 80ms stagger; reduced-motion fades.
  const delay = (ms: number) => ({ ["--hero-delay" as string]: `${ms}ms` });
  const maxWidth = preview === "narrow" ? "560px" : "1040px";

  return (
    <section className="relative overflow-hidden px-5 pb-14 pt-28 sm:pb-20 sm:pt-32 lg:pt-40">
      {/* Soft wash behind the preview, top-center and symmetric. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(50% 48% at 50% 2%, rgb(var(--accent) / 0.06), transparent 72%)",
        }}
      />

      <div className="mx-auto max-w-3xl text-center">
        <div className="warg-hero-item flex justify-center" style={delay(0)}>
          <Eyebrow icon={eyebrowIcon} annotation={annotation}>
            {eyebrow}
          </Eyebrow>
        </div>
        <SectionHeading as="h1" className="warg-hero-item mt-4" style={delay(80)}>
          {title}
        </SectionHeading>
        <p
          className="warg-hero-item mx-auto mt-5 max-w-xl text-balance text-[16px] leading-relaxed text-muted sm:text-[18px]"
          style={delay(160)}
        >
          {subtitle}
        </p>
        <div
          className="warg-hero-item mt-8 flex flex-wrap items-center justify-center gap-3"
          style={delay(240)}
        >
          <Link
            href={primary.href}
            className="inline-flex h-10 items-center rounded-lg bg-primary px-5 text-[14px] font-medium tracking-[-0.01em] text-primary-foreground outline-none transition-[background-color,transform] duration-150 ease-out hover:bg-primary-hover active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-accent/50"
          >
            {primary.label}
          </Link>
          <Link
            href={secondary.href}
            className="inline-flex h-10 items-center gap-1 rounded-lg border border-border px-5 text-[14px] font-medium tracking-[-0.01em] text-foreground outline-none transition-[background-color,transform] duration-150 ease-out hover:bg-surface active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-accent/50"
          >
            {secondary.label}
          </Link>
        </div>
      </div>

      {/* The product, centered and fully visible. */}
      <div
        className="warg-hero-item mx-auto mt-14 w-full sm:mt-16"
        style={{ ...delay(340), maxWidth }}
      >
        {visual}
      </div>
    </section>
  );
}

/* ── Feature row ───────────────────────────────────────────────────────────*/

export interface FeatureBullet {
  title: string;
  desc: string;
}

export function FeatureRow({
  eyebrow,
  eyebrowIcon,
  annotation,
  title,
  body,
  bullets,
  visual,
  flip = false,
  alt = false,
}: {
  eyebrow: string;
  eyebrowIcon?: PhosphorIcon;
  annotation?: string;
  title: React.ReactNode;
  body: React.ReactNode;
  bullets?: FeatureBullet[];
  visual: React.ReactNode;
  /** Put the visual on the left (text right). Alternate down the page. */
  flip?: boolean;
  /** Tinted section background for vertical rhythm (alternate true/false). */
  alt?: boolean;
}) {
  // The visual gets a touch more room than the copy (Attio-style), so the dense
  // table/card surfaces sit comfortably without clipping. Tracks flip with the
  // layout so the visual is always the wider (56%) column.
  return (
    <section className={cn("px-5 py-16 sm:py-24 lg:py-28", alt && "border-y border-border bg-surface/40")}>
      <Reveal
        className={cn(
          "mx-auto grid max-w-6xl items-center gap-8 sm:gap-10 lg:gap-14",
          flip
            ? "lg:grid-cols-[minmax(0,56%)_minmax(0,44%)]"
            : "lg:grid-cols-[minmax(0,44%)_minmax(0,56%)]",
        )}
      >
        <div className={cn("min-w-0", flip && "lg:order-2")}>
          <Eyebrow icon={eyebrowIcon} annotation={annotation}>
            {eyebrow}
          </Eyebrow>
          <SectionHeading className="mt-4">{title}</SectionHeading>
          <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-muted sm:text-[16px]">{body}</p>

          {bullets && bullets.length > 0 && (
            <ul className="mt-7 grid gap-x-8 gap-y-5 sm:grid-cols-2">
              {bullets.map((b) => (
                <li key={b.title} className="flex flex-col gap-1">
                  <span className="inline-flex items-center gap-1.5 text-[14px] font-medium text-foreground">
                    <Check size={14} weight="bold" className="text-accent" />
                    {b.title}
                  </span>
                  <span className="pl-[22px] text-[13.5px] leading-relaxed text-muted">{b.desc}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className={cn("min-w-0", flip && "lg:order-1")}>{visual}</div>
      </Reveal>
    </section>
  );
}

/* ── Feature band (full-width visual under a centered heading) ───────────────*/

/**
 * A wide alternative to FeatureRow for surfaces that need the full width (wide
 * console tables): the copy sits above a single full-width visual. Two header
 * treatments break the rhythm so consecutive bands never read identically:
 *   - "center" (default): the copy is centered over the visual.
 *   - "split": eyebrow + title on the left, body on the right (a Stripe/Linear
 *     two-column section header). It also reads as left-aligned, which sits
 *     better above a left-aligned data table than a centered heading does.
 */
export function FeatureBand({
  eyebrow,
  eyebrowIcon,
  annotation,
  title,
  body,
  visual,
  alt = false,
  align = "center",
  visualMaxWidth = "960px",
}: {
  eyebrow: string;
  eyebrowIcon?: PhosphorIcon;
  annotation?: string;
  title: React.ReactNode;
  body: React.ReactNode;
  visual: React.ReactNode;
  alt?: boolean;
  align?: "center" | "split";
  /**
   * Cap the visual's width so a few-row console table reads as a contained,
   * upright-ish rectangle instead of a full-bleed wide strip. The heading still
   * spans the column (Stripe/Linear pattern). Pass "100%" for a genuinely wide
   * surface (e.g. the multi-table Costs view).
   */
  visualMaxWidth?: string;
}) {
  return (
    <section className={cn("px-5 py-20 sm:py-28", alt && "border-y border-border bg-surface/40")}>
      <Reveal className="mx-auto max-w-6xl">
        {align === "split" ? (
          <div className="grid gap-x-12 gap-y-3 md:grid-cols-2 md:items-end">
            <div className="min-w-0">
              <Eyebrow icon={eyebrowIcon} annotation={annotation}>
                {eyebrow}
              </Eyebrow>
              <SectionHeading className="mt-4">{title}</SectionHeading>
            </div>
            <p className="max-w-xl text-[15px] leading-relaxed text-muted sm:text-[16px] md:pb-1">
              {body}
            </p>
          </div>
        ) : (
          <div className="mx-auto max-w-2xl text-center">
            <Eyebrow icon={eyebrowIcon} annotation={annotation}>
              {eyebrow}
            </Eyebrow>
            <SectionHeading className="mt-4">{title}</SectionHeading>
            <p className="mx-auto mt-4 max-w-xl text-[15px] leading-relaxed text-muted sm:text-[16px]">{body}</p>
          </div>
        )}
        <div className="mx-auto mt-12 w-full" style={{ maxWidth: visualMaxWidth }}>
          {visual}
        </div>
      </Reveal>
    </section>
  );
}

/* ── Breather (quiet full-width text-only line, no mockup) ───────────────────*/

/**
 * A deliberate pause in the page rhythm: one large, centered line on empty space,
 * no visual. Used for the honesty thread ("Verify any event yourself…") and the
 * quiet closing-adjacent statements, so the page breathes instead of stacking
 * identical text+mockup blocks.
 */
export function Breather({
  children,
  sub,
  alt = false,
}: {
  children: React.ReactNode;
  sub?: React.ReactNode;
  alt?: boolean;
}) {
  return (
    <section className={cn("px-5 py-24 sm:py-32", alt && "border-y border-border bg-surface/40")}>
      <Reveal className="mx-auto max-w-3xl text-center">
        <p
          className="text-balance tracking-[-0.02em] text-foreground"
          style={{ fontWeight: 400, fontSize: "clamp(1.5rem, 3.4vw, 2.35rem)", lineHeight: 1.2 }}
        >
          {children}
        </p>
        {sub && (
          <p className="mx-auto mt-5 max-w-xl text-[15px] leading-relaxed text-muted sm:text-[16px]">
            {sub}
          </p>
        )}
      </Reveal>
    </section>
  );
}

/* ── Standalone sub-feature grid (Attio-style trio of small text cards) ──────*/

export function SubFeatureGrid({
  eyebrow,
  eyebrowIcon,
  title,
  items,
}: {
  eyebrow: string;
  eyebrowIcon?: PhosphorIcon;
  title: React.ReactNode;
  items: { icon: PhosphorIcon; title: string; desc: string }[];
}) {
  return (
    <section className="px-5 py-20 sm:py-28">
      <div className="mx-auto max-w-6xl">
        <Reveal className="max-w-2xl">
          <Eyebrow icon={eyebrowIcon}>{eyebrow}</Eyebrow>
          <SectionHeading className="mt-4">{title}</SectionHeading>
        </Reveal>
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((it, i) => {
            const Icon = it.icon;
            return (
              <Reveal
                key={it.title}
                delay={i * 70}
                className="rounded-xl border border-border bg-card p-5"
              >
                <span className="grid h-9 w-9 place-items-center rounded-lg border border-border bg-inset text-accent">
                  <Icon size={18} />
                </span>
                <h3 className="mt-4 text-[15px] font-medium tracking-[-0.01em] text-foreground">{it.title}</h3>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">{it.desc}</p>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}

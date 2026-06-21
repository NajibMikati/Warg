"use client";

/*
 * PRODUCT PAGE SECTIONS — the reusable Attio-structured scaffold.
 *
 * ProductHero (left-leaning eyebrow → headline → subhead → CTAs, with the product
 * visual floating to the right and bleeding off the edge) and FeatureRow
 * (alternating copy/visual) are the two blocks every /product/* page composes.
 * Monitor is the benchmark; Reversibility, Integrity and Governance drop their
 * own showcases into the SAME blocks.
 *
 * Reveal motion is one calm fade-up per block, gated on scroll-in (once), with a
 * reduced-motion fallback to opacity only — no per-element stagger inside copy.
 */

import { useRef, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { Check, Play, type Icon as PhosphorIcon } from "@phosphor-icons/react";
import { DASHBOARD_URL } from "@/lib/site";
import { cn } from "@/lib/utils";
import { EXPO, Eyebrow, SectionHeading } from "./primitives";

/* ── Hero ──────────────────────────────────────────────────────────────────*/

export function ProductHero({
  eyebrow,
  eyebrowIcon,
  annotation,
  title,
  subtitle,
  visual,
  primary = { label: "Start building", href: `${DASHBOARD_URL}/console` },
  secondary = { label: "Read the docs", href: "/docs" },
}: {
  eyebrow: string;
  eyebrowIcon?: PhosphorIcon;
  annotation?: string;
  title: React.ReactNode;
  subtitle: React.ReactNode;
  visual: React.ReactNode;
  primary?: { label: string; href: string };
  secondary?: { label: string; href: string };
}) {
  // Entrance is CSS (.warg-hero-item) rather than JS: it runs off the main
  // thread, never gets stuck behind a busy thread on load, and matches the
  // landing hero. Each item rises with an 80ms stagger; reduced-motion fades.
  const delay = (ms: number) => ({ ["--hero-delay" as string]: `${ms}ms` });

  return (
    <section className="relative overflow-hidden px-5 pb-12 pt-24 sm:pb-16 sm:pt-32 lg:pb-24 lg:pt-44">
      {/* Soft wash behind the floating product, top-right. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(60% 55% at 82% 8%, rgb(var(--accent) / 0.07), transparent 70%)",
        }}
      />

      <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[minmax(0,42%)_minmax(0,1fr)] lg:gap-8">
        {/* Left: copy, left-aligned */}
        <div className="lg:py-8">
          <div className="warg-hero-item" style={delay(0)}>
            <Eyebrow icon={eyebrowIcon} annotation={annotation}>
              {eyebrow}
            </Eyebrow>
          </div>
          <SectionHeading as="h1" className="warg-hero-item mt-4" style={delay(80)}>
            {title}
          </SectionHeading>
          <p
            className="warg-hero-item mt-5 max-w-md text-[16px] leading-relaxed text-muted sm:text-[18px]"
            style={delay(160)}
          >
            {subtitle}
          </p>
          <div
            className="warg-hero-item mt-8 flex flex-wrap items-center gap-3"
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

        {/* Right: the product, raised and bleeding off the right edge. */}
        <div className="warg-hero-item relative min-w-0 lg:-mr-16 xl:-mr-28 2xl:-mr-40" style={delay(340)}>
          {visual}
        </div>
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
  const reduce = useReducedMotion();
  // The visual gets a touch more room than the copy (Attio-style), so the dense
  // table/card surfaces sit comfortably without clipping. Tracks flip with the
  // layout so the visual is always the wider (56%) column.
  return (
    <section className={cn("px-5 py-16 sm:py-24 lg:py-28", alt && "border-y border-border bg-surface/40")}>
      <motion.div
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-120px" }}
        transition={{ duration: 0.55, ease: EXPO }}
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
      </motion.div>
    </section>
  );
}

/* ── Feature band (full-width visual under a centered heading) ───────────────*/

/**
 * A wide alternative to FeatureRow: the copy is centered above a single
 * full-width visual instead of beside it. Used to break the alternating
 * two-column rhythm so pages don't all read identically.
 */
export function FeatureBand({
  eyebrow,
  eyebrowIcon,
  annotation,
  title,
  body,
  visual,
  alt = false,
}: {
  eyebrow: string;
  eyebrowIcon?: PhosphorIcon;
  annotation?: string;
  title: React.ReactNode;
  body: React.ReactNode;
  visual: React.ReactNode;
  alt?: boolean;
}) {
  const reduce = useReducedMotion();
  return (
    <section className={cn("px-5 py-20 sm:py-28", alt && "border-y border-border bg-surface/40")}>
      <motion.div
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-120px" }}
        transition={{ duration: 0.55, ease: EXPO }}
        className="mx-auto max-w-6xl"
      >
        <div className="mx-auto max-w-2xl text-center">
          <Eyebrow icon={eyebrowIcon} annotation={annotation}>
            {eyebrow}
          </Eyebrow>
          <SectionHeading className="mt-4">{title}</SectionHeading>
          <p className="mx-auto mt-4 max-w-xl text-[15px] leading-relaxed text-muted sm:text-[16px]">{body}</p>
        </div>
        <div className="mt-12">{visual}</div>
      </motion.div>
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
  const reduce = useReducedMotion();
  return (
    <section className={cn("px-5 py-24 sm:py-32", alt && "border-y border-border bg-surface/40")}>
      <motion.div
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: 14 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-100px" }}
        transition={{ duration: 0.6, ease: EXPO }}
        className="mx-auto max-w-3xl text-center"
      >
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
      </motion.div>
    </section>
  );
}

/* ── Screen.studio slot (the "watch it happen" mechanism moment) ─────────────*/

/**
 * A full-width recording slot reserved for the 1-2 moments per page where MOTION
 * is the point (the feed streaming, a rule firing, the undo executing, the chain
 * breaking). A plain rounded frame — no browser chrome — with a "Demo recording"
 * label and a play affordance. Drop a real Screen.studio export at `src` (with an
 * optional `poster`) and it plays inline; until then it shows the framed preview.
 */
export function ScreenStudioSlot({
  eyebrow,
  eyebrowIcon,
  annotation,
  title,
  body,
  src,
  poster,
  label = "Demo recording",
  alt = false,
}: {
  eyebrow: string;
  eyebrowIcon?: PhosphorIcon;
  annotation?: string;
  title: React.ReactNode;
  body: React.ReactNode;
  src?: string;
  poster?: string;
  label?: string;
  alt?: boolean;
}) {
  const reduce = useReducedMotion();
  return (
    <section className={cn("px-5 py-20 sm:py-28", alt && "border-y border-border bg-surface/40")}>
      <motion.div
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-120px" }}
        transition={{ duration: 0.55, ease: EXPO }}
        className="mx-auto max-w-5xl"
      >
        <div className="mx-auto max-w-2xl text-center">
          <Eyebrow icon={eyebrowIcon} annotation={annotation}>
            {eyebrow}
          </Eyebrow>
          <SectionHeading className="mt-4">{title}</SectionHeading>
          <p className="mx-auto mt-4 max-w-xl text-[15px] leading-relaxed text-muted sm:text-[16px]">
            {body}
          </p>
        </div>
        <div className="mt-12">
          <ScreenStudioFrame label={label} src={src} poster={poster} />
        </div>
      </motion.div>
    </section>
  );
}

function ScreenStudioFrame({
  label,
  src,
  poster,
}: {
  label: string;
  src?: string;
  poster?: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  const play = () => {
    const v = videoRef.current;
    if (!v) return;
    void v.play();
    setPlaying(true);
  };

  return (
    <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-border bg-surface sm:aspect-[16/9]">
      {/* Quiet label, top-left */}
      <span className="absolute left-3 top-3 z-20 inline-flex items-center gap-1.5 rounded-md border border-border bg-card/80 px-2 py-1 text-[11px] font-medium text-muted backdrop-blur">
        <span className="h-1.5 w-1.5 rounded-full bg-accent" />
        {label}
      </span>

      {src ? (
        <video
          ref={videoRef}
          src={src}
          poster={poster}
          playsInline
          muted
          loop
          controls={playing}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          className="h-full w-full object-cover"
        />
      ) : (
        // Placeholder until the recording is dropped in: a calm console-tinted wash.
        <div
          aria-hidden
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(80% 80% at 50% 30%, rgb(var(--accent) / 0.06), transparent 70%)",
          }}
        />
      )}

      {/* Play affordance — hidden once a real recording is playing */}
      {!playing && (
        <button
          type="button"
          onClick={src ? play : undefined}
          aria-label={src ? "Play demo recording" : "Demo recording placeholder"}
          className={cn(
            "absolute inset-0 z-10 grid place-items-center outline-none focus-visible:ring-2 focus-visible:ring-accent/50",
            !src && "cursor-default",
          )}
        >
          <span className="grid h-16 w-16 place-items-center rounded-full border border-border bg-card/90 text-foreground shadow-sm backdrop-blur transition-transform duration-150 ease-out hover:scale-105 active:scale-95">
            <Play size={22} weight="fill" className="ml-0.5 text-accent" />
          </span>
        </button>
      )}
    </div>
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
  const reduce = useReducedMotion();
  return (
    <section className="px-5 py-20 sm:py-28">
      <div className="mx-auto max-w-6xl">
        <div className="max-w-2xl">
          <Eyebrow icon={eyebrowIcon}>{eyebrow}</Eyebrow>
          <SectionHeading className="mt-4">{title}</SectionHeading>
        </div>
        <motion.div
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: "-100px" }}
          variants={{ hidden: {}, show: { transition: { staggerChildren: 0.07 } } }}
          className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {items.map((it) => {
            const Icon = it.icon;
            return (
              <motion.div
                key={it.title}
                variants={{
                  hidden: reduce ? { opacity: 0 } : { opacity: 0, y: 12 },
                  show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: EXPO } },
                }}
                className="rounded-xl border border-border bg-card p-5"
              >
                <span className="grid h-9 w-9 place-items-center rounded-lg border border-border bg-inset text-accent">
                  <Icon size={18} />
                </span>
                <h3 className="mt-4 text-[15px] font-medium tracking-[-0.01em] text-foreground">{it.title}</h3>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">{it.desc}</p>
              </motion.div>
            );
          })}
        </motion.div>
      </div>
    </section>
  );
}

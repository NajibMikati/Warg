"use client";

/*
 * Landing hero — Supabase hero LAYOUT (centered headline + subhead + two CTAs +
 * logo strip) on Warg's identity: light theme, indigo accent, Inter, weight
 * restraint (400 everywhere; 500 only on buttons/links; never bold).
 *
 * Motion follows the Emil playbook:
 *   · One-time entrance + the logo marquee are CSS (off the main thread, so they
 *     don't drop frames during the page-load work). 80ms stagger, ease-out-expo.
 *   · The rotating second line is Framer Motion — it's interruptible and runs
 *     after load, where JS animation is fine. Crossfade + small translateY.
 *   · Buttons get :active scale feedback (the UI "hears" the press) but NO hover
 *     scale and NO shadow change — depth here comes from spacing, not elevation.
 *   · prefers-reduced-motion: opacity-only entrance, no rotate slide, no marquee.
 *
 * Seamless marquee: the partner list is rendered TWICE back-to-back in one flex
 * track and the track translates 0 → -50% on a linear loop. Because the second
 * half is an exact duplicate, the reset is invisible. Spacing is a uniform
 * per-item margin (never justify-between), so every logo has identical gaps.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { DASHBOARD_URL } from "@/lib/site";

const ROTATING_LINES = [
  "action your agents take.",
  "decision your agents make.",
  "move your agents make.",
];

/* Trusted-by social-proof strip — placeholder company wordmarks for now, swapped
 * for real customer logos later. Monochrome muted grey so the row reads uniform. */
const TRUSTED_BY = ["Lorem", "Ipsum", "Dolor", "Sit", "Amet", "Consectetur"];

export function Hero() {
  return (
    <section className="relative overflow-hidden px-5 pb-24 pt-28 sm:pt-36 lg:pt-44">
      <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
        <h1
          className="warg-hero-item flex flex-col items-center tracking-[-0.02em] text-foreground"
          style={{
            // weight restraint: headline stays at 400 despite its size.
            // Sized to Supabase's hero scale (~40–56px), not oversized.
            fontWeight: 400,
            fontSize: "clamp(2.25rem, 4.6vw, 3.5rem)",
            lineHeight: 1.08,
            ["--hero-delay" as string]: "0ms",
          }}
        >
          <span className="block">Accountability for every</span>
          <RotatingLine />
        </h1>

        <p
          className="warg-hero-item mt-6 max-w-[600px] text-[18px] leading-relaxed text-muted"
          style={{ ["--hero-delay" as string]: "160ms" }}
        >
          warg records every AI agent action as tamper-evident evidence,
          intercepts risky ones before they run, and lets you undo what
          shouldn&apos;t have happened. No code changes.
        </p>

        <div
          className="warg-hero-item mt-9 flex flex-wrap items-center justify-center gap-3"
          style={{ ["--hero-delay" as string]: "240ms" }}
        >
          <Link
            href={`${DASHBOARD_URL}/console`}
            className="inline-flex h-10 items-center rounded-lg bg-primary px-5 text-[14px] font-medium tracking-[-0.01em] text-primary-foreground transition-[background-color,transform] duration-150 ease-out hover:bg-primary-hover active:scale-[0.97]"
          >
            Start building
          </Link>
          <Link
            href="/docs"
            className="inline-flex h-10 items-center rounded-lg border border-border px-5 text-[14px] font-medium tracking-[-0.01em] text-foreground transition-[background-color,transform] duration-150 ease-out hover:bg-surface active:scale-[0.97]"
          >
            Read the docs
          </Link>
        </div>

        <div
          className="warg-hero-item mt-20 w-full"
          style={{ ["--hero-delay" as string]: "320ms" }}
        >
          <p className="text-[13px] tracking-[-0.005em] text-muted">
            Trusted by fast-growing companies worldwide
          </p>
          <LogoMarquee />
        </div>
      </div>
    </section>
  );
}

/* Headline line 2 — rotates through phrases in indigo, crossfading every 3s.
 * Pauses on hover. Grid-stacks the phrases in one cell so the line reserves its
 * height and never shifts layout as text swaps. */
function RotatingLine() {
  const reduce = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => {
      setIndex((i) => (i + 1) % ROTATING_LINES.length);
    }, 3000);
    return () => clearInterval(id);
  }, [paused]);

  return (
    <span
      className="grid justify-center text-accent"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          key={index}
          className="block [grid-area:1/1]"
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 6 }}
          animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        >
          {ROTATING_LINES[index]}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/* Seamless, masked logo marquee. The set renders twice in one flex track; the
 * second copy is aria-hidden. Uniform per-item right margin (no flex gap, no
 * justify-between) keeps spacing identical and the -50% loop seamless.
 * Pause-on-hover, edge fade, and reduced-motion live in globals.css. */
function LogoMarquee() {
  const track = [...TRUSTED_BY, ...TRUSTED_BY];
  return (
    <div className="warg-marquee-mask mt-7 overflow-hidden">
      <ul className="warg-marquee">
        {track.map((name, i) => (
          <li
            key={`${name}-${i}`}
            aria-hidden={i >= TRUSTED_BY.length || undefined}
            className="mr-14 flex shrink-0 items-center sm:mr-20"
          >
            <span className="whitespace-nowrap text-[19px] font-medium tracking-[-0.02em] text-faint transition-colors duration-150 hover:text-muted">
              {name}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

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

// The widest phrase reserves the line's width so swaps never reflow horizontally.
const WIDEST_LINE = ROTATING_LINES.reduce(
  (a, b) => (b.length > a.length ? b : a),
  "",
);

/* Trusted-by social-proof strip — placeholder company wordmarks for now, swapped
 * for real customer logos later. Monochrome muted grey so the row reads uniform. */
const TRUSTED_BY = ["Lorem", "Ipsum", "Dolor", "Sit", "Amet", "Consectetur"];

export function Hero() {
  return (
    <section className="relative overflow-hidden px-5 pb-16 pt-28 sm:pt-36 lg:pt-44">
      <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
        <h1
          className="warg-hero-item flex flex-col items-center tracking-[-0.02em] text-foreground"
          style={{
            // weight restraint: headline stays at 400 despite its size.
            // Sized to Supabase's hero scale (~40–56px) on desktop, scaling down
            // on phones via vw so the (no-wrap) rotating line never clips. The
            // 1.4rem floor only governs very narrow (<340px) screens.
            fontWeight: 400,
            fontSize: "clamp(1.4rem, 6.6vw, 3.5rem)",
            lineHeight: 1.1,
            ["--hero-delay" as string]: "0ms",
          }}
        >
          <span className="block">Accountability for every</span>
          <RotatingLine />
        </h1>

        <p
          className="warg-hero-item mt-5 max-w-[600px] text-[16px] leading-relaxed text-muted sm:mt-6 sm:text-[18px]"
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
          className="warg-hero-item mt-14 w-full sm:mt-20"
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

/* Headline line 2 — rotates through phrases in indigo every 3s, pausing on hover.
 *
 * Emil-grade approach: a clipped, fixed-size line (an invisible sizer holds the
 * widest phrase, so width never reflows). The outgoing phrase rolls UP and out
 * while the incoming rolls IN from below — one consistent direction, like a
 * conveyor — so you never see two different-width texts overlapping/recentering.
 * Both fade so the clip edges are never hard. Reduced-motion = opacity only. */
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
      className="relative inline-block overflow-hidden leading-[1.15] text-accent"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <span aria-hidden className="invisible block whitespace-nowrap">
        {WIDEST_LINE}
      </span>
      <AnimatePresence initial={false}>
        <motion.span
          key={index}
          className="absolute inset-0 block whitespace-nowrap will-change-transform"
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: "100%" }}
          animate={reduce ? { opacity: 1 } : { opacity: 1, y: "0%" }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, y: "-100%" }}
          transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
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

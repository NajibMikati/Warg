"use client";

/*
 * PRODUCT PAGE PRIMITIVES — the shared kit every /product/* page is built from.
 *
 * This is the benchmark layer: Monitor is built from these, and Reversibility,
 * Integrity, and Governance reuse them verbatim so every product page shares one
 * structure, rhythm, and motion vocabulary.
 *
 * Design language (warg, binding): Inter 400 for headings (never bold), indigo
 * #5B5BD6 as the only accent, hairline borders, two-tone headings (foreground +
 * muted). The STRUCTURE follows Attio's product pages — eyebrow, large headline,
 * a calm subhead, then a large product visual — but rendered in warg's restraint.
 *
 * The product visuals are real console surfaces (built from the same badge
 * primitives + formatters the console uses) that animate on their own but are
 * NOT interactive: ShowcaseFrame locks pointer + selection and clips overflow,
 * so the feed streams and numbers count up, but nothing can be clicked or
 * scrolled inside.
 */

import { useEffect, useRef, useState } from "react";
import { useInView, useReducedMotion } from "framer-motion";
import type { Icon as PhosphorIcon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

/** Strong ease-out (entrances/feedback) — the warg/Emil house curve. */
export const EXPO = [0.16, 1, 0.3, 1] as const;

/* ── Motion hooks ──────────────────────────────────────────────────────────
 * All showcase motion is gated on "is this on screen?" so nothing animates (or
 * burns frames) off-screen, and reduced-motion users get the resolved state. */

/** True once the element has entered the viewport; latches (one-shot). */
export function useInViewOnce<T extends Element>(margin = "-15%") {
  const ref = useRef<T>(null);
  // framer's `once` keeps it latched true after the first intersection.
  const inView = useInView(ref, { once: true, margin: margin as never });
  return { ref, inView };
}

/**
 * Phase clock for a looping demo. `delays[i]` is how long phase i is held before
 * advancing; after the last phase it loops back to 0. Idle (off-screen) holds
 * phase 0; reduced-motion parks on the final phase so the resolved state shows.
 */
export function useLoopedPhases(active: boolean, delays: number[], reduce: boolean) {
  const [phase, setPhase] = useState(0);
  const key = delays.join(",");
  useEffect(() => {
    if (!active) {
      setPhase(0);
      return;
    }
    if (reduce) {
      setPhase(delays.length - 1);
      return;
    }
    let p = 0;
    let timer: ReturnType<typeof setTimeout>;
    setPhase(0);
    const tick = () => {
      timer = setTimeout(() => {
        p = (p + 1) % delays.length;
        setPhase(p);
        tick();
      }, delays[p]);
    };
    tick();
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, reduce, key]);
  return phase;
}

/**
 * Count a value from 0 → target with an ease-out cubic over `duration` ms, once
 * `active`. Reduced-motion jumps to the target. Returns the live number so the
 * caller formats it (USD, tokens, plain int) however it likes.
 */
export function useCountUp(
  target: number,
  active: boolean,
  reduce: boolean,
  duration = 1100,
): number {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (!active) {
      setValue(0);
      return;
    }
    if (reduce) {
      setValue(target);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const ease = (t: number) => 1 - Math.pow(1 - t, 3);
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      setValue(target * ease(t));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active, target, duration, reduce]);
  return value;
}

/** Convenience: reduced-motion flag as a plain boolean. */
export function useReduce(): boolean {
  return !!useReducedMotion();
}

/**
 * Fixed "now" anchor for showcase mock data. Using a constant (never Date.now())
 * keeps the server-rendered and first client-rendered timestamps identical, so
 * the absolute-time surfaces never trigger a hydration mismatch.
 */
export const SHOWCASE_NOW = Date.UTC(2026, 5, 18, 17, 3, 8);

/**
 * False on the server and on the first client render, true after mount. Used to
 * gate surfaces that render relative ("3m ago") time deep inside a real console
 * component, which would otherwise differ between server and client.
 */
export function useMounted(): boolean {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted;
}

/* ── Layout primitives ─────────────────────────────────────────────────────*/

/** Small indigo, uppercase, tracked label that sits above every heading. */
export function Eyebrow({
  icon: Icon,
  children,
}: {
  icon?: PhosphorIcon;
  children: React.ReactNode;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] font-medium uppercase tracking-[0.1em] text-accent">
      {Icon ? <Icon size={13} weight="bold" /> : null}
      {children}
    </span>
  );
}

/**
 * Section heading — warg weight restraint (400) at a marketing scale, tight
 * tracking, two-tone (wrap the trailing clause in <span className="text-muted">).
 */
export function SectionHeading({
  children,
  className,
  style,
  as: Tag = "h2",
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  as?: "h1" | "h2";
}) {
  const size =
    Tag === "h1"
      ? "clamp(2rem, 5vw, 3.25rem)"
      : "clamp(1.65rem, 3.4vw, 2.4rem)";
  return (
    <Tag
      className={cn("tracking-[-0.02em] text-foreground", className)}
      style={{ fontWeight: 400, fontSize: size, lineHeight: 1.1, ...style }}
    >
      {children}
    </Tag>
  );
}

/**
 * ShowcaseFrame — the non-interactive "device" that holds a real console
 * surface. It reads as a real, raised app window: crisp hairline border, a
 * faint inset top highlight, and layered ambient shadows (near + far) so the
 * surface floats off the page like Attio's product shots rather than sitting
 * flat as a wireframe. It clips overflow and disables pointer + selection, so
 * the visual animates but can never be clicked or scrolled. `lift` deepens the
 * shadow for hero visuals; every frame still gets real elevation.
 */
export function ShowcaseFrame({
  children,
  className,
  lift = false,
}: {
  children: React.ReactNode;
  className?: string;
  lift?: boolean;
}) {
  return (
    <div
      aria-hidden
      className={cn(
        "pointer-events-none relative select-none overflow-hidden rounded-xl bg-card",
        "ring-1 ring-black/[0.06]",
        // Layered elevation: a tight contact shadow + a soft far shadow.
        lift
          ? "shadow-[0_2px_4px_-2px_rgba(20,22,30,0.10),0_18px_36px_-18px_rgba(20,22,30,0.20),0_48px_90px_-44px_rgba(20,22,30,0.32)]"
          : "shadow-[0_2px_4px_-2px_rgba(20,22,30,0.08),0_14px_30px_-16px_rgba(20,22,30,0.16),0_36px_70px_-44px_rgba(20,22,30,0.22)]",
        className,
      )}
    >
      {/* Inset top highlight — the catch-light that sells a real raised panel. */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 z-10 h-px bg-gradient-to-r from-transparent via-white/70 to-transparent"
      />
      {children}
    </div>
  );
}

/**
 * ShowcaseStage — the ambient environment a showcase floats in: a soft accent
 * glow behind the frame and (for heroes) a calm perpetual drift. This is what
 * turns a bare table into a product shot. `float` adds the drift; `glow` can be
 * turned off for tight feature columns where the surrounding copy already frames
 * it.
 */
export function ShowcaseStage({
  children,
  float = false,
  glow = true,
  className,
}: {
  children: React.ReactNode;
  float?: boolean;
  glow?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("warg-stage", className)}>
      {glow && <span aria-hidden className="warg-stage-glow" />}
      <div className={cn(float && "warg-float")}>{children}</div>
    </div>
  );
}

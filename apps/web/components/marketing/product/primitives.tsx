"use client";

/*
 * PRODUCT PAGE PRIMITIVES - the shared kit every /product/* page is built from.
 *
 * This is the benchmark layer: Monitor is built from these, and Reversibility,
 * Integrity, and Governance reuse them verbatim so every product page shares one
 * structure, rhythm, and motion vocabulary.
 *
 * Design language (warg, binding): Inter 400 for headings (never bold), indigo
 * #5B5BD6 as the only accent, hairline borders, two-tone headings (foreground +
 * muted). The STRUCTURE follows Attio's product pages - eyebrow, large headline,
 * a calm subhead, then a large product visual - but rendered in warg's restraint.
 *
 * The product visuals are real console surfaces (built from the same badge
 * primitives + formatters the console uses) that animate on their own but are
 * NOT interactive: ShowcaseFrame locks pointer + selection and clips overflow,
 * so the feed streams and numbers count up, but nothing can be clicked or
 * scrolled inside.
 */

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useInView, useReducedMotion } from "framer-motion";
import type { Icon as PhosphorIcon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

/** Strong ease-out (entrances/feedback) - the warg/Emil house curve. */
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

/**
 * Section label above a heading. Sentence/lowercase, small, muted - never
 * all-caps, never a numbered chapter marker. `annotation` adds a quiet lowercase
 * mono "/" note for editorial texture (e.g. "/ first-match wins").
 */
export function Eyebrow({
  icon: Icon,
  annotation,
  children,
}: {
  icon?: PhosphorIcon;
  annotation?: string;
  children: React.ReactNode;
}) {
  return (
    <span className="inline-flex items-center gap-2 text-[13px] font-medium text-muted">
      {Icon ? <Icon size={14} className="text-faint" /> : null}
      <span>{children}</span>
      {annotation ? (
        <span className="font-mono text-[12px] font-normal text-faint">{annotation}</span>
      ) : null}
    </span>
  );
}

/**
 * Section heading - warg weight restraint (400) at a marketing scale, tight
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
 * ShowcaseFrame - the non-interactive "device" that holds a real console
 * surface. Elevation is the hairline border only (DESIGN.md: no shadows). It
 * clips overflow and disables pointer + selection, so the visual animates but
 * can never be clicked or scrolled.
 */
export function ShowcaseFrame({
  children,
  className,
  lift: _lift = false,
  landing = false,
}: {
  children: React.ReactNode;
  className?: string;
  /** Kept for call-site compatibility; hero frames use the same hairline border. */
  lift?: boolean;
  /** Inside LandingDemoCard on a colour plate: no outer frame chrome. */
  landing?: boolean;
}) {
  return (
    <div
      aria-hidden
      className={cn(
        "pointer-events-none relative select-none overflow-hidden bg-card",
        landing ? "rounded-none border-0" : "rounded-xl border border-border",
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * StreamConveyor - a live feed whose outer box NEVER changes size, so the page
 * below it can never reflow. This is the only correct way to do an inserting feed
 * (per Emil: animate transform + opacity only, never height/width/layout).
 *
 * How it works: a clip locked to an EXACT pixel height (visible × measured row
 * height) holds a track of rows. To add a row we (1) prepend it so the track
 * briefly holds visible+1 rows, (2) jump the track up one row with no transition
 * so the view is visually identical, (3) on the next frame slide the track back
 * to 0 with a transform transition - the new row slides in at the top while the
 * oldest slides out under the clip, (4) once the slide ends we drop the now-hidden
 * overflow row with no visible change. Only `transform` ever animates; the clip
 * height is constant. Seed rows render statically.
 *
 * `renderRow` receives `settled` (false for the freshly-arrived row until
 * `settleMs` passes - used to flip an integrity badge checking → verified, a
 * color/icon swap with no size change) and the row's 1-based `index`.
 */
const CONVEYOR_EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

export function StreamConveyor<T>({
  seed,
  produce,
  idOf,
  visible,
  active,
  intervalMs = 1800,
  settleMs = 600,
  slideMs = 460,
  renderRow,
}: {
  seed: T[];
  produce: (n: number) => T;
  idOf: (t: T) => string;
  visible: number;
  active: boolean;
  intervalMs?: number;
  settleMs?: number;
  slideMs?: number;
  renderRow: (item: T, opts: { settled: boolean; index: number }) => React.ReactNode;
}) {
  const [buffer, setBuffer] = useState<T[]>(seed);
  const [translate, setTranslate] = useState(0);
  const [sliding, setSliding] = useState(false);
  const [settled, setSettled] = useState<Set<string>>(() => new Set(seed.map(idOf)));
  const [rowH, setRowH] = useState(0);

  const trackRef = useRef<HTMLDivElement>(null);
  const cursor = useRef(seed.length);
  // Keep the latest callbacks without restarting the timer loop every render.
  const fns = useRef({ produce, idOf });
  fns.current = { produce, idOf };

  // Measure one row once, so the clip can lock to an exact pixel height. Until
  // then the clip is auto (= the natural height of the seed rows), so locking is
  // seamless and never shifts the page.
  useLayoutEffect(() => {
    if (rowH !== 0) return;
    const first = trackRef.current?.firstElementChild as HTMLElement | null;
    if (first?.offsetHeight) setRowH(first.offsetHeight);
  });

  useEffect(() => {
    if (!active || rowH === 0) return;
    let alive = true;
    let pushT: ReturnType<typeof setTimeout>;
    let trimT: ReturnType<typeof setTimeout>;
    let settleT: ReturnType<typeof setTimeout>;
    let raf1 = 0;
    let raf2 = 0;

    const tick = () => {
      const item = fns.current.produce(cursor.current++);
      const id = fns.current.idOf(item);
      setBuffer((prev) => [item, ...prev]);
      setSliding(false);
      setTranslate(-rowH);
      raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          if (!alive) return;
          setSliding(true);
          setTranslate(0);
        });
      });
      trimT = setTimeout(() => {
        if (!alive) return;
        // Slide is done: drop the overflow row and release the compositor layer
        // (sliding=false → will-change:auto) so static text isn't kept on its own
        // layer between ticks, which can subtly re-rasterize/blur it.
        setBuffer((prev) => prev.slice(0, visible));
        setSliding(false);
      }, slideMs + 60);
      settleT = setTimeout(() => {
        if (alive) setSettled((prev) => new Set(prev).add(id));
      }, settleMs);
      pushT = setTimeout(tick, intervalMs);
    };
    pushT = setTimeout(tick, intervalMs);
    return () => {
      alive = false;
      clearTimeout(pushT);
      clearTimeout(trimT);
      clearTimeout(settleT);
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [active, rowH, visible, intervalMs, settleMs, slideMs]);

  return (
    <div
      style={{ height: rowH ? visible * rowH : undefined }}
      className="relative overflow-hidden"
    >
      <div
        ref={trackRef}
        style={{
          transform: `translateY(${translate}px)`,
          transition: sliding ? `transform ${slideMs}ms ${CONVEYOR_EASE}` : "none",
          // Only promote to a layer while actually sliding; a permanent
          // will-change keeps text on its own layer and can blur it.
          willChange: sliding ? "transform" : "auto",
          backfaceVisibility: "hidden",
        }}
      >
        {buffer.map((item, i) => (
          // Lock each row to the measured pixel height so the stacked rows always
          // sum to exactly the clip height - no sub-pixel sliver of the next row
          // peeking through as the track slides.
          <div key={idOf(item)} style={rowH ? { height: rowH } : undefined}>
            {renderRow(item, { settled: settled.has(idOf(item)), index: i + 1 })}
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Wide console tables on marketing pages: on mobile, allow a calm horizontal
 * pan (Attio-style) instead of clipping columns. From `sm` up the parent frame
 * clips as usual.
 */
export function ShowcaseScroll({
  children,
  minWidth = "720px",
}: {
  children: React.ReactNode;
  minWidth?: string;
}) {
  return (
    <div className="relative">
      <div className="overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch] sm:overflow-hidden">
        <div style={{ minWidth }}>{children}</div>
      </div>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-card to-transparent sm:hidden"
      />
    </div>
  );
}

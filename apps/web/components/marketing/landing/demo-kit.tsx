"use client";

/*
 * Landing demo kit - Creed's marketing layout system on warg tokens.
 *
 * The system (lifted 1:1 from creed.md's below-hero sections):
 *  - LoopRow:   an alternating storyteller row. One surface card holding the
 *    explainer copy on one side and a flat colour PLATE on the other, with a
 *    fixed-width demo card floating on the plate. Uniform min-height across
 *    rows so nothing grows or shrinks between sections.
 *  - PlateCard: a bento tile. Plate on top (equal-height via grid, or square
 *    in the numbered 3-up), copy below.
 *  - DemoCard:  the white surface card the mini product UI floats on.
 *  - useLoopSequence: the step machine driving each auto-playing demo.
 *    Off-screen it rewinds; under reduced motion it parks on a resting frame.
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { SectionHeading } from "@/components/marketing/product/primitives";
import { cn } from "@/lib/utils";

export const EASE = [0.22, 1, 0.36, 1] as const;

/* Optimistic in-view tracker: reports true immediately, pauses only once the
 * element is actually scrolled off-screen. */
export function useInViewLoose(ref: React.RefObject<HTMLElement | null>) {
  const [inView, setInView] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => setInView(entries[0]?.isIntersecting ?? true),
      { threshold: 0.3 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
  return inView;
}

/** Looping step machine. `durations[i]` = hold time on step i before advancing;
 *  wraps. Off-screen rewinds to 0; reduced motion parks on `restStep`. */
export function useLoopSequence(durations: readonly number[], restStep: number) {
  const ref = useRef<HTMLDivElement | null>(null);
  const inView = useInViewLoose(ref);
  const reduce = useReducedMotion();
  const playing = inView && !reduce;
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (!playing) {
      setStep(reduce ? restStep : 0);
      return;
    }
    const timer = window.setTimeout(
      () => setStep((s) => (s + 1) % durations.length),
      durations[step],
    );
    return () => window.clearTimeout(timer);
  }, [playing, step, reduce, restStep, durations]);

  return { ref, step, setStep, playing };
}

/** Typewriter: types `text` while `run`, clears otherwise. */
export function useTypewriter(text: string, run: boolean) {
  const [typed, setTyped] = useState("");
  useEffect(() => {
    if (!run) {
      setTyped("");
      return;
    }
    setTyped("");
    let i = 0;
    const id = window.setInterval(() => {
      i += 1;
      setTyped(text.slice(0, i));
      if (i >= text.length) window.clearInterval(id);
    }, 42);
    return () => window.clearInterval(id);
  }, [run, text]);
  return typed;
}

/** Eases a displayed integer 0 -> target when `run` flips true. */
export function useCountUp(target: number, run: boolean, animate: boolean) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (!run) {
      setValue(0);
      return;
    }
    if (!animate) {
      setValue(target);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const duration = 760;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setValue(Math.round(eased * target));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [run, animate, target]);
  return value;
}

/** Reveals a string word by word in a smooth waterfall cascade. Each word holds
 *  its layout space (inline-block) so nothing reflows. */
export function WaterfallText({ text, play }: { text: string; play: boolean }) {
  const words = useMemo(() => text.split(" "), [text]);
  return (
    <>
      {words.map((word, i) => (
        <motion.span
          key={i}
          className="mr-[0.28em] inline-block"
          initial={false}
          animate={
            play
              ? { opacity: 1, y: 0, filter: "blur(0px)" }
              : { opacity: 0, y: 4, filter: "blur(3px)" }
          }
          transition={{ duration: 0.32, delay: play ? i * 0.045 : 0, ease: EASE }}
        >
          {word}
        </motion.span>
      ))}
    </>
  );
}

/** Scroll reveal: fades + rises a block the first time it enters the viewport
 *  (family.co-style section entrances). Full transform strings so the motion is
 *  hardware-accelerated; reduced motion renders static. */
export function Reveal({
  children,
  delay = 0,
  className,
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  if (reduce) return <div className={className}>{children}</div>;
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, transform: "translateY(26px) scale(0.985)" }}
      whileInView={{ opacity: 1, transform: "translateY(0px) scale(1)" }}
      viewport={{ once: true, margin: "0px 0px -60px 0px" }}
      transition={{ duration: 0.65, delay, ease: EASE }}
    >
      {children}
    </motion.div>
  );
}

/** family.co's headline treatment: each word rises out of its own overflow
 *  mask with a slight settle-rotate. Percentage transforms, so the motion is
 *  exactly the word's own height at any viewport size. `mode="mount"` plays on
 *  load (hero); `mode="view"` plays on first scroll into view. */
export function CascadeText({
  text,
  mode = "view",
  delay = 0,
  stagger = 0.05,
}: {
  text: string;
  mode?: "view" | "mount";
  delay?: number;
  stagger?: number;
}) {
  const reduce = useReducedMotion();
  const words = useMemo(() => text.split(" "), [text]);
  if (reduce) return <>{text}</>;
  return (
    /* The in-view observer lives on this UNCLIPPED wrapper. The words start
     * fully outside their overflow-hidden masks, so observing the words
     * themselves would report them as never visible. Variants propagate the
     * trigger down. */
    <motion.span
      initial="hidden"
      {...(mode === "mount"
        ? { animate: "show" }
        : {
            whileInView: "show",
            viewport: { once: true, margin: "0px 0px -40px 0px" },
          })}
    >
      {words.map((word, i) => (
        // The trailing space lives OUTSIDE the mask - trailing whitespace
        // inside an inline-block collapses and the words would run together.
        <span key={i}>
          <span
            /* The mask. Bottom padding keeps descenders (y/g/p) from clipping;
             * baseline alignment keeps the word sitting exactly in the line. */
            className="inline-block overflow-hidden pb-[0.1em]"
          >
            <motion.span
              className="inline-block will-change-transform"
              variants={{
                hidden: { opacity: 0, transform: "translateY(115%) rotate(2.5deg)" },
                show: {
                  opacity: 1,
                  transform: "translateY(0%) rotate(0deg)",
                  transition: { duration: 0.55, delay: delay + i * stagger, ease: EASE },
                },
              }}
            >
              {word}
            </motion.span>
          </span>
          {i < words.length - 1 ? " " : null}
        </span>
      ))}
    </motion.span>
  );
}

/** The white surface card the mini product UI floats on. */
export function DemoCard({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        // overflow-hidden: internal demo motion is clipped to the card, so a
        // step can never paint outside the surface at any viewport size.
        "flex w-full flex-col overflow-hidden rounded-[14px] border border-border bg-card p-4",
        "shadow-[0_8px_24px_rgba(15,17,26,0.06)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.4)]",
        className,
      )}
    >
      {children}
    </div>
  );
}

/* ── ConsoleFrame — the product, miniaturized ───────────────────────────────
 * Shell v4 at demo scale: the grey chrome ground, the labeled sidebar
 * (workspace mark, grouped nav, the amber Approvals count), and the floating
 * white canvas with its toolbar. Every animated landing demo renders INSIDE
 * this frame so what moves on the marketing page is unmistakably the same
 * surface the buyer will operate. Static nav — it's a portrait, not an app. */

const FRAME_NAV: { group: string | null; items: { id: string; label: string; badge?: string }[] }[] = [
  { group: null, items: [{ id: "home", label: "Home" }] },
  {
    group: "Monitor",
    items: [
      { id: "activity", label: "Activity" },
      { id: "runs", label: "Runs" },
      { id: "approvals", label: "Approvals", badge: "25" },
      { id: "agents", label: "Agents" },
      { id: "costs", label: "Costs" },
    ],
  },
  {
    group: "Governance",
    items: [
      { id: "rules", label: "Rules" },
      { id: "tiers", label: "Trust tiers" },
    ],
  },
  {
    group: "Evidence",
    items: [
      { id: "reversals", label: "Reversals" },
      { id: "integrity", label: "Integrity" },
    ],
  },
];

export function ConsoleFrame({
  page,
  title,
  meta,
  sidebar = true,
  children,
  className,
}: {
  /** Which nav row reads active (matches FRAME_NAV ids). */
  page: string;
  /** Canvas toolbar title — the real pages' toolbar grammar (title + count). */
  title: string;
  meta?: ReactNode;
  /** The 3-up tiles are too narrow for the sidebar; canvas-only keeps the
   *  toolbar + hairline grammar without cramming nav into 190px. */
  sidebar?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex w-full overflow-hidden rounded-[14px] border border-border bg-surface",
        "shadow-[0_8px_24px_rgba(15,17,26,0.06)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.4)]",
        className,
      )}
    >
      {sidebar && (
        <aside className="hidden w-[108px] shrink-0 flex-col px-1.5 pb-2 pt-2 sm:flex" inert>
          <div className="flex items-center gap-1.5 px-1.5 pb-1.5">
            <span className="grid h-[15px] w-[15px] shrink-0 place-items-center rounded-[4px] bg-[#8250DF] text-[8px] font-semibold leading-none text-white">
              L
            </span>
            <span className="truncate text-[9.5px] font-medium text-foreground">Loom &amp; Co</span>
          </div>
          <nav className="flex flex-col">
            {FRAME_NAV.map((g) => (
              <div key={g.group ?? "root"} className="flex flex-col">
                {g.group && (
                  <span className="px-1.5 pb-0.5 pt-2 text-[8px] font-medium text-faint">
                    {g.group}
                  </span>
                )}
                {g.items.map((it) => (
                  <span
                    key={it.id}
                    className={cn(
                      "flex h-[19px] items-center gap-1 rounded-[5px] px-1.5 text-[9.5px] leading-none",
                      it.id === page
                        ? "bg-foreground/[0.06] font-medium text-foreground"
                        : "text-muted",
                    )}
                  >
                    <span className="truncate">{it.label}</span>
                    {it.badge && (
                      <span className="ml-auto text-[8.5px] tabular-nums text-pending">
                        {it.badge}
                      </span>
                    )}
                  </span>
                ))}
              </div>
            ))}
          </nav>
        </aside>
      )}
      <div
        className={cn(
          "my-1.5 mr-1.5 flex min-w-0 flex-1 flex-col overflow-hidden rounded-[10px] border border-border bg-card",
          sidebar ? "ml-1.5 sm:ml-0" : "ml-1.5",
        )}
      >
        <div className="flex h-8 shrink-0 items-center gap-1.5 border-b border-border px-3">
          <span className="text-[11px] font-medium text-foreground">{title}</span>
          {meta && <span className="min-w-0 truncate text-[10px] tabular-nums text-muted">{meta}</span>}
        </div>
        <div className="flex min-h-0 flex-1 flex-col px-3 py-2.5">{children}</div>
      </div>
    </div>
  );
}

/** Centered section heading + subline. The headline cascades in word by word
 *  (family.co); the subline follows with a soft rise. */
export function LandingSectionHeading({
  headline,
  subline,
  className,
}: {
  headline: string;
  subline?: string;
  className?: string;
}) {
  return (
    <div className={cn("mx-auto max-w-3xl px-2 text-center sm:px-0", className)}>
      <SectionHeading className="justify-center text-center">
        <CascadeText text={headline} />
      </SectionHeading>
      {subline ? (
        <Reveal delay={0.18}>
          <p className="mx-auto mt-4 max-w-2xl text-[16px] leading-relaxed text-muted sm:text-[17px]">
            {subline}
          </p>
        </Reveal>
      ) : null}
    </div>
  );
}

/** One alternating storyteller row: copy on one side, the demo on a flat colour
 *  plate on the other. `flip` swaps sides on desktop. The plate has a uniform
 *  min-height across rows and the demo hugs a fixed max width, so every row
 *  reads the same size and internal expand/collapse never shifts the layout. */
export function LoopRow({
  title,
  body,
  plate,
  flip = false,
  children,
}: {
  title: string;
  body: string;
  plate: string;
  flip?: boolean;
  children: ReactNode;
}) {
  const reduce = useReducedMotion();
  return (
    <Reveal>
      <article className="rounded-2xl bg-surface p-3 md:p-4">
        <div className="grid items-stretch gap-3 lg:grid-cols-2 lg:gap-4">
          <div
            className={cn(
              "flex flex-col justify-center px-4 py-6 md:px-8",
              flip ? "lg:order-2" : "lg:order-1",
            )}
          >
            <h3 className="text-[1.55rem] font-medium leading-[1.12] tracking-[-0.025em] text-foreground md:text-[1.85rem]">
              <CascadeText text={title} delay={0.1} />
            </h3>
            <Reveal delay={0.28}>
              <p className="mt-3.5 max-w-md text-[15px] leading-relaxed text-secondary sm:text-[16px]">
                {body}
              </p>
            </Reveal>
          </div>
          <div className={cn("flex", flip ? "lg:order-1" : "lg:order-2")}>
            {/* overflow-hidden: whatever the demo animates, it stays on the
             * plate. Fluid min-height so small screens don't get a tall void. */}
            <div
              className="flex min-h-[clamp(320px,88vw,420px)] w-full items-center justify-center overflow-hidden rounded-[16px] p-5"
              style={{ backgroundColor: plate }}
            >
              {/* The demo settles onto the plate a beat after the row lands. */}
              <motion.div
                className="w-full max-w-[480px]"
                inert
                initial={
                  reduce ? false : { opacity: 0, transform: "translateY(4%) scale(0.96)" }
                }
                whileInView={{ opacity: 1, transform: "translateY(0%) scale(1)" }}
                viewport={{ once: true, margin: "0px 0px -60px 0px" }}
                transition={{ duration: 0.7, delay: 0.15, ease: EASE }}
              >
                {children}
              </motion.div>
            </div>
          </div>
        </div>
      </article>
    </Reveal>
  );
}

/** A bento tile: flat colour plate with the demo floating on it, copy below.
 *  `square` makes the plate aspect-square at the 3-up desktop width. */
export function PlateCard({
  plateColor,
  number,
  numberColor,
  title,
  body,
  square = false,
  delay = 0,
  children,
}: {
  plateColor: string;
  number?: string;
  numberColor?: string;
  title: string;
  body: string;
  square?: boolean;
  /** Reveal stagger inside a grid row. */
  delay?: number;
  children: ReactNode;
}) {
  const reduce = useReducedMotion();
  return (
    <Reveal delay={delay} className={cn(!square && "h-full")}>
      <article
        className={cn(
          "group flex h-full flex-col rounded-2xl bg-surface p-3 md:p-4",
          "transition-[transform,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-[0_18px_40px_-18px_rgba(15,17,26,0.18)]",
        )}
        style={{ transitionTimingFunction: "var(--ease-out)" }}
      >
        <div
          className={cn(
            "relative flex items-center justify-center overflow-hidden rounded-xl p-4 sm:p-6",
            square ? "lg:aspect-square" : "min-h-[clamp(300px,80vw,380px)] flex-1",
          )}
          style={{ backgroundColor: plateColor }}
        >
          <motion.div
            className="relative w-full"
            initial={
              reduce ? false : { opacity: 0, transform: "translateY(4%) scale(0.96)" }
            }
            whileInView={{ opacity: 1, transform: "translateY(0%) scale(1)" }}
            viewport={{ once: true, margin: "0px 0px -60px 0px" }}
            transition={{ duration: 0.7, delay: delay + 0.15, ease: EASE }}
          >
            {children}
          </motion.div>
        </div>
        <div className="mt-4 px-1 md:mt-5">
          <h3 className="text-[16px] font-medium leading-snug tracking-[-0.01em] text-foreground">
            {number ? (
              <span className="mr-2 font-semibold" style={{ color: numberColor }}>
                {number}
              </span>
            ) : null}
            {title}
          </h3>
          <p className="mt-2 text-[14px] leading-relaxed text-secondary">{body}</p>
        </div>
      </article>
    </Reveal>
  );
}

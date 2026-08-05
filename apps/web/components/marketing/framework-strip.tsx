"use client";

/*
 * Landing SECTION 3 - "Drop warg in front of any agent" framework strip.
 *
 * Supabase's "Use [tool] with [framework]" interaction, on warg's identity:
 * an icon-only row of the agent frameworks we integrate with. Hover-driven, NO
 * auto-cycle - hovering an icon lifts it onto a pastel plate chip (each mark
 * owns a tint), fades the others back, and crossfades the headline's second
 * line to that name in the matching ink. At rest line 2 reads "any agent".
 *
 * Motion (Emil): the chip fades + subtly scales in, dims cross-fade, and the
 * headline swaps with a small translateY - all transform/opacity on ease-out-
 * expo (fast in, soft settle). Reduced-motion keeps the dim/highlight + headline
 * swap (opacity only) and drops the scale/translate.
 */

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { FRAMEWORK_BRANDS, FrameworkMark } from "@/components/marketing/brand-marks";
import { CascadeText, Reveal } from "@/components/marketing/landing/demo-kit";

const EXPO = [0.16, 1, 0.3, 1] as const;
const ICON = 22;

/* Pastel plate + deep ink pairs (family.co-style), cycled across the marks.
 * The active chip takes the tint, the headline word takes the ink. */
const TINTS = [
  { plate: "var(--plate-indigo)", ink: "var(--ink-indigo)" },
  { plate: "var(--plate-mint)", ink: "var(--ink-mint)" },
  { plate: "var(--plate-amber)", ink: "var(--ink-amber)" },
  { plate: "var(--plate-sky)", ink: "var(--ink-sky)" },
  { plate: "var(--plate-rose)", ink: "var(--ink-rose)" },
] as const;

const tintFor = (i: number) => TINTS[i % TINTS.length]!;

const WIDEST = FRAMEWORK_BRANDS.reduce((a, b) => (b.name.length > a.name.length ? b : a)).name;

/* True on touch devices that can't hover - there we auto-cycle instead. */
function useCoarsePointer() {
  const [coarse, setCoarse] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(hover: none), (pointer: coarse)");
    const update = () => setCoarse(mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);
  return coarse;
}

export function FrameworkStrip() {
  const reduce = useReducedMotion();
  const coarse = useCoarsePointer();
  const [active, setActive] = useState<number | null>(null);
  const [inView, setInView] = useState(false);
  const ref = useRef<HTMLElement | null>(null);
  const label = active === null ? "any agent" : FRAMEWORK_BRANDS[active]!.name;

  useEffect(() => {
    if (!coarse) return;
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), {
      threshold: 0.3,
    });
    io.observe(el);
    return () => io.disconnect();
  }, [coarse]);

  // No hover on touch - auto-cycle through the marks while the strip is on screen.
  useEffect(() => {
    if (!coarse || !inView) return;
    const id = setInterval(() => {
      setActive((a) => (a === null ? 0 : (a + 1) % FRAMEWORK_BRANDS.length));
    }, 1900);
    return () => clearInterval(id);
  }, [coarse, inView]);

  const ink = active === null ? undefined : tintFor(active).ink;

  return (
    <section ref={ref} className="px-5 py-14 sm:py-20">
      <Reveal className="mx-auto flex max-w-5xl flex-col items-center gap-8 text-center lg:flex-row lg:items-center lg:justify-between lg:gap-12 lg:text-left">
        {/* Headline - line 1 fixed/muted, line 2 = active name (default "any agent") */}
        <div className="shrink-0 leading-[1.15] tracking-[-0.01em]">
          <p className="text-[22px] text-muted sm:text-[26px]">
            <CascadeText text="Drop warg in front of" />
          </p>
          <div className="relative text-[22px] font-medium text-foreground sm:text-[26px]">
            <span aria-hidden className="invisible block whitespace-nowrap">
              {WIDEST}
            </span>
            <AnimatePresence initial={false} mode="wait">
              <motion.span
                key={label}
                className="absolute inset-0 block whitespace-nowrap will-change-transform"
                style={ink ? { color: ink } : undefined}
                initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8, filter: "blur(4px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, y: -8, filter: "blur(4px)" }}
                transition={{ duration: 0.28, ease: EXPO }}
              >
                {label}
              </motion.span>
            </AnimatePresence>
          </div>
        </div>

        {/* Icon-only row - hover-driven on pointer devices; on touch it auto-cycles. */}
        <ul
          className="flex w-full flex-wrap items-center justify-center gap-2.5 sm:w-auto"
          onMouseLeave={() => setActive(null)}
        >
          {FRAMEWORK_BRANDS.map((brand, i) => {
            const isActive = active === i;
            const dimmed = active !== null && !isActive;
            const tint = tintFor(i);
            return (
              <li key={brand.id}>
                <button
                  type="button"
                  aria-label={brand.name}
                  onMouseEnter={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                  className="relative grid h-12 w-12 place-items-center rounded-xl outline-none transition-transform duration-150 ease-out active:scale-[0.96] focus-visible:ring-2 focus-visible:ring-foreground/30"
                >
                  <motion.span
                    aria-hidden
                    initial={false}
                    animate={{ opacity: isActive ? 1 : 0, scale: isActive ? 1 : reduce ? 1 : 0.85 }}
                    transition={{ duration: 0.25, ease: EXPO }}
                    className="absolute inset-0 rounded-xl"
                    style={{ backgroundColor: tint.plate }}
                  />
                  <motion.span
                    aria-hidden
                    initial={false}
                    animate={{ opacity: isActive ? 1 : dimmed ? 0.2 : 0.5 }}
                    transition={{ duration: 0.25, ease: EXPO }}
                    className="relative grid place-items-center"
                    style={{ color: isActive ? tint.ink : "rgb(var(--foreground))" }}
                  >
                    <FrameworkMark id={brand.id} size={ICON} />
                  </motion.span>
                </button>
              </li>
            );
          })}
        </ul>
      </Reveal>
    </section>
  );
}

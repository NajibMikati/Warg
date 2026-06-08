"use client";

/*
 * Landing SECTION 3 — "Drop warg in front of any agent" framework strip.
 *
 * Supabase's "Use [tool] with [framework]" interaction, on warg's identity:
 * an icon-only row of the agent frameworks we integrate with. Hover-driven, NO
 * auto-cycle — hovering an icon un-dims it into a hairline "chip", fades the
 * others further back, and crossfades the headline's second line to that name.
 * At rest everything is equally muted and line 2 reads "any agent".
 *
 * Motion (Emil): the chip fades + subtly scales in, dims cross-fade, and the
 * headline swaps with a small translateY — all transform/opacity on ease-out-
 * expo (fast in, soft settle). Reduced-motion keeps the dim/highlight + headline
 * swap (opacity only) and drops the scale/translate.
 */

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  SiAnthropic,
  SiLangchain,
  SiLanggraph,
  SiCrewai,
  SiVercel,
  SiPydantic,
} from "@icons-pack/react-simple-icons";

const EXPO = [0.16, 1, 0.3, 1] as const;
const ICON = 22;

/* OpenAI's mark isn't in this Simple Icons build — inline the official path. */
function OpenAIMark() {
  return (
    <svg width={ICON} height={ICON} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z" />
    </svg>
  );
}

/* Clean neutral monochrome monogram for marks not in Simple Icons. */
function LetterMark({ text }: { text: string }) {
  return (
    <span
      aria-hidden
      className="inline-flex items-center justify-center font-semibold leading-none tracking-tight"
      style={{ width: ICON, height: ICON, fontSize: Math.round(ICON * 0.62) }}
    >
      {text}
    </span>
  );
}

const FRAMEWORKS: { name: string; mark: React.ReactNode }[] = [
  { name: "OpenAI", mark: <OpenAIMark /> },
  { name: "Anthropic", mark: <SiAnthropic size={ICON} aria-hidden /> },
  { name: "LangChain", mark: <SiLangchain size={ICON} aria-hidden /> },
  { name: "LangGraph", mark: <SiLanggraph size={ICON} aria-hidden /> },
  { name: "LlamaIndex", mark: <LetterMark text="ll" /> },
  { name: "CrewAI", mark: <SiCrewai size={ICON} aria-hidden /> },
  { name: "AutoGen", mark: <LetterMark text="AG" /> },
  { name: "Vercel AI SDK", mark: <SiVercel size={ICON} aria-hidden /> },
  { name: "Pydantic AI", mark: <SiPydantic size={ICON} aria-hidden /> },
  { name: "Mastra", mark: <LetterMark text="M" /> },
];

const WIDEST = "Vercel AI SDK";

/* True on touch devices that can't hover — there we auto-cycle instead. */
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
  const label = active === null ? "any agent" : FRAMEWORKS[active]!.name;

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

  // No hover on touch — auto-cycle through the marks while the strip is on screen.
  useEffect(() => {
    if (!coarse || !inView) return;
    const id = setInterval(() => {
      setActive((a) => (a === null ? 0 : (a + 1) % FRAMEWORKS.length));
    }, 1900);
    return () => clearInterval(id);
  }, [coarse, inView]);

  return (
    <section ref={ref} className="px-5 py-14 sm:py-20">
      <div className="mx-auto flex max-w-5xl flex-col items-center gap-8 text-center lg:flex-row lg:items-center lg:justify-between lg:gap-12 lg:text-left">
        {/* Headline — line 1 fixed/muted, line 2 = active name (default "any agent") */}
        <div className="shrink-0 leading-[1.15] tracking-[-0.01em]">
          <p className="text-[22px] text-muted sm:text-[26px]">Drop warg in front of</p>
          <div className="relative text-[22px] font-medium text-foreground sm:text-[26px]">
            <span aria-hidden className="invisible block whitespace-nowrap">
              {WIDEST}
            </span>
            <AnimatePresence initial={false} mode="wait">
              <motion.span
                key={label}
                className="absolute inset-0 block whitespace-nowrap will-change-transform"
                initial={reduce ? { opacity: 0 } : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: EXPO }}
              >
                {label}
              </motion.span>
            </AnimatePresence>
          </div>
        </div>

        {/* Icon-only row — hover-driven on pointer devices; on touch it auto-cycles.
            On phones it's a tidy, centred 5×2 grid; from sm up an even single row. */}
        <ul
          className="grid w-full grid-cols-5 place-items-center gap-y-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:gap-2.5"
          onMouseLeave={() => setActive(null)}
        >
          {FRAMEWORKS.map((f, i) => {
            const isActive = active === i;
            const dimmed = active !== null && !isActive;
            return (
              <li key={f.name}>
                <button
                  type="button"
                  aria-label={f.name}
                  onMouseEnter={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                  className="relative grid h-12 w-12 place-items-center rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                >
                  <motion.span
                    aria-hidden
                    initial={false}
                    animate={{ opacity: isActive ? 1 : 0, scale: isActive ? 1 : reduce ? 1 : 0.85 }}
                    transition={{ duration: 0.25, ease: EXPO }}
                    className="absolute inset-0 rounded-xl border border-border bg-card"
                  />
                  <motion.span
                    aria-hidden
                    initial={false}
                    animate={{ opacity: isActive ? 1 : dimmed ? 0.2 : 0.5 }}
                    transition={{ duration: 0.25, ease: EXPO }}
                    className="relative grid place-items-center text-foreground"
                  >
                    {f.mark}
                  </motion.span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

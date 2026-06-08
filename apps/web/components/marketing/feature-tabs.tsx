"use client";

/*
 * Landing SECTION 4 — the tabbed feature demo.
 *
 * Supabase's "Stay productive… without leaving the dashboard" section, on warg's
 * identity: a headline, a row of pill toggles naming SPECIFIC features, and a
 * Screen.studio-style window frame showing a short recorded demo per tab.
 *
 * The tabs tell the story end-to-end: connect → govern → reverse → trust →
 * verify. Each tab owns a 16:9 <video> slot (preload="none" + <source>) so real
 * Screen.studio recordings drop in later; for now a clean placeholder (play glyph
 * + a line naming what the real demo shows) sits over the slot.
 *
 * Motion (Emil): switching tabs crossfades + slides the demo (translateY 8→0,
 * ~300ms ease-out-expo) — never a hard cut, never auto-cycling. The active pill's
 * fill transitions ~200ms. The section staggers in on scroll-into-view. Reduced-
 * motion keeps the opacity crossfade and drops every translate.
 */

import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion, type Variants } from "framer-motion";
import { Play } from "@phosphor-icons/react";

const EXPO = [0.16, 1, 0.3, 1] as const;

type Tab = {
  id: string;
  pill: string;
  caption: string;
  /** One line naming what the real recording will show. */
  shows: string;
  /** Future Screen.studio recording — file drops in here later. */
  src: string;
};

const TABS: Tab[] = [
  {
    id: "gateway",
    pill: "Gateway",
    caption: "Change one base URL — watch your first event appear.",
    shows: "Pointing an agent at the warg gateway and its first action landing live in Monitor.",
    src: "/demos/gateway.mp4",
  },
  {
    id: "guardrail-rules",
    pill: "Guardrail rules",
    caption: "Type a rule — an agent action is blocked live.",
    shows: "Writing a guardrail rule and watching an agent action get blocked in real time.",
    src: "/demos/guardrail-rules.mp4",
  },
  {
    id: "causal-undo",
    pill: "Causal undo",
    caption: "Click undo — the causal cone executes and links back.",
    shows: "Running a causal-consistent rollback that reverses dependents in reverse order.",
    src: "/demos/causal-undo.mp4",
  },
  {
    id: "trust-tiers",
    pill: "Trust tiers",
    caption: "An agent earns autonomy — or gets demoted.",
    shows: "An agent earning a promotion, then the circuit breaker demoting one that misbehaves.",
    src: "/demos/trust-tiers.mp4",
  },
  {
    id: "evidence-panel",
    pill: "Evidence panel",
    caption: "Open an event, verify the hash chain, catch a tamper.",
    shows: "Opening an event and recomputing the hash chain to catch a tampered record.",
    src: "/demos/evidence-panel.mp4",
  },
];

const DEFAULT_TAB = 1; // Guardrail rules

const rise: Variants = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EXPO } },
};
const riseReduced: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { duration: 0.4 } },
};

export function FeatureTabs() {
  const reduce = useReducedMotion();
  const [active, setActive] = useState(DEFAULT_TAB);
  const tab = TABS[active]!;

  const container: Variants = {
    hidden: {},
    show: { transition: { staggerChildren: 0.08, delayChildren: 0.04 } },
  };
  const item = reduce ? riseReduced : rise;

  return (
    <section className="px-5 py-14 sm:py-20">
      <motion.div
        variants={container}
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, margin: "-100px" }}
        className="mx-auto max-w-5xl"
      >
        {/* Headline */}
        <motion.header variants={item} className="mx-auto mb-8 max-w-2xl text-center sm:mb-10">
          <h2
            className="tracking-[-0.02em] text-foreground"
            style={{ fontWeight: 400, fontSize: "clamp(1.75rem, 3.2vw, 2.5rem)", lineHeight: 1.12 }}
          >
            See it work
            <br />
            <span className="text-muted">across every step an agent takes.</span>
          </h2>
        </motion.header>

        {/* Pill toggles — scrollable strip on mobile, centered wrap from sm up */}
        <motion.div variants={item}>
          <div
            role="tablist"
            aria-label="Feature demos"
            className="-mx-5 flex snap-x snap-mandatory gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:flex-wrap sm:justify-center sm:overflow-visible sm:px-0"
          >
            {TABS.map((t, i) => {
              const on = i === active;
              return (
                <button
                  key={t.id}
                  role="tab"
                  type="button"
                  aria-selected={on}
                  onClick={() => setActive(i)}
                  className={`relative h-10 shrink-0 snap-start whitespace-nowrap rounded-full px-4 text-[13.5px] font-medium outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-accent/50 ${
                    on
                      ? "border border-accent/30 bg-accent/10 text-foreground"
                      : "border border-transparent text-muted hover:bg-foreground/[0.04] hover:text-foreground"
                  }`}
                >
                  {t.pill}
                </button>
              );
            })}
          </div>
        </motion.div>

        {/* Per-tab caption */}
        <motion.div variants={item} className="relative mx-auto mt-4 flex h-5 max-w-xl items-center justify-center">
          <AnimatePresence initial={false} mode="wait">
            <motion.p
              key={tab.id}
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: EXPO }}
              className="absolute px-4 text-center text-[13px] text-muted"
            >
              {tab.caption}
            </motion.p>
          </AnimatePresence>
        </motion.div>

        {/* Screen.studio-style window frame */}
        <motion.div variants={item} className="mx-auto mt-7 max-w-4xl sm:mt-8">
          <div className="overflow-hidden rounded-xl border border-border bg-card shadow-[0_1px_2px_rgba(15,17,26,0.04),0_18px_40px_-24px_rgba(15,17,26,0.18)]">
            {/* title bar with traffic-light chrome */}
            <div className="flex items-center gap-1.5 border-b border-border bg-surface px-3 py-2.5 sm:px-4">
              <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57] sm:h-3 sm:w-3" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e] sm:h-3 sm:w-3" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#28c840] sm:h-3 sm:w-3" />
              <span className="ml-2 truncate font-mono text-[11px] text-faint sm:ml-3 sm:text-[12px]">
                warg · {tab.pill}
              </span>
            </div>

            {/* 16:9 demo slot */}
            <div className="p-2 sm:p-3">
              <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-inset">
                <AnimatePresence initial={false} mode="wait">
                  <motion.div
                    key={tab.id}
                    initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduce ? { opacity: 0 } : { opacity: 0, y: -8 }}
                    transition={{ duration: 0.3, ease: EXPO }}
                    className="absolute inset-0"
                  >
                    {/* real Screen.studio recording drops in here (add poster + file) */}
                    <video
                      className="h-full w-full object-cover"
                      preload="none"
                      muted
                      playsInline
                      aria-label={`${tab.pill} demo`}
                    >
                      <source src={tab.src} type="video/mp4" />
                    </video>

                    {/* clean placeholder until the recording exists */}
                    <div className="absolute inset-0 grid place-items-center bg-inset [background-image:radial-gradient(circle_at_50%_38%,rgba(91,91,214,0.08),transparent_62%)]">
                      <div className="flex flex-col items-center gap-3 px-6 text-center">
                        <span className="grid h-14 w-14 place-items-center rounded-full border border-border bg-card text-accent">
                          <Play size={20} weight="fill" />
                        </span>
                        <p className="max-w-sm text-[12.5px] leading-snug text-muted">{tab.shows}</p>
                        <span className="text-[10px] font-medium uppercase tracking-[0.06em] text-faint">
                          Demo recording
                        </span>
                      </div>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </section>
  );
}

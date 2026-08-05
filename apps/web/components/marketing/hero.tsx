"use client";

/*
 * Landing hero. Floating action pills orbit the headline on every breakpoint:
 * wide lanes on lg+, edge-scattered float on smaller screens. Real agent calls
 * in console-native capsules (StatusGlyph + mono label). Capsules stay neutral
 * white/glass; only the glyph carries status colour.
 *
 * Pills drift on their own (pure CSS float loops) - never tied to the cursor.
 * Hover (lg+) on a pill lifts it, dims siblings, and names what warg did.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { StatusGlyph, type GlyphState } from "@/components/console/status-glyph";
import { CascadeText } from "@/components/marketing/landing/demo-kit";
import { DASHBOARD_URL } from "@/lib/site";
import { cn } from "@/lib/utils";

const ROTATING_LINES = [
  "action your agents take.",
  "dollar your agents spend.",
  "email your agents send.",
  "record your agents touch.",
];

const WIDEST_LINE = ROTATING_LINES.reduce(
  (a, b) => (b.length > a.length ? b : a),
  "",
);

type ActionPill = {
  label: string;
  glyph: GlyphState;
  hint: string;
  side: "left" | "right";
  /** Vertical position, % of hero height. */
  y: number;
  /** 0 = inner lane, 1 = outer lane (further from the copy). */
  lane: 0 | 1;
  rot: number;
};

/* Desktop lanes sit outside the copy column (~600px headline). */
const PILLS: ActionPill[] = [
  { label: "issue_refund($4,200)", glyph: "held", hint: "Held for approval", side: "left", y: 16, lane: 1, rot: -3 },
  { label: "DROP TABLE users", glyph: "blocked", hint: "Blocked by policy", side: "left", y: 30, lane: 0, rot: 2 },
  { label: "merge_pr(main)", glyph: "verified", hint: "Recorded on chain", side: "left", y: 44, lane: 1, rot: -1 },
  { label: "wire_transfer($)", glyph: "blocked", hint: "Blocked by policy", side: "left", y: 58, lane: 0, rot: 2 },
  { label: "deploy(prod)", glyph: "held", hint: "Held for approval", side: "left", y: 72, lane: 1, rot: -2 },
  { label: "query(customers)", glyph: "verified", hint: "Recorded on chain", side: "left", y: 86, lane: 0, rot: 1 },
  { label: "send_email(all)", glyph: "held", hint: "Held for approval", side: "right", y: 17, lane: 1, rot: 2 },
  { label: "rm -rf /tmp", glyph: "blocked", hint: "Blocked by policy", side: "right", y: 31, lane: 0, rot: -2 },
  { label: "close_ticket(t_2291)", glyph: "verified", hint: "Recorded on chain", side: "right", y: 45, lane: 1, rot: 1 },
  { label: "approve_loan($2M)", glyph: "held", hint: "Held for approval", side: "right", y: 59, lane: 0, rot: -2 },
  { label: "export_pii()", glyph: "tampered", hint: "Integrity failed", side: "right", y: 73, lane: 1, rot: 2 },
  { label: "publish_post()", glyph: "verified", hint: "Recorded on chain", side: "right", y: 87, lane: 0, rot: -1 },
];

/* Trusted-by social-proof strip - placeholder company wordmarks for now. */
const TRUSTED_BY = ["Lorem", "Ipsum", "Dolor", "Sit", "Amet", "Consectetur"];

function ActionPillChip({
  label,
  glyph,
  hint,
  rot,
  focused,
  dimmed,
  interactive,
  compact = false,
  onEnter,
  onLeave,
}: {
  label: string;
  glyph: GlyphState;
  hint: string;
  rot: number;
  focused: boolean;
  dimmed: boolean;
  interactive: boolean;
  compact?: boolean;
  onEnter?: () => void;
  onLeave?: () => void;
}) {
  const Tag = interactive ? "button" : "span";

  return (
    <Tag
      type={interactive ? "button" : undefined}
      tabIndex={interactive ? -1 : undefined}
      onMouseEnter={interactive ? onEnter : undefined}
      onMouseLeave={interactive ? onLeave : undefined}
      className={cn(
        "group relative inline-flex flex-col items-center outline-none",
        interactive && "cursor-default",
      )}
    >
      <span
        className={cn(
          "inline-flex items-center whitespace-nowrap rounded-full border bg-card/95 font-mono leading-none tracking-[-0.02em] backdrop-blur-md",
          "transition-[transform,opacity,box-shadow,border-color,background-color] duration-200",
          "border-border/80 shadow-[0_2px_10px_rgba(15,17,26,0.05)]",
          compact ? "gap-1.5 px-2 py-1 text-[9px] sm:gap-1.5 sm:px-2.5 sm:py-1 sm:text-[10px]" : "gap-2 px-3 py-1.5 text-[11px]",
          dimmed && "opacity-[0.25]",
          focused &&
            "z-20 scale-[1.06] border-border-strong bg-card opacity-100 shadow-[0_14px_36px_-10px_rgba(15,17,26,0.16)]",
        )}
        style={{
          transform: `rotate(${rot}deg)`,
          transitionTimingFunction: "var(--ease-out)",
        }}
      >
        <StatusGlyph state={glyph} size={compact ? 11 : 13} dense tooltip={false} />
        <span className={cn("transition-colors duration-200", focused ? "text-foreground" : "text-secondary")}>
          {label}
        </span>
      </span>
      {hint && !compact ? (
        <span
          className={cn(
            "pointer-events-none absolute top-full mt-1.5 whitespace-nowrap rounded-md border border-border bg-card/95 px-2 py-0.5 text-[10px] font-medium text-muted shadow-sm backdrop-blur-sm",
            "transition-[opacity,transform] duration-200 ease-out",
            focused ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0",
          )}
        >
          {hint}
        </span>
      ) : null}
    </Tag>
  );
}

function pillPosition(p: ActionPill, layout: "desktop" | "mobile") {
  if (layout === "desktop") {
    const lanePx = p.lane === 0 ? 340 : 445;
    return {
      top: `${p.y}%`,
      ...(p.side === "left"
        ? { right: `calc(50% + ${lanePx}px)` }
        : { left: `calc(50% + ${lanePx}px)` }),
    };
  }
  /* Mobile/tablet: float at the viewport edges, inner lane closer to copy. */
  const inset = p.lane === 0 ? "max(6px, 2vw)" : "max(2px, 0.5vw)";
  return {
    top: `${p.y}%`,
    ...(p.side === "left" ? { left: inset } : { right: inset }),
  };
}

function FloatingPills({
  reduce,
  layout,
}: {
  reduce: boolean;
  layout: "desktop" | "mobile";
}) {
  const [focus, setFocus] = useState<string | null>(null);
  const interactive = !reduce && layout === "desktop";
  const compact = layout === "mobile";

  return (
    <div
      className={cn(
        "pointer-events-none absolute inset-0",
        layout === "desktop" ? "hidden lg:block" : "lg:hidden",
      )}
      aria-hidden
    >
      {PILLS.map((p, i) => {
        const isFocus = focus === p.label;
        const dimmed = focus !== null && !isFocus;
        return (
          <div
            key={p.label}
            className="warg-pill-in pointer-events-auto absolute"
            style={{
              ...pillPosition(p, layout),
              ["--pill-delay" as string]: `${360 + i * 55}ms`,
            }}
          >
            <span
              className="warg-pill-float block"
              style={{
                ["--float-dur" as string]: `${5.5 + ((i * 5) % 4)}s`,
                ["--float-delay" as string]: `${-(i * 900)}ms`,
                ["--float-x" as string]: `${i % 2 === 0 ? 3 : -3}px`,
              }}
            >
              <ActionPillChip
                label={p.label}
                glyph={p.glyph}
                hint={p.hint}
                rot={p.rot}
                focused={isFocus}
                dimmed={dimmed}
                interactive={interactive}
                compact={compact}
                onEnter={() => setFocus(p.label)}
                onLeave={() => setFocus((f) => (f === p.label ? null : f))}
              />
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function Hero() {
  const reduce = useReducedMotion();

  return (
    <section className="relative min-h-[min(92svh,820px)] overflow-hidden px-5 pb-16 pt-28 sm:min-h-[min(88svh,780px)] sm:pb-20 sm:pt-36 lg:min-h-0 lg:pt-40 lg:pb-28">
      <FloatingPills reduce={!!reduce} layout="desktop" />
      <FloatingPills reduce={!!reduce} layout="mobile" />

      <div className="relative mx-auto flex max-w-3xl flex-col items-center text-center">
        <h1
          className="flex flex-col items-center font-medium tracking-[-0.03em] text-foreground"
          style={{
            fontSize: "clamp(1.5rem, 6.6vw, 3.6rem)",
            lineHeight: 1.06,
          }}
        >
          {/* Line 1 cascades word-by-word out of its own mask (family.co);
           * line 2 rises as one block right behind it. */}
          <span className="block">
            <CascadeText text="Accountability for every" mode="mount" stagger={0.06} />
          </span>
          <span
            className="warg-hero-item block"
            style={{ ["--hero-delay" as string]: "220ms" }}
          >
            <RotatingLine />
          </span>
        </h1>

        <p
          className="warg-hero-item mt-6 max-w-[560px] text-[16px] leading-relaxed text-muted sm:text-[17px]"
          style={{ ["--hero-delay" as string]: "140ms" }}
        >
          Your agents are moving from chat to action. warg records every one as
          tamper-evident evidence, intercepts the risky ones, and lets you undo
          what shouldn&apos;t have happened. No code changes.
        </p>

        <div
          className="warg-hero-item mt-9 flex flex-wrap items-center justify-center gap-3"
          style={{ ["--hero-delay" as string]: "240ms" }}
        >
          <Link
            href={`${DASHBOARD_URL}/console`}
            className="inline-flex h-10 items-center rounded-lg bg-foreground px-5 text-[14px] font-medium tracking-[-0.01em] text-background transition-[opacity,transform] duration-150 ease-out hover:opacity-90 active:scale-[0.97]"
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
          style={{ ["--hero-delay" as string]: "340ms" }}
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
      className="relative inline-block overflow-hidden leading-[1.15] text-muted"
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
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: "55%", filter: "blur(4px)" }}
          animate={reduce ? { opacity: 1 } : { opacity: 1, y: "0%", filter: "blur(0px)" }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, y: "-55%", filter: "blur(4px)" }}
          transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
        >
          {ROTATING_LINES[index]}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

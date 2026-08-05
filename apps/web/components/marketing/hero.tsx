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

import { useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { StatusGlyph, type GlyphState } from "@/components/console/status-glyph";
import { CascadeText } from "@/components/marketing/landing/demo-kit";
import { DASHBOARD_URL } from "@/lib/site";
import { cn } from "@/lib/utils";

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

/* Desktop lanes sit outside the copy column (~600px headline). Eight pills,
 * four a side — enough to say "real calls, real fates" without confetti. */
const PILLS: ActionPill[] = [
  { label: "issue_refund($4,200)", glyph: "held", hint: "Held for approval", side: "left", y: 14, lane: 1, rot: -3 },
  { label: "DROP TABLE users", glyph: "blocked", hint: "Blocked by policy", side: "left", y: 38, lane: 0, rot: 2 },
  { label: "wire_transfer($)", glyph: "blocked", hint: "Blocked by policy", side: "left", y: 62, lane: 1, rot: 2 },
  { label: "deploy(prod)", glyph: "held", hint: "Held for approval", side: "left", y: 86, lane: 0, rot: -2 },
  { label: "send_email(all)", glyph: "held", hint: "Held for approval", side: "right", y: 15, lane: 1, rot: 2 },
  { label: "rm -rf /tmp", glyph: "blocked", hint: "Blocked by policy", side: "right", y: 39, lane: 0, rot: -2 },
  { label: "approve_loan($2M)", glyph: "held", hint: "Held for approval", side: "right", y: 63, lane: 1, rot: -2 },
  { label: "export_pii()", glyph: "tampered", hint: "Integrity failed", side: "right", y: 87, lane: 0, rot: 2 },
];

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
    <section className="relative overflow-hidden px-5 pb-10 pt-28 sm:pt-36 lg:pt-40">
      {/* Pills orbit the COPY BLOCK only — the product shot below stays clear. */}
      <div className="relative">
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
          {/* Static, full ink, said once: no rotating word carousel. Both
           * lines cascade word-by-word out of their own masks (family.co). */}
          <span className="block">
            <CascadeText text="Accountability for every" mode="mount" stagger={0.06} />
          </span>
          <span className="block">
            <CascadeText
              text="action your agents take."
              mode="mount"
              delay={0.22}
              stagger={0.06}
            />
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
        </div>
      </div>

      {/* The product itself, at true scale — sidebar, canvas, live stream.
          Bottom-faded so the page flows straight into the story below. */}
      <HeroShot />
    </section>
  );
}

/* ── HeroShot — the console, full width, real proportions ───────────────────
 * Not a mockup: the shell v4 anatomy (grey ground, labeled sidebar with the
 * amber Approvals count, floating white canvas) with a day of Activity in the
 * real row grammar. Rows stagger in on first view; a held and a blocked call
 * sit mid-stream so the value is visible without reading a word of copy. */

const SHOT_NAV: { group: string | null; items: { label: string; active?: boolean; badge?: string }[] }[] = [
  { group: null, items: [{ label: "Home" }] },
  {
    group: "Monitor",
    items: [
      { label: "Activity", active: true },
      { label: "Runs" },
      { label: "Approvals", badge: "25" },
      { label: "Agents" },
      { label: "Costs" },
    ],
  },
  { group: "Governance", items: [{ label: "Rules" }, { label: "Trust tiers" }] },
  { group: "Evidence", items: [{ label: "Reversals" }, { label: "Integrity" }] },
];

type ShotRow = {
  glyph: GlyphState;
  text?: string;
  token?: string;
  detail?: string;
  agent: string;
  time: string;
  fate?: { label: string; tone: "blocked" | "tampered" };
};

const SHOT_ROWS: ShotRow[] = [
  { glyph: "verified", text: "Answered a shipping question for order 1174.", agent: "support-bot", time: "14:32" },
  { glyph: "held", token: "wire_transfer", detail: "$25,000", agent: "finance-bot", time: "14:31", fate: { label: "Held", tone: "blocked" } },
  { glyph: "verified", text: "Drafted a renewal email for Acme.", agent: "sales-bot", time: "14:31" },
  { glyph: "blocked", token: "DROP TABLE users", agent: "data-bot", time: "14:30", fate: { label: "Blocked", tone: "tampered" } },
  { glyph: "verified", token: "issue_refund", detail: "$49.00", agent: "returns-bot", time: "14:29" },
  { glyph: "verified", token: "query", detail: "customers", agent: "support-bot", time: "14:28" },
];

function HeroShot() {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className="relative mx-auto mt-14 w-full max-w-5xl sm:mt-16"
      initial={reduce ? false : { opacity: 0, transform: "translateY(28px) scale(0.985)" }}
      whileInView={{ opacity: 1, transform: "translateY(0px) scale(1)" }}
      viewport={{ once: true, margin: "0px 0px -40px 0px" }}
      transition={{ duration: 0.75, delay: 0.35, ease: [0.22, 1, 0.36, 1] }}
    >
      <div
        className="flex overflow-hidden rounded-[16px] border border-border bg-surface shadow-[0_24px_60px_-24px_rgba(15,17,26,0.18)]"
        inert
      >
        {/* Sidebar — real scale, real grammar. */}
        <aside className="hidden w-[200px] shrink-0 flex-col px-3 pb-4 pt-3.5 md:flex">
          <div className="flex items-center gap-2 px-2 pb-2">
            <span className="grid h-[18px] w-[18px] shrink-0 place-items-center rounded-[5px] bg-[#8250DF] text-[10px] font-semibold leading-none text-white">
              L
            </span>
            <span className="truncate text-[13px] font-medium text-foreground">Loom &amp; Co</span>
          </div>
          <nav className="flex flex-col">
            {SHOT_NAV.map((g) => (
              <div key={g.group ?? "root"} className="flex flex-col">
                {g.group && (
                  <span className="px-2 pb-1 pt-3.5 text-[11px] font-medium text-faint">
                    {g.group}
                  </span>
                )}
                {g.items.map((it) => (
                  <span
                    key={it.label}
                    className={cn(
                      "flex h-7 items-center rounded-[7px] px-2 text-[13px] leading-none",
                      it.active
                        ? "bg-foreground/[0.06] font-medium text-foreground"
                        : "text-muted",
                    )}
                  >
                    <span className="truncate">{it.label}</span>
                    {it.badge && (
                      <span className="ml-auto text-[11.5px] tabular-nums text-pending">
                        {it.badge}
                      </span>
                    )}
                  </span>
                ))}
              </div>
            ))}
          </nav>
        </aside>

        {/* Canvas — the Activity page, one held and one blocked call visible. */}
        <div className="my-2 ml-2 mr-2 flex min-w-0 flex-1 flex-col overflow-hidden rounded-[12px] border border-border bg-card md:ml-0">
          <div className="flex h-11 shrink-0 items-center gap-2 border-b border-border px-4">
            <span className="text-[13px] font-medium text-foreground">Activity</span>
            <span className="text-[12px] tabular-nums text-muted">1,204 events · today</span>
          </div>
          <div className="divide-y divide-border/70 px-4">
            {SHOT_ROWS.map((row, i) => (
              <motion.div
                key={i}
                initial={reduce ? false : { opacity: 0, y: 8 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.34, delay: 0.55 + i * 0.09, ease: [0.22, 1, 0.36, 1] }}
                className="flex h-11 items-center gap-2.5"
              >
                <StatusGlyph state={row.glyph} size={14} tooltip={false} />
                {row.text ? (
                  <span className="min-w-0 flex-1 truncate text-[13px] text-foreground">
                    {row.text}
                  </span>
                ) : (
                  <>
                    <span className="inline-flex shrink-0 items-center rounded bg-foreground/5 px-1.5 py-0.5 font-mono text-[11.5px] leading-[1.4] text-foreground">
                      {row.token}
                    </span>
                    {row.detail && (
                      <span className="text-[12.5px] tabular-nums text-secondary">{row.detail}</span>
                    )}
                    <span className="min-w-0 flex-1" />
                  </>
                )}
                {row.fate && (
                  <span
                    className={cn(
                      "text-[11.5px] font-medium",
                      row.fate.tone === "blocked" ? "text-blocked" : "text-tampered",
                    )}
                  >
                    {row.fate.label}
                  </span>
                )}
                <span className="hidden text-[11.5px] text-faint sm:inline">{row.agent}</span>
                <span className="text-[11.5px] tabular-nums text-faint">{row.time}</span>
              </motion.div>
            ))}
          </div>
        </div>
      </div>

      {/* The fade into the page: the shot is an opening frame, not a wall. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-b from-transparent to-background"
      />
    </motion.div>
  );
}

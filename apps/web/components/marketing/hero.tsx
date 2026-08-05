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
import { useReducedMotion } from "framer-motion";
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

/* Desktop lanes sit outside the copy column (~600px headline). Sixteen calls,
 * eight a side — a busy day of agent traffic, every fate represented. */
const PILLS: ActionPill[] = [
  { label: "fetch_invoice(1188)", glyph: "verified", hint: "Recorded on chain", side: "left", y: 6, lane: 0, rot: 1 },
  { label: "issue_refund($4,200)", glyph: "held", hint: "Held for approval", side: "left", y: 16, lane: 1, rot: -3 },
  { label: "DROP TABLE users", glyph: "blocked", hint: "Blocked by policy", side: "left", y: 30, lane: 0, rot: 2 },
  { label: "merge_pr(main)", glyph: "verified", hint: "Recorded on chain", side: "left", y: 44, lane: 1, rot: -1 },
  { label: "wire_transfer($)", glyph: "blocked", hint: "Blocked by policy", side: "left", y: 58, lane: 0, rot: 2 },
  { label: "deploy(prod)", glyph: "held", hint: "Held for approval", side: "left", y: 72, lane: 1, rot: -2 },
  { label: "query(customers)", glyph: "verified", hint: "Recorded on chain", side: "left", y: 86, lane: 0, rot: 1 },
  { label: "rotate_keys()", glyph: "held", hint: "Held for approval", side: "left", y: 95, lane: 1, rot: 2 },
  { label: "charge_card($184)", glyph: "verified", hint: "Recorded on chain", side: "right", y: 7, lane: 0, rot: -1 },
  { label: "send_email(all)", glyph: "held", hint: "Held for approval", side: "right", y: 17, lane: 1, rot: 2 },
  { label: "rm -rf /tmp", glyph: "blocked", hint: "Blocked by policy", side: "right", y: 31, lane: 0, rot: -2 },
  { label: "close_ticket(t_2291)", glyph: "verified", hint: "Recorded on chain", side: "right", y: 45, lane: 1, rot: 1 },
  { label: "approve_loan($2M)", glyph: "held", hint: "Held for approval", side: "right", y: 59, lane: 0, rot: -2 },
  { label: "export_pii()", glyph: "tampered", hint: "Integrity failed", side: "right", y: 73, lane: 1, rot: 2 },
  { label: "publish_post()", glyph: "verified", hint: "Recorded on chain", side: "right", y: 87, lane: 0, rot: -1 },
  { label: "scale_replicas(3)", glyph: "held", hint: "Held for approval", side: "right", y: 96, lane: 1, rot: -2 },
];

function ActionPillChip({
  label,
  glyph,
  hint,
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
          // Solid card, no backdrop-blur, NO rotation: tilted 11px mono text
          // reads as a rendering bug, and the old inline rotate transform was
          // silently overriding the hover scale. Crisp, aligned, layered.
          "inline-flex items-center whitespace-nowrap rounded-full border bg-card font-mono leading-none tracking-[-0.02em]",
          "transition-[transform,opacity,box-shadow,border-color,background-color] duration-200",
          "border-border shadow-[0_1px_2px_rgba(15,17,26,0.04),0_8px_16px_-8px_rgba(15,17,26,0.08)]",
          compact ? "gap-1.5 px-2 py-1 text-[9px] sm:gap-1.5 sm:px-2.5 sm:py-1 sm:text-[10px]" : "gap-2 px-3 py-2 text-[11px]",
          dimmed && "opacity-[0.25]",
          focused &&
            "z-20 scale-[1.06] border-border-strong bg-card opacity-100 shadow-[0_14px_36px_-10px_rgba(15,17,26,0.16)]",
        )}
        style={{ transitionTimingFunction: "var(--ease-out)" }}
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
              ["--pill-delay" as string]: `${300 + i * 40}ms`,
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
    <section className="relative min-h-[min(84svh,700px)] overflow-hidden px-5 pb-16 pt-28 sm:min-h-[min(80svh,680px)] sm:pb-20 sm:pt-36 lg:min-h-0 lg:pb-24 lg:pt-40">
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
    </section>
  );
}

"use client";

/*
 * Landing SECTION 2 — capability bento.
 *
 * FOUR separated cards on a 12-col grid (each its own bordered surface):
 *   Row 1:  Monitor (span 7)        | Integrity (span 5)
 *   Row 2:  Reversibility (span 5)  | Governance (span 7)
 * Below 860px it collapses to one column.
 *
 * Each body is a faithful slice of a real console page (built from the same
 * badge primitives and grammar the console itself uses):
 *   · Monitor       → the Events grid (timestamp / agent_id / summary / status /
 *                     verified), streaming new rows over a Live · public.events bar.
 *   · Integrity     → the Checkpoints list (signed Merkle roots, anchored vs
 *                     internal); a verify sweep re-confirms each on hover.
 *   · Reversibility → the Evidence-panel undo: the −/+ inverse diff and the real
 *                     "Compensate this action · via Stripe" control.
 *   · Governance    → the Approvals card: the matched rule, then Deny / Approve.
 *
 * Motion follows Emil's framework: ease-out entrances on a strong custom curve,
 * short color/state transitions, transform/opacity where possible, stagger 80ms.
 * Each body plays its sequence ONCE on hover, holds the resolved state, and
 * resets on mouse-out. prefers-reduced-motion jumps straight to resolved.
 */

import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import {
  Pulse,
  SealCheck,
  ShieldCheck,
  ArrowCounterClockwise,
  ArrowUpRight,
  ArrowUUpLeft,
  Robot,
  Check,
  X,
  type Icon as PhosphorIcon,
} from "@phosphor-icons/react";
import { IntegrityBadge, StatusBadge, ReversibilityBadge, type Status } from "@/components/badges";
import { PRODUCT_MENU } from "@/lib/site";
import { cn } from "@/lib/utils";

/* Strong ease-out (Emil): more punch than the built-in curves. */
const EXPO = [0.16, 1, 0.3, 1] as const;

/* Routes — identical to the Product mega-dropdown items. */
const PRODUCT_HREF: Record<string, string> = Object.fromEntries(
  PRODUCT_MENU.columns.flatMap((c) => c.links.map((l) => [l.label, l.href])),
);

/* ── Hooks ─────────────────────────────────────────────────────────────────── */

/*
 * useSequence — plays a sequence ONCE while `active`, then holds the final phase;
 * resets to 0 on mouse-out. delays[i] = how long phase i holds before advancing
 * (the last entry is unused). Reduced-motion jumps straight to the resolved end.
 */
function useSequence(active: boolean, delays: number[], reduce: boolean) {
  const last = delays.length - 1;
  const [phase, setPhase] = useState(0);
  const key = delays.join(",");
  useEffect(() => {
    if (!active) {
      setPhase(0);
      return;
    }
    if (reduce) {
      setPhase(last);
      return;
    }
    let p = 0;
    let timer: ReturnType<typeof setTimeout>;
    setPhase(0);
    const step = () => {
      if (p >= last) return;
      timer = setTimeout(() => {
        p += 1;
        setPhase(p);
        step();
      }, delays[p]);
    };
    step();
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, reduce, key]);
  return phase;
}

/* Touch devices can't hover — auto-play the demos when the card is in view. */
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

function useIsNarrow(bp = 860) {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${bp}px)`);
    const update = () => setNarrow(mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, [bp]);
  return narrow;
}

/* ── Shared bits ───────────────────────────────────────────────────────────── */

/* A clean console surface that bleeds to the card's bottom edge — no chrome. */
function Screen({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative mt-4 -mx-[22px] min-h-0 flex-1">
      <div className="absolute inset-0 overflow-hidden border-t border-border bg-background">{children}</div>
    </div>
  );
}

/* Non-interactive mock controls (the card itself is the link). */
function MockButton({ tone, icon, children }: { tone: "verified" | "danger"; icon?: React.ReactNode; children: React.ReactNode }) {
  const cls =
    tone === "verified"
      ? "bg-verified text-white"
      : "border border-border text-muted";
  return (
    <span className={cn("inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[13px] font-medium", cls)}>
      {icon}
      {children}
    </span>
  );
}

/* ── 1. MONITOR — the Events grid streaming live ───────────────────────────── */

type Event = { id: string; time: string; agent: string; summary: string; status: Status; valid: boolean };

const EVENTS: Event[] = [
  { id: "e1", time: "14:03:11", agent: "billing-agent", summary: "Refunded $4,200 on order #4471", status: "completed", valid: true },
  { id: "e2", time: "14:03:04", agent: "support-bot", summary: "Sent receipt to customer@acme.com", status: "completed", valid: true },
  { id: "e3", time: "14:02:58", agent: "ops-agent", summary: "Updated order ord_77c1", status: "completed", valid: true },
  { id: "e4", time: "14:02:41", agent: "data-sync", summary: "Inserted 3 invoice records", status: "completed", valid: true },
  { id: "e5", time: "14:02:29", agent: "billing-agent", summary: "Charge $12,400 held for approval", status: "pending", valid: true },
  { id: "e6", time: "14:02:11", agent: "crawler", summary: "Fetched pricing from plaid.com", status: "completed", valid: true },
  { id: "e7", time: "14:01:52", agent: "support-bot", summary: "Closed ticket t_2291", status: "completed", valid: true },
  { id: "e8", time: "14:01:33", agent: "ops-agent", summary: "Deleted record rec_8f2a", status: "blocked", valid: true },
];

const MON_COLS = "62px 88px minmax(0,1fr) 92px 86px";
const MON_KEYS = ["timestamp", "agent_id", "summary", "status", "verified"];

const pad = (n: number) => String(n).padStart(2, "0");
function clockBack(from: string, secs: number) {
  const [h, m, s] = from.split(":").map(Number);
  let t = h! * 3600 + m! * 60 + s! - secs;
  t = ((t % 86400) + 86400) % 86400;
  return `${pad(Math.floor(t / 3600))}:${pad(Math.floor(t / 60) % 60)}:${pad(t % 60)}`;
}

function MonitorBody({ active, reduce }: { active: boolean; reduce: boolean }) {
  const base = EVENTS.slice(0, 6);
  const [rows, setRows] = useState<Event[]>(base);
  const i = useRef(0);

  useEffect(() => {
    if (!active || reduce) {
      setRows(base);
      return;
    }
    let iv: ReturnType<typeof setInterval>;
    const push = () => {
      const src = EVENTS[i.current % EVENTS.length]!;
      const fresh: Event = { ...src, id: `s-${i.current}`, time: clockBack("14:03:11", (8 + (i.current % 6) * 3) * (i.current + 1)) };
      i.current += 1;
      setRows((prev) => [fresh, ...prev].slice(0, 6));
    };
    const t = setTimeout(() => {
      push();
      iv = setInterval(push, 1500);
    }, 320);
    return () => {
      clearTimeout(t);
      clearInterval(iv);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, reduce]);

  return (
    <Screen>
      <div className="flex h-full flex-col">
        {/* Studio-style column header */}
        <div className="grid h-8 shrink-0 items-center gap-3 border-b border-border bg-surface px-[18px]" style={{ gridTemplateColumns: MON_COLS }}>
          {MON_KEYS.map((k) => (
            <span key={k} className="truncate font-mono text-[11px] font-medium text-faint">
              {k}
            </span>
          ))}
        </div>

        <div className="min-h-0 flex-1">
          {rows.map((e) => {
            const fresh = e.id.startsWith("s-");
            return (
              <motion.div
                key={e.id}
                initial={fresh && !reduce ? { opacity: 0, y: -12 } : false}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.32, ease: EXPO }}
                className="grid h-10 items-center gap-3 border-b border-border px-[18px]"
                style={{ gridTemplateColumns: MON_COLS }}
              >
                <span className="font-mono text-[11px] tabular-nums text-faint">{e.time}</span>
                <span className="truncate font-mono text-[11px] text-secondary">{e.agent}</span>
                <span className="min-w-0 truncate text-[12.5px] text-muted">{e.summary}</span>
                <span className="flex justify-start">
                  <StatusBadge status={e.status} />
                </span>
                <span className="flex justify-start">
                  <IntegrityBadge valid={e.valid} />
                </span>
              </motion.div>
            );
          })}
        </div>

        {/* Live · public.events status bar (matches the real footer) */}
        <div className="flex h-8 shrink-0 items-center gap-2 border-t border-border bg-surface px-[18px] text-[11.5px] text-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-verified" />
            Live
          </span>
          <span className="text-border-strong">·</span>
          <span className="font-mono text-[11px] text-faint">public.events</span>
        </div>
      </div>
    </Screen>
  );
}

/* ── 2. INTEGRITY — Checkpoints; a verify sweep re-confirms each ────────────── */

const CHECKPOINTS = [
  { root: "9f4c2a17b3e08d51", time: "Jun 17 14:00", sessions: 128, events: "4,471", anchored: true },
  { root: "7b20e91fc6a83d44", time: "Jun 17 08:00", sessions: 124, events: "4,310", anchored: true },
  { root: "41ab08f5a6c2190e", time: "Jun 17 02:00", sessions: 119, events: "4,192", anchored: false },
];
const INT_DELAYS = [380, 320, 320, 320, 0];

function IntegrityBody({ active, reduce }: { active: boolean; reduce: boolean }) {
  const p = useSequence(active, INT_DELAYS, reduce);
  const verifying = (i: number) => active && !reduce && p === i + 1;
  const progress = !active ? "every 6h" : p >= 4 || reduce ? "Chain verified" : `Verifying ${Math.min(p, 3)}/3`;
  const sweeping = active && !reduce && p < 4;

  return (
    <Screen>
      <div className="flex h-full flex-col">
        <div className="flex h-9 shrink-0 items-center justify-between border-b border-border bg-surface px-[18px]">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-faint">Checkpoints</span>
          <span className={cn("inline-flex items-center gap-1.5 text-[11.5px] transition-colors duration-200", active && !reduce ? "text-verified" : "text-faint")}>
            {sweeping && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-verified" />}
            {progress}
          </span>
        </div>

        <div className="min-h-0 flex-1">
          {CHECKPOINTS.map((c, i) => (
            <div
              key={c.root}
              className={cn(
                "flex h-[52px] items-center gap-3 border-b border-border px-[18px] transition-colors duration-200",
                verifying(i) ? "bg-verified/[0.07]" : "bg-transparent",
              )}
            >
              <span className={cn("h-2 w-2 shrink-0 rounded-full", c.anchored ? "bg-verified" : "bg-muted/50")} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-mono text-[12px] tabular-nums text-foreground">{c.root}…</div>
                <div className="mt-0.5 truncate font-mono text-[11px] tabular-nums text-muted">
                  {c.time} · {c.sessions} sessions · {c.events} events
                </div>
              </div>
              <span
                className={cn(
                  "shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium",
                  c.anchored ? "border-verified/30 bg-verified/10 text-verified" : "border-border bg-foreground/[0.04] text-muted",
                )}
              >
                {c.anchored ? "anchored" : "internal"}
              </span>
            </div>
          ))}
        </div>
      </div>
    </Screen>
  );
}

/* ── 3. REVERSIBILITY — the Evidence-panel undo (−/+ inverse diff) ──────────── */

const REV_DELAYS = [900, 460, 0];

function ReversibilityBody({ active, reduce }: { active: boolean; reduce: boolean }) {
  const p = useSequence(active, REV_DELAYS, reduce);
  const arming = active && !reduce && p === 1;
  const reversed = active && p >= 2;

  return (
    <Screen>
      <div className="flex h-full flex-col">
        <div className="min-h-0 flex-1 overflow-hidden px-[18px] pt-3.5">
          {/* identity row, like the evidence panel header */}
          <div className="flex flex-wrap items-center gap-2">
            <code className="rounded-md bg-foreground/[0.06] px-1.5 py-0.5 font-mono text-[12.5px] font-medium text-foreground">stripe.refund</code>
            <StatusBadge status="completed" />
            <ReversibilityBadge kind="compensable" />
          </div>
          <div className="mt-1.5 flex items-center gap-1.5 text-[12px] text-muted">
            <Robot size={13} className="shrink-0" />
            <span className="font-mono">billing-agent</span>
            <span className="text-border-strong">·</span>
            <span className="font-mono tabular-nums">14:03:11</span>
          </div>

          {/* the inverse, as the panel's −/+ diff */}
          <div className="mt-3.5 overflow-hidden rounded-lg border border-border bg-background font-mono text-[12px]">
            <div className="flex items-start gap-2 border-b border-border px-3 py-2 text-tampered">
              <span className="select-none">−</span>
              <span className="min-w-0 break-all">stripe.refund(order_id=&quot;#4471&quot;, amount=4200)</span>
            </div>
            <div
              className="flex items-start gap-2 px-3 py-2 text-verified transition-opacity duration-300"
              style={{ opacity: reversed ? 1 : 0.45 }}
            >
              <span className="select-none">+</span>
              <span className="min-w-0 break-all">stripe.refund.reverse(charge=&quot;ch_3PqX…&quot;)</span>
            </div>
          </div>
        </div>

        <div className="flex h-[51px] shrink-0 items-center gap-2 border-t border-border bg-surface px-[18px]">
          <span className="text-[11.5px] text-muted">Runs a compensating action</span>
          <span className="ml-auto inline-flex items-center gap-2">
            {reversed ? (
              <span className="inline-flex h-8 items-center gap-1.5 rounded-md border border-verified/40 bg-verified/10 px-3 text-[13px] font-medium text-verified">
                <Check size={14} weight="bold" /> Reversed cleanly
              </span>
            ) : (
              <>
                <span className="font-mono text-[11px] text-muted">via Stripe</span>
                <span className="rounded-md transition-shadow duration-200" style={{ boxShadow: arming ? "0 0 0 3px rgb(var(--accent) / 0.18)" : "none" }}>
                  <span className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border-strong bg-card px-3 text-[12.5px] font-medium text-foreground">
                    <ArrowUUpLeft size={14} weight="bold" /> Compensate this action
                  </span>
                </span>
              </>
            )}
          </span>
        </div>
      </div>
    </Screen>
  );
}

/* ── 4. GOVERNANCE — the Approvals card (matched rule, then Deny / Approve) ─── */

const GOV_DELAYS = [720, 760, 0];
const GOV = { action: "email.send_bulk", agent: "support-bot", field: "recipients", operator: ">", threshold: "1,000", observed: "2,140" };

function GovernanceBody({ active, reduce }: { active: boolean; reduce: boolean }) {
  const p = useSequence(active, GOV_DELAYS, reduce);
  const evaluating = active && !reduce && p === 1;
  const held = active && p >= 1;
  const approved = active && p >= 2;

  return (
    <Screen>
      <div className="flex h-full flex-col">
        <div className="min-h-0 flex-1 overflow-hidden px-[18px] pt-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <code className="rounded-md bg-foreground/[0.06] px-1.5 py-0.5 font-mono text-[12.5px] text-foreground">{GOV.action}</code>
            <span className="font-mono text-[12px] text-muted">{GOV.agent}</span>
            <span className="ml-auto font-mono text-[12px] text-muted">{GOV.observed} recipients</span>
          </div>

          {/* matched rule — the real Approvals box */}
          <div
            className="mt-3 flex flex-wrap items-center gap-2 rounded-md border px-2.5 py-2 transition-colors duration-200"
            style={{
              borderColor: evaluating ? "rgb(var(--blocked) / 0.55)" : "rgb(var(--blocked) / 0.3)",
              backgroundColor: evaluating ? "rgb(var(--blocked) / 0.14)" : "rgb(var(--blocked) / 0.08)",
            }}
          >
            <span className="text-[11px] font-medium uppercase tracking-wide text-blocked">Matched rule</span>
            <code className="font-mono text-[12px] text-foreground">
              {GOV.field} {GOV.operator} {GOV.threshold}
            </code>
            <span className="text-[12px] text-muted">observed {GOV.observed}</span>
          </div>

          <p className="mt-3 text-[12.5px] leading-relaxed text-secondary">
            Bulk send to {GOV.observed} recipients is over the {GOV.threshold} threshold. Held for a human decision before it runs.
          </p>
        </div>

        <div className="flex h-[51px] shrink-0 items-center gap-2 border-t border-border bg-surface px-[18px]">
          {approved ? (
            <motion.span
              initial={reduce ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, ease: EXPO }}
              className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-verified"
            >
              <Check size={14} weight="bold" /> Approved · armed for retry
            </motion.span>
          ) : (
            <>
              <span className={cn("text-[11.5px] transition-colors duration-200", held ? "text-blocked" : "text-muted")}>
                {held ? "Held · awaiting your decision" : "Evaluated against trust-tier policy"}
              </span>
              <span className="ml-auto inline-flex gap-2">
                <MockButton tone="danger" icon={<X size={15} weight="bold" />}>Deny</MockButton>
                <span className="rounded-md transition-shadow duration-200" style={{ boxShadow: held ? "0 0 0 3px rgb(var(--verified) / 0.18)" : "none" }}>
                  <MockButton tone="verified" icon={<Check size={15} weight="bold" />}>Approve</MockButton>
                </span>
              </span>
            </>
          )}
        </div>
      </div>
    </Screen>
  );
}

/* ── Cell + Section ────────────────────────────────────────────────────────── */

type CellDef = {
  id: string;
  Icon: PhosphorIcon;
  title: string;
  desc: string;
  Body: (props: { active: boolean; reduce: boolean }) => React.ReactElement;
  span: number;
};

const CELLS: CellDef[] = [
  { id: "monitor", Icon: Pulse, title: "Monitor", desc: "A live, tamper-evident feed of every action.", Body: MonitorBody, span: 7 },
  { id: "integrity", Icon: SealCheck, title: "Integrity", desc: "Per-session hash chain. Proof nothing was altered.", Body: IntegrityBody, span: 5 },
  { id: "reversibility", Icon: ArrowCounterClockwise, title: "Reversibility", desc: "Map and undo what an agent has done.", Body: ReversibilityBody, span: 5 },
  { id: "governance", Icon: ShieldCheck, title: "Governance", desc: "Policies, trust tiers, and human approvals.", Body: GovernanceBody, span: 7 },
];

export function BentoSection() {
  const reduce = useReducedMotion();
  const coarse = useCoarsePointer();
  const narrow = useIsNarrow();

  const container: Variants = {
    hidden: {},
    show: { transition: { staggerChildren: 0.08, delayChildren: 0.04 } },
  };
  const cell: Variants = {
    hidden: reduce ? { opacity: 0 } : { opacity: 0, y: 12 },
    show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EXPO } },
  };

  return (
    <section className="px-5 py-14 sm:py-20">
      <div className="mx-auto max-w-5xl">
        <header className="mx-auto mb-10 max-w-2xl text-center">
          <h2
            className="tracking-[-0.02em] text-foreground"
            style={{ fontWeight: 400, fontSize: "clamp(1.75rem, 3.2vw, 2.5rem)", lineHeight: 1.12 }}
          >
            Everything your agents do
            <br />
            <span className="text-muted">captured, checked, and reversible.</span>
          </h2>
        </header>

        <motion.div
          variants={container}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: "-100px" }}
          className="grid gap-4"
          style={{ gridTemplateColumns: narrow ? "1fr" : "repeat(12, 1fr)" }}
        >
          {CELLS.map((c) => (
            <BentoCell key={c.id} def={c} variant={cell} reduce={!!reduce} coarse={coarse} narrow={narrow} />
          ))}
        </motion.div>
      </div>
    </section>
  );
}

function BentoCell({
  def,
  variant,
  reduce,
  coarse,
  narrow,
}: {
  def: CellDef;
  variant: Variants;
  reduce: boolean;
  coarse: boolean;
  narrow: boolean;
}) {
  const { Icon, title, desc, Body, span } = def;
  const [hovered, setHovered] = useState(false);
  const [inView, setInView] = useState(false);
  const ref = useRef<HTMLAnchorElement | null>(null);
  const href = PRODUCT_HREF[title] ?? "#";

  useEffect(() => {
    if (!coarse) return;
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e!.isIntersecting), { threshold: 0.5 });
    io.observe(el);
    return () => io.disconnect();
  }, [coarse]);

  const active = hovered || (coarse && inView);
  const showArrow = active || coarse;

  return (
    <motion.a
      ref={ref}
      href={href}
      aria-label={`${title}: ${desc}`}
      variants={variant}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
      style={{ gridColumn: narrow ? "auto" : `span ${span}` }}
      className={cn(
        "group relative flex min-h-[344px] cursor-pointer flex-col overflow-hidden rounded-xl border bg-card px-[22px] pt-[22px] outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-accent/50",
        active ? "border-border-strong" : "border-border",
      )}
    >
      <div className="flex-none">
        <div className="flex items-center gap-2">
          <Icon size={16} className="text-muted" />
          <span className="text-[15px] font-medium leading-tight tracking-[-0.01em] text-foreground">{title}</span>
          <motion.span
            aria-hidden
            initial={false}
            animate={{ opacity: showArrow ? 1 : 0, x: showArrow && !reduce ? 0 : -4 }}
            transition={{ duration: 0.2, ease: EXPO }}
            className="inline-flex text-accent"
          >
            <ArrowUpRight size={14} weight="bold" />
          </motion.span>
        </div>
        <div className="mt-1 pl-6 text-[13px] leading-snug text-muted">{desc}</div>
      </div>
      <Body active={active} reduce={reduce} />
    </motion.a>
  );
}

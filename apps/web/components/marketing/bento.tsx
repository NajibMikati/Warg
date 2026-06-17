"use client";

/*
 * Landing SECTION 2 — capability bento.
 *
 * FOUR separated cards on a 12-col grid (each its own bordered surface, never a
 * single joined frame):
 *   Row 1:  Monitor (span 7)        | Integrity (span 5)
 *   Row 2:  Reversibility (span 5)  | Governance (span 7)
 * Below 860px it collapses to one column.
 *
 * Each card body is a faithful slice of a real console page (no browser chrome),
 * built from the same badge primitives the console uses. The header is a calm
 * monochrome icon + title + one line; the only accent is the nav arrow that
 * slides in on hover. The whole card is a link to its Product-nav route.
 *
 * On hover/focus the body comes alive ONCE, then holds the resolved state, and
 * resets on mouse-out (useSequence). Touch devices auto-play in view.
 *   · Monitor       → activity feed streams new events (integrity + status align
 *                     in their own columns).
 *   · Integrity     → a verify sweep runs down the Merkle checkpoints; the header
 *                     counts up to "Chain verified".
 *   · Reversibility → the action is undone — strike-through, inverse runs, the
 *                     button resolves to "Reversed cleanly".
 *   · Governance    → the action is evaluated, held, then approved.
 *
 * Motion: transform/opacity + color transitions only; no shadows on the frame.
 * prefers-reduced-motion jumps straight to the resolved state (arrow still shows).
 */

import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import {
  Pulse,
  SealCheck,
  ShieldCheck,
  ShieldWarning,
  ArrowCounterClockwise,
  ArrowUpRight,
  ArrowArcLeft,
  Check,
  type Icon as PhosphorIcon,
} from "@phosphor-icons/react";
import { IntegrityBadge, StatusBadge, ReversibilityBadge, type Status, type Reversibility } from "@/components/badges";
import { PRODUCT_MENU } from "@/lib/site";
import { cn } from "@/lib/utils";

const EXPO = [0.16, 1, 0.3, 1] as const;

/* Routes — identical to the Product mega-dropdown items. */
const PRODUCT_HREF: Record<string, string> = Object.fromEntries(
  PRODUCT_MENU.columns.flatMap((c) => c.links.map((l) => [l.label, l.href])),
);

/* ── Hooks ─────────────────────────────────────────────────────────────────── */

/*
 * useSequence — plays a sequence ONCE while `active`, then holds the final phase;
 * resets to 0 on mouse-out. delays[i] = how long phase i is held before
 * advancing (the last entry is unused — that phase holds). Reduced-motion jumps
 * straight to the end so the resolved state is shown.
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

/* ── Demo data (static, illustrative) ──────────────────────────────────────── */

type Event = {
  id: string;
  time: string;
  agent: string;
  desc: string;
  valid: boolean;
  status: Status;
  rev?: Reversibility;
  action?: string;
  amount?: string;
};

const EVENTS: Event[] = [
  { id: "evt_8a47", time: "14:03:11", agent: "billing-agent", desc: "stripe.refund · order #4471", valid: true, status: "completed", rev: "compensable", action: "stripe.refund(order #4471)", amount: "$4,200" },
  { id: "evt_8a46", time: "14:03:04", agent: "support-bot", desc: "email.send · receipt", valid: true, status: "completed" },
  { id: "evt_8a45", time: "14:02:58", agent: "ops-agent", desc: "db.update · ord_77c1", valid: true, status: "completed" },
  { id: "evt_8a44", time: "14:02:41", agent: "data-sync", desc: "db.insert · invoices", valid: true, status: "completed" },
  { id: "evt_8a43", time: "14:02:29", agent: "billing-agent", desc: "stripe.charge · $12,400", valid: false, status: "blocked" },
  { id: "evt_8a42", time: "14:02:11", agent: "crawler", desc: "http.get · plaid.com", valid: true, status: "completed" },
  { id: "evt_8a41", time: "14:01:52", agent: "support-bot", desc: "ticket.update · t_2291", valid: true, status: "completed" },
  { id: "evt_8a40", time: "14:01:33", agent: "ops-agent", desc: "db.delete · rec_8f2a", valid: true, status: "pending" },
];

const CHECKPOINTS = [
  { id: "ckpt_318", root: "sha256:9f4c…2a17", valid: true },
  { id: "ckpt_317", root: "sha256:7b20…9de1", valid: true },
  { id: "ckpt_316", root: "sha256:41ab…0c62", valid: true },
];

/* ── Shared bits ───────────────────────────────────────────────────────────── */

/* A clean console surface that bleeds to the card's bottom edge — no chrome. */
function Screen({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative mt-4 -mx-[22px] min-h-0 flex-1">
      <div className="absolute inset-0 overflow-hidden border-t border-border bg-background">{children}</div>
    </div>
  );
}

/* A small toned chip (Reversed / Trusted tier) — bordered, washed, dot-led. */
function TonedChip({ tone, children }: { tone: "accent" | "verified" | "pending"; children: React.ReactNode }) {
  const ring = {
    accent: "border-accent/30 bg-accent/10 text-accent",
    verified: "border-verified/30 bg-verified/10 text-verified",
    pending: "border-pending/30 bg-pending/10 text-pending",
  }[tone];
  const dot = { accent: "bg-accent", verified: "bg-verified", pending: "bg-pending" }[tone];
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-medium leading-none", ring)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", dot)} />
      {children}
    </span>
  );
}

/* Non-interactive mock buttons (the card itself is the link). */
const BTN = "inline-flex h-[30px] items-center justify-center gap-1.5 rounded-lg px-3 text-[13px] font-medium outline-none transition-colors duration-150";
function MockButton({ tone, children }: { tone: "primary" | "success" | "danger"; children: React.ReactNode }) {
  const cls = {
    primary: "bg-accent text-white hover:bg-accent-hover",
    success: "bg-verified text-white hover:bg-verified/90",
    danger: "border border-border text-muted hover:border-tampered/40 hover:bg-tampered/10 hover:text-tampered",
  }[tone];
  return <span className={cn(BTN, cls)}>{children}</span>;
}

/* ── 1. MONITOR — activity feed streams new events ─────────────────────────── */

const COLS = "54px 96px minmax(0,1fr) 92px 96px";
const clockFrom = (base: string, back: number) => {
  const [h, m, s] = base.split(":").map(Number);
  let t = h! * 3600 + m! * 60 + s! - back;
  t = ((t % 86400) + 86400) % 86400;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(Math.floor(t / 3600))}:${p(Math.floor(t / 60) % 60)}:${p(t % 60)}`;
};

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
      const fresh: Event = { ...src, id: `s-${i.current}`, time: clockFrom("14:03:11", (8 + (i.current % 6) * 3) * (i.current + 1)) };
      i.current += 1;
      setRows((prev) => [fresh, ...prev].slice(0, 6));
    };
    const t = setTimeout(() => {
      push();
      iv = setInterval(push, 1450);
    }, 300);
    return () => {
      clearTimeout(t);
      clearInterval(iv);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, reduce]);

  return (
    <Screen>
      <div>
        {rows.map((e) => {
          const fresh = e.id.startsWith("s-");
          return (
            <motion.div
              key={e.id}
              initial={fresh && !reduce ? { opacity: 0, y: -12 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: EXPO }}
              className="grid h-11 items-center gap-3 border-b border-border px-[18px]"
              style={{ gridTemplateColumns: COLS }}
            >
              <span className="font-mono text-[11px] tabular-nums text-faint">{e.time}</span>
              <span className="truncate font-mono text-[11px] text-secondary">{e.agent}</span>
              <span className="min-w-0 truncate text-[12.5px] text-muted">{e.desc}</span>
              <span className="flex justify-start">
                <IntegrityBadge valid={e.valid} />
              </span>
              <span className="flex justify-start">
                <StatusBadge status={e.status} />
              </span>
            </motion.div>
          );
        })}
      </div>
    </Screen>
  );
}

/* ── 2. INTEGRITY — verify sweep down the Merkle checkpoints ────────────────── */

const INT_DELAYS = [420, 340, 340, 340, 0];

function IntegrityBody({ active, reduce }: { active: boolean; reduce: boolean }) {
  const p = useSequence(active, INT_DELAYS, reduce);
  const confirmed = (i: number) => (!active ? true : p >= i + 1);
  const verifying = (i: number) => active && !reduce && p === i + 1;
  const progress = !active ? "every 6h" : p >= 4 || reduce ? "Chain verified" : `Verifying ${Math.min(p, 3)}/3`;

  return (
    <Screen>
      <div className="flex h-full flex-col">
        <div className="flex-none border-b border-border px-[18px] py-[13px]">
          <div className="flex items-center gap-2.5">
            <IntegrityBadge valid={false} />
            <span className="text-[13px] text-secondary">1 of 4,471 events failed verification</span>
          </div>
          <p className="mt-2 text-[12.5px] leading-normal text-muted">
            Event <span className="font-mono text-foreground">evt_8a43</span> and everything after it shows a broken chain.
          </p>
        </div>

        <div className="min-h-0 flex-1 overflow-hidden">
          <div className="flex items-center justify-between border-b border-border bg-surface px-[18px] py-[9px]">
            <span className="text-[11px] font-medium uppercase tracking-[0.04em] text-faint">Merkle checkpoints</span>
            <span
              className={cn(
                "inline-flex items-center gap-1.5 text-[11.5px] transition-colors duration-300",
                active && !reduce ? "text-verified" : "text-faint",
              )}
            >
              {active && !reduce && p < 4 && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-verified" />}
              {progress}
            </span>
          </div>

          {CHECKPOINTS.map((c, i) => (
            <div
              key={c.id}
              className={cn(
                "flex h-10 items-center gap-3 border-b border-border px-[18px] transition-colors duration-300",
                verifying(i) ? "bg-verified/[0.07]" : "bg-transparent",
              )}
            >
              <span className="w-[90px] flex-none font-mono text-[12.5px] text-secondary">{c.id}</span>
              <span className="min-w-0 flex-1 truncate font-mono text-[12.5px] text-muted">{c.root}</span>
              <span
                className="flex-none transition-[opacity,transform] duration-300"
                style={{ opacity: confirmed(i) ? 1 : 0.28, transform: verifying(i) ? "scale(1.12)" : "scale(1)" }}
              >
                <IntegrityBadge valid={c.valid} />
              </span>
            </div>
          ))}
        </div>
      </div>
    </Screen>
  );
}

/* ── 3. REVERSIBILITY — evidence panel; the undo plays on hover ─────────────── */

const REV_DELAYS = [900, 460, 0];

function Field({ label, mono, children }: { label: string; mono?: boolean; children: React.ReactNode }) {
  return (
    <div className="mb-3">
      <div className="mb-[3px] text-[11px] font-medium uppercase tracking-[0.04em] text-faint">{label}</div>
      <div className={cn("leading-relaxed text-secondary", mono ? "break-all font-mono text-[12.5px]" : "text-[13px]")}>{children}</div>
    </div>
  );
}

function ReversibilityBody({ active, reduce }: { active: boolean; reduce: boolean }) {
  const e = EVENTS.find((x) => x.id === "evt_8a47")!;
  const p = useSequence(active, REV_DELAYS, reduce);
  const arming = active && !reduce && p === 1;
  const reversed = active && p >= 2;

  return (
    <Screen>
      <div className="flex h-full flex-col">
        <div className="min-h-0 flex-1 overflow-hidden px-[18px] pt-3.5">
          <div className="mb-3.5 flex flex-wrap items-center gap-2">
            <IntegrityBadge valid={e.valid} />
            {reversed ? <TonedChip tone="accent">Reversed</TonedChip> : <StatusBadge status={e.status} />}
            <ReversibilityBadge kind={e.rev ?? null} />
          </div>

          <Field label="Action" mono>
            <span className="relative inline-block">
              <span className={cn("transition-colors duration-300", reversed ? "text-faint" : "text-secondary")}>{e.action}</span>
              <span
                className="absolute left-0 top-1/2 h-px w-full origin-left bg-faint/70 transition-transform duration-[360ms]"
                style={{ transform: reversed ? "scaleX(1)" : "scaleX(0)", transitionTimingFunction: "cubic-bezier(0.16,1,0.3,1)" }}
              />
            </span>
          </Field>

          <Field label="Inverse" mono>
            <span className="inline-flex items-center gap-[7px]">
              <ArrowArcLeft size={13} weight="bold" className={cn("transition-colors duration-300", reversed ? "text-accent" : "text-faint")} />
              <span className={cn("transition-colors duration-300", reversed ? "text-accent" : "text-muted")}>stripe.refund.reverse</span>
              <span
                className="text-[10px] font-medium uppercase tracking-[0.04em] text-accent transition-[opacity,transform] duration-[260ms]"
                style={{ opacity: reversed ? 1 : 0, transform: reversed ? "translateX(0)" : "translateX(-3px)" }}
              >
                ran
              </span>
            </span>
          </Field>

          <Field label="Agent" mono>
            {e.agent}
            {e.amount ? `  ·  ${e.amount}` : ""}
          </Field>
        </div>

        <div className="flex flex-none items-center gap-2 border-t border-border bg-surface px-[18px] py-2.5">
          <span className="text-[11.5px] text-muted">Undo along the causal cone</span>
          <span className="ml-auto inline-flex">
            {reversed ? (
              <span className="inline-flex h-[30px] items-center gap-1.5 rounded-lg border border-verified/40 bg-verified/10 px-3 text-[13px] font-medium text-verified">
                <Check size={14} weight="bold" /> Reversed cleanly
              </span>
            ) : (
              <span className="rounded-lg transition-shadow duration-200" style={{ boxShadow: arming ? "0 0 0 3px rgb(var(--accent) / 0.18)" : "none" }}>
                <MockButton tone="primary">Reverse action</MockButton>
              </span>
            )}
          </span>
        </div>
      </div>
    </Screen>
  );
}

/* ── 4. GOVERNANCE — the action is evaluated, held, approved ────────────────── */

const GOV_DELAYS = [720, 760, 0];
const GOV = {
  action: "email.send_bulk",
  agent: "support-bot",
  rule: { field: "recipients", operator: ">", threshold: 1000, observed: 2140 },
};

function GovernanceBody({ active, reduce }: { active: boolean; reduce: boolean }) {
  const p = useSequence(active, GOV_DELAYS, reduce);
  const evaluating = active && !reduce && p === 1;
  const held = active && p >= 1;
  const approved = active && p >= 2;

  return (
    <Screen>
      <div className="flex h-full flex-col">
        <div className="min-h-0 flex-1 overflow-hidden px-[18px] pt-3.5">
          <div className="flex items-center gap-2">
            <code className="font-mono text-[12px] text-secondary">{GOV.agent}</code>
            <span className="ml-auto inline-flex items-center gap-1.5 rounded-md border border-accent/30 bg-accent/10 px-2 py-0.5 text-[11px] font-medium text-accent">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" />
              Trusted tier
            </span>
          </div>

          <div className="mt-[13px] flex items-baseline gap-2">
            <code className="font-mono text-[13px] font-medium text-foreground">{GOV.action}</code>
            <code className="font-mono text-[12px] text-muted">{GOV.rule.observed.toLocaleString()} recipients</code>
          </div>

          <div
            className="mt-3 flex items-center gap-2.5 rounded-lg border px-[11px] py-[9px] transition-colors duration-300"
            style={{
              borderColor: evaluating ? "rgb(199 122 27 / 0.55)" : "rgb(var(--blocked) / 0.3)",
              backgroundColor: evaluating ? "rgb(199 122 27 / 0.14)" : "rgb(var(--blocked) / 0.08)",
            }}
          >
            <ShieldWarning size={14} className="flex-none text-blocked" />
            <code className="min-w-0 flex-1 font-mono text-[12px] text-foreground">
              {GOV.rule.field} {GOV.rule.operator} {GOV.rule.threshold.toLocaleString()}
            </code>
            <span className="flex-none text-[11.5px] text-muted">observed {GOV.rule.observed.toLocaleString()}</span>
          </div>

          <p className="mt-3 text-[12.5px] leading-relaxed text-secondary">
            Over the 1,000-recipient threshold. Held for a human decision before it runs.
          </p>
        </div>

        <div className="flex min-h-[51px] flex-none items-center gap-2 border-t border-border bg-surface px-[18px] py-2.5">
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
              <span className={cn("text-[11.5px] transition-colors duration-300", held ? "text-blocked" : "text-muted")}>
                {held ? "Held — awaiting your decision" : "Evaluated against trust-tier policy"}
              </span>
              <span className="ml-auto inline-flex gap-2">
                <MockButton tone="danger">Deny</MockButton>
                <span className="rounded-lg transition-shadow duration-200" style={{ boxShadow: held ? "0 0 0 3px rgb(var(--verified) / 0.18)" : "none" }}>
                  <MockButton tone="success">Approve</MockButton>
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

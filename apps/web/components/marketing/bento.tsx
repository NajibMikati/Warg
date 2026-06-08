"use client";

/*
 * Landing SECTION 2 — capability bento.
 *
 * FOUR cells on a 12-col grid, 2 rows (asymmetric):
 *   Row 1:  Monitor (cols 1–7)        | Reversibility (cols 8–12, spans BOTH rows)
 *   Row 2:  Governance (1–4) Integrity (5–7) | Reversibility cont.
 *
 * Each cell is a real-feeling product mockup (built from the console component
 * styles) that FILLS the cell and bleeds toward the right/bottom edge like a
 * cropped screen, with a calm label (icon + title + one line) up top. Every cell
 * looks complete at rest — nothing is hidden until hover.
 *
 * ONE subtle hover touch per cell (transform/opacity only, Emil restraint):
 *   · Monitor      → a new event row slides in at the top (popLayout), rows ease
 *                    down, a Verified badge settles.
 *   · Governance   → the matched rule line highlights + the "Require approval"
 *                    chip illuminates (single beat).
 *   · Integrity    → a new node links into the chain (connector draws) + the
 *                    "chain intact" stamp settles.
 *   · Reversibility → the reversal executes: the diff's − line strikes through and
 *                    "Reversed cleanly" lands. (the signature moment)
 *
 * The card frame never moves. Easing: ease-out-expo entrances; a restrained
 * spring (duration 0.3, bounce 0.2) for settles. Section entrance staggers in via
 * whileInView (margin -100px). prefers-reduced-motion shows the resolved states.
 *
 * Identity: light, indigo #5B5BD6 (accent only), Inter, weight restraint (500 on
 * labels/titles, never bold). Depth from 1px hairline borders, not shadows.
 */

import { useState } from "react";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  type Variants,
} from "framer-motion";
import {
  Pulse,
  ShieldCheck,
  ArrowCounterClockwise,
  SealCheck,
  Check,
  ArrowRight,
  type Icon as PhosphorIcon,
} from "@phosphor-icons/react";

const EXPO = [0.16, 1, 0.3, 1] as const;
const SETTLE = { type: "spring", duration: 0.3, bounce: 0.2 } as const;

/* ── Shared bits ───────────────────────────────────────────────────────────── */

function StatusBadge({ kind }: { kind: "verified" | "blocked" | "pending" }) {
  if (kind === "verified")
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-verified/30 bg-verified/10 px-1.5 py-0.5 text-[10.5px] font-medium text-verified">
        <Check size={11} weight="bold" /> Verified
      </span>
    );
  if (kind === "blocked")
    return (
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-blocked/30 bg-blocked/10 px-1.5 py-0.5 text-[10.5px] font-medium text-blocked">
        <span className="h-1.5 w-1.5 rounded-full bg-blocked" /> Blocked
      </span>
    );
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-pending/30 bg-pending/10 px-1.5 py-0.5 text-[10.5px] font-medium text-pending">
      <span className="h-1.5 w-1.5 rounded-full bg-pending" /> Pending
    </span>
  );
}

function MonoTag({ children }: { children: React.ReactNode }) {
  return (
    <code className="rounded bg-foreground/[0.06] px-1 py-px font-mono text-[11px] text-foreground">
      {children}
    </code>
  );
}

const REV_DOT: Record<string, string> = {
  Idempotent: "bg-verified",
  Reversible: "bg-verified",
  Compensable: "bg-accent",
  Pivot: "bg-pending",
};
function RevChip({ kind }: { kind: keyof typeof REV_DOT }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-border bg-surface px-1.5 py-0.5 text-[10.5px] font-medium text-muted">
      <span className={`h-1.5 w-1.5 rounded-full ${REV_DOT[kind]}`} />
      {kind}
    </span>
  );
}

/* A screen that fills the cell and bleeds to the right/bottom edge (cropped). */
function Screen({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative -mb-5 -mr-5 mt-4 min-h-0 flex-1 sm:-mb-6 sm:-mr-6">
      <div className="absolute inset-0 overflow-hidden rounded-tl-xl border-l border-t border-border bg-background">
        {children}
      </div>
    </div>
  );
}

/* ── 1. MONITOR ────────────────────────────────────────────────────────────── */

type Feed = { id: string; time: string; agent: string; action: string; kind: "verified" | "blocked" | "pending" };

const MONITOR_BASE: Feed[] = [
  { id: "m1", time: "14:32:07", agent: "data-sync-agent", action: "create_record(customers)", kind: "verified" },
  { id: "m2", time: "14:31:58", agent: "billing-agent", action: "issue_refund($4,200)", kind: "blocked" },
  { id: "m3", time: "14:31:40", agent: "support-bot", action: "send_email(to=customer)", kind: "verified" },
  { id: "m4", time: "14:31:25", agent: "ops-agent", action: "update_record(ord_77c1)", kind: "pending" },
  { id: "m5", time: "14:31:02", agent: "data-sync-agent", action: "search(orders)", kind: "verified" },
  { id: "m6", time: "14:30:51", agent: "crawler-agent", action: "fetch_url(stripe.com)", kind: "verified" },
];
const MONITOR_NEW: Feed = { id: "m-new", time: "14:32:19", agent: "data-sync-agent", action: "create_record(invoices)", kind: "verified" };

function MonitorMock({ active, reduce }: { active: boolean; reduce: boolean }) {
  const rows = active && !reduce ? [MONITOR_NEW, ...MONITOR_BASE] : MONITOR_BASE;
  return (
    <Screen>
      <AnimatePresence initial={false} mode="popLayout">
        {rows.map((e) => (
          <motion.div
            key={e.id}
            layout
            initial={e.id === "m-new" ? { opacity: 0, y: -16 } : false}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.38, ease: EXPO }}
            className="flex h-[42px] shrink-0 items-center gap-3 border-b border-border px-3.5"
          >
            <span className="shrink-0 font-mono text-[11px] tabular-nums text-faint">{e.time}</span>
            <span className="hidden w-[104px] shrink-0 truncate font-mono text-[11px] text-secondary md:block">
              {e.agent}
            </span>
            <span className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-muted">{e.action}</span>
            {e.id === "m-new" ? (
              <motion.span
                initial={{ scale: 0.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ ...SETTLE, delay: 0.14 }}
              >
                <StatusBadge kind="verified" />
              </motion.span>
            ) : (
              <StatusBadge kind={e.kind} />
            )}
          </motion.div>
        ))}
      </AnimatePresence>
    </Screen>
  );
}

/* ── 2. GOVERNANCE ─────────────────────────────────────────────────────────── */

const TIERS = [
  { name: "Observed", active: false },
  { name: "Supervised", active: true },
  { name: "Trusted", active: false },
  { name: "Principal", active: false },
];

function GovernanceMock({ active, reduce }: { active: boolean; reduce: boolean }) {
  const lit = active && !reduce;
  return (
    <Screen>
      <div className="flex h-full flex-col gap-2.5 p-3.5">
        <div className="flex flex-wrap gap-1.5">
          {TIERS.map((t) => (
            <span
              key={t.name}
              className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10.5px] font-medium ${
                t.active ? "border-accent/40 bg-accent/10 text-accent" : "border-border bg-surface text-muted"
              }`}
            >
              {t.name}
            </span>
          ))}
        </div>

        <div
          className={`rounded-lg border px-3 py-2.5 transition-colors duration-300 ease-out ${
            lit ? "border-accent/30 bg-accent/[0.06]" : "border-border bg-card"
          }`}
        >
          <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12px] leading-relaxed text-foreground">
            <span className="text-muted">When</span>
            <MonoTag>amount_usd</MonoTag>
            <MonoTag>&gt; 1000</MonoTag>
            <span className="text-muted">on</span>
            <MonoTag>issue_refund</MonoTag>
            <span className="text-faint">→</span>
            <motion.span
              animate={{ scale: lit ? 1.05 : 1 }}
              transition={SETTLE}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10.5px] font-medium transition-colors duration-300 ease-out ${
                lit ? "border-accent/40 bg-accent/10 text-accent" : "border-pending/30 bg-pending/10 text-pending"
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full transition-colors duration-300 ${lit ? "bg-accent" : "bg-pending"}`} />
              Require approval
            </motion.span>
          </span>
        </div>

        <div className="mt-auto flex items-center gap-2.5 rounded-lg border border-border bg-card px-3 py-2">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-blocked" />
          <code className="font-mono text-[11.5px] text-foreground">issue_refund</code>
          <span className="font-mono text-[11.5px] tabular-nums text-muted">$4,200</span>
          <span className="ml-auto text-[10.5px] font-medium text-blocked">held for approval</span>
        </div>
      </div>
    </Screen>
  );
}

/* ── 3. INTEGRITY ──────────────────────────────────────────────────────────── */

function ChainNode({
  tag,
  hash,
  accent = false,
  last = false,
  drawConnector = false,
}: {
  tag: string;
  hash: string;
  accent?: boolean;
  last?: boolean;
  drawConnector?: boolean;
}) {
  return (
    <div className="flex gap-3">
      <div className="flex w-2.5 shrink-0 flex-col items-center">
        <span
          className={`mt-0.5 h-2.5 w-2.5 shrink-0 rounded-full border-2 ${
            accent ? "border-verified bg-verified" : "border-border-strong bg-card"
          }`}
        />
        {!last &&
          (drawConnector ? (
            <motion.span
              initial={{ scaleY: 0 }}
              animate={{ scaleY: 1 }}
              style={{ originY: 0 }}
              transition={{ duration: 0.3, ease: EXPO }}
              className="w-px flex-1 bg-border-strong"
            />
          ) : (
            <span className="w-px flex-1 bg-border-strong" />
          ))}
      </div>
      <div className="min-w-0 pb-3">
        <div className="text-[9.5px] font-medium uppercase tracking-wider text-faint">{tag}</div>
        <div className="mt-0.5 break-all font-mono text-[11px] text-foreground">{hash}</div>
      </div>
    </div>
  );
}

function IntegrityMock({ active, reduce }: { active: boolean; reduce: boolean }) {
  const linked = active && !reduce;
  return (
    <Screen>
      <div className="flex h-full flex-col p-3.5">
        <ChainNode tag="previous" hash="a3f8c2e9b1d4…" />
        <ChainNode tag="this event" hash="7b2e91f0c6a8…" accent />
        <ChainNode tag="next event" hash="d514c0a7e2b9…" last={!linked} drawConnector={linked} />
        <AnimatePresence initial={false} mode="popLayout">
          {linked && (
            <motion.div
              key="linked"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.34, ease: EXPO }}
            >
              <ChainNode tag="next event" hash="9f30ab7c1e55…" accent last />
            </motion.div>
          )}
        </AnimatePresence>
        <motion.div
          className="mt-auto flex items-center gap-2 pt-1"
          animate={linked ? { scale: [0.94, 1] } : { scale: 1 }}
          transition={SETTLE}
        >
          <StatusBadge kind="verified" />
          <span className="text-[11.5px] text-muted">Chain intact</span>
        </motion.div>
      </div>
    </Screen>
  );
}

/* ── 4. REVERSIBILITY (hero) ───────────────────────────────────────────────── */

const REV_ACTIONS = [
  { kind: "Idempotent" as const, action: "search(customers)" },
  { kind: "Reversible" as const, action: "create_record(rec_8f2a)" },
  { kind: "Pivot" as const, action: "place_order(ord_77c1)" },
];

function ReversibilityMock({ active, reduce }: { active: boolean; reduce: boolean }) {
  const resolved = (active && !reduce) || reduce; // strike on hover, or static under reduced-motion

  return (
    <Screen>
      <div className="flex h-full flex-col">
        {/* action list — grows to fill the tall cell */}
        <div className="flex flex-1 flex-col">
          {REV_ACTIONS.map((s, i) => (
            <div
              key={s.action}
              className={`flex flex-1 items-center gap-2.5 px-3.5 ${
                i < REV_ACTIONS.length - 1 ? "border-b border-border" : ""
              }`}
            >
              <RevChip kind={s.kind} />
              <code className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-foreground">{s.action}</code>
              <span className="hidden shrink-0 font-mono text-[10.5px] text-faint sm:block">completed</span>
            </div>
          ))}
        </div>

        {/* reversal mapping */}
        <div className="flex items-center gap-2.5 border-t border-border px-3.5 py-2.5">
          <code className="shrink-0 font-mono text-[11.5px] text-muted">create_record</code>
          <span className="h-px flex-1 bg-border" />
          <ArrowRight size={13} weight="bold" className="-ml-1 shrink-0 text-accent" />
          <code className="shrink-0 truncate font-mono text-[11.5px] text-foreground">delete_record(rec_8f2a)</code>
        </div>

        {/* diff */}
        <div className="border-t border-border font-mono text-[11.5px]">
          <div className="flex items-center gap-2 px-3.5 py-1.5">
            <span className="shrink-0 text-faint">−</span>
            <span className="relative">
              <span className="text-tampered">create_record(id=rec_8f2a)</span>
              <motion.span
                initial={false}
                animate={{ scaleX: resolved ? 1 : 0 }}
                style={{ originX: 0 }}
                transition={{ duration: 0.4, ease: EXPO }}
                className="pointer-events-none absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-tampered/70"
              />
            </span>
          </div>
          <div className="flex items-center gap-2 px-3.5 py-1.5">
            <span className="shrink-0 text-faint">+</span>
            <span className="text-verified">delete_record(id=rec_8f2a)</span>
          </div>
        </div>

        {/* status */}
        <div className="flex items-center gap-2 border-t border-border px-3.5 py-2.5">
          <motion.span
            initial={false}
            animate={{
              opacity: resolved ? 1 : 0.5,
              scale: active && !reduce ? [0.92, 1] : 1,
            }}
            transition={SETTLE}
            className="inline-flex items-center gap-1.5 rounded-md border border-accent/30 bg-accent/10 px-2 py-0.5 text-[10.5px] font-medium text-accent"
          >
            <ArrowCounterClockwise size={11} weight="bold" /> Reversed cleanly
          </motion.span>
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
  Mock: (props: { active: boolean; reduce: boolean }) => React.ReactElement;
  area: string;
};

const CELLS: CellDef[] = [
  {
    id: "monitor",
    Icon: Pulse,
    title: "Monitor",
    desc: "A live, tamper-evident feed of every action.",
    Mock: MonitorMock,
    area: "min-h-[300px] lg:min-h-0 lg:col-start-1 lg:col-end-8 lg:row-start-1",
  },
  {
    id: "reversibility",
    Icon: ArrowCounterClockwise,
    title: "Reversibility",
    desc: "Map and undo what an agent has done.",
    Mock: ReversibilityMock,
    area: "min-h-[460px] lg:min-h-0 lg:col-start-8 lg:col-end-13 lg:row-start-1 lg:row-end-3",
  },
  {
    id: "governance",
    Icon: ShieldCheck,
    title: "Governance",
    desc: "Policies, trust tiers, and human approvals.",
    Mock: GovernanceMock,
    area: "min-h-[290px] lg:min-h-0 lg:col-start-1 lg:col-end-5 lg:row-start-2",
  },
  {
    id: "integrity",
    Icon: SealCheck,
    title: "Integrity",
    desc: "Per-session hash chain. Proof nothing was altered.",
    Mock: IntegrityMock,
    area: "min-h-[290px] lg:min-h-0 lg:col-start-5 lg:col-end-8 lg:row-start-2",
  },
];

export function BentoSection() {
  const reduce = useReducedMotion();

  const container: Variants = {
    hidden: {},
    show: { transition: { staggerChildren: 0.1, delayChildren: 0.04 } },
  };
  const cell: Variants = {
    hidden: reduce ? { opacity: 0 } : { opacity: 0, y: 12 },
    show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EXPO } },
  };

  return (
    <section className="px-5 py-28 sm:py-36">
      <div className="mx-auto max-w-5xl">
        <header className="mx-auto mb-14 max-w-2xl text-center">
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
          className="grid grid-cols-1 gap-px overflow-hidden rounded-2xl border border-border bg-border lg:grid-cols-12 lg:grid-rows-[236px_236px]"
        >
          {CELLS.map((c) => (
            <BentoCell key={c.id} def={c} variant={cell} reduce={!!reduce} />
          ))}
        </motion.div>
      </div>
    </section>
  );
}

function BentoCell({ def, variant, reduce }: { def: CellDef; variant: Variants; reduce: boolean }) {
  const { Icon, title, desc, Mock, area } = def;
  const [active, setActive] = useState(false);

  return (
    <motion.div
      variants={variant}
      tabIndex={0}
      onMouseEnter={() => setActive(true)}
      onMouseLeave={() => setActive(false)}
      onFocus={() => setActive(true)}
      onBlur={() => setActive(false)}
      className={`relative flex flex-col overflow-hidden bg-card p-5 outline-none focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-accent/40 sm:p-6 ${area}`}
    >
      <div className="flex items-start gap-3">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-border bg-inset text-accent">
          <Icon size={16} />
        </span>
        <div className="min-w-0">
          <div className="text-[14.5px] font-medium leading-tight tracking-[-0.01em] text-foreground">{title}</div>
          <div className="mt-0.5 text-[12.5px] leading-snug text-muted">{desc}</div>
        </div>
      </div>
      <Mock active={active} reduce={reduce} />
    </motion.div>
  );
}

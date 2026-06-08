"use client";

/*
 * Landing SECTION 2 — capability bento.
 *
 * FOUR cells on a 12-col grid, 2 rows (asymmetric):
 *   Row 1:  Monitor (cols 1–7)        | Reversibility (cols 8–12, spans BOTH rows)
 *   Row 2:  Governance (1–4) Integrity (5–7) | Reversibility cont.
 *
 * Each cell is a real-feeling product mockup that FILLS the cell and bleeds toward
 * the right/bottom edge like a cropped screen, with a calm label (icon + title +
 * one line). Every cell looks complete at rest.
 *
 * Each cell is also a NAVIGATION AFFORDANCE: the whole cell is a link to the same
 * route as its Product-nav dropdown item, and on hover/focus a small arrow slides
 * in next to the title. The card frame never scales/lifts.
 *
 * While hovered/focused, the in-content demo runs CONTINUOUSLY and loops gently —
 * it feels like the product working:
 *   · Monitor      → a live feed: a new event prepends every ~1.5s, the oldest
 *                    scrolls off the bottom (popLayout; y/opacity; expo).
 *   · Reversibility → a 5-beat reversal sequence (~150ms apart) that loops:
 *                    highlight → strike → mapping activates → + confirms → badge lands.
 *   · Governance   → an incoming action travels toward the rule, is caught/held as
 *                    the rule highlights and "Require approval" illuminates. Repeats.
 *   · Integrity    → a verify pulse scans down the chain (prev→this→next), then the
 *                    "chain intact" stamp settles and a new node links in. Loops.
 *
 * Motion: transform + opacity ONLY (colors via class toggles + transition-colors).
 * Entrances/additions ease-out-expo; settles on a restrained spring (0.3s, low
 * bounce). Section entrance staggers in via whileInView (margin -100px).
 * prefers-reduced-motion shows resolved static results (arrow still appears).
 *
 * Identity: light, indigo #5B5BD6 (accent only), Inter, weight restraint (500 on
 * titles/labels, never bold). Depth from 1px hairline borders, not shadows.
 */

import { useEffect, useRef, useState } from "react";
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
  ArrowUpRight,
  type Icon as PhosphorIcon,
} from "@phosphor-icons/react";
import { PRODUCT_MENU } from "@/lib/site";

const EXPO = [0.16, 1, 0.3, 1] as const;
const SETTLE = { type: "spring", duration: 0.3, bounce: 0.2 } as const;

/* Routes — identical to the Product mega-dropdown items. */
const PRODUCT_HREF: Record<string, string> = Object.fromEntries(
  PRODUCT_MENU.columns.flatMap((c) => c.links.map((l) => [l.label, l.href])),
);

/*
 * useSequence — drives a looping, beat-by-beat phase machine while `active`.
 * `delays[i]` is how long phase `i` is held before advancing; after the final
 * phase it wraps back to 0 (the delays' last entry is the loop "hold"). When
 * inactive or reduced-motion, phase parks at 0 and callers render the resolved
 * static state themselves.
 */
function useSequence(active: boolean, delays: number[], reduce: boolean) {
  const [phase, setPhase] = useState(0);
  const key = delays.join(",");
  useEffect(() => {
    if (!active || reduce) {
      setPhase(0);
      return;
    }
    let p = 0;
    let timer: ReturnType<typeof setTimeout>;
    setPhase(0);
    const schedule = () => {
      timer = setTimeout(() => {
        p = (p + 1) % delays.length;
        setPhase(p);
        schedule();
      }, delays[p]);
    };
    schedule();
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, reduce, key]);
  return phase;
}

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

/* ── 1. MONITOR — continuous live feed ─────────────────────────────────────── */

type Feed = { id: string; time: string; agent: string; action: string; kind: "verified" | "blocked" | "pending" };

const MONITOR_BASE: Feed[] = [
  { id: "m1", time: "14:32:07", agent: "data-sync-agent", action: "create_record(customers)", kind: "verified" },
  { id: "m2", time: "14:31:58", agent: "billing-agent", action: "issue_refund($4,200)", kind: "blocked" },
  { id: "m3", time: "14:31:40", agent: "support-bot", action: "send_email(to=customer)", kind: "verified" },
  { id: "m4", time: "14:31:25", agent: "ops-agent", action: "update_record(ord_77c1)", kind: "pending" },
  { id: "m5", time: "14:31:02", agent: "data-sync-agent", action: "search(orders)", kind: "verified" },
  { id: "m6", time: "14:30:51", agent: "crawler-agent", action: "fetch_url(stripe.com)", kind: "verified" },
];

const MONITOR_STREAM: Omit<Feed, "id" | "time">[] = [
  { agent: "data-sync-agent", action: "create_record(invoices)", kind: "verified" },
  { agent: "billing-agent", action: "issue_refund($980)", kind: "pending" },
  { agent: "ops-agent", action: "delete_record(rec_8f2a)", kind: "verified" },
  { agent: "payments-agent", action: "charge_card($12,400)", kind: "blocked" },
  { agent: "support-bot", action: "update_ticket(t_2291)", kind: "verified" },
  { agent: "crawler-agent", action: "fetch_url(plaid.com)", kind: "verified" },
];

const pad = (n: number) => String(n).padStart(2, "0");
function clock(seconds: number) {
  const s = ((seconds % 60) + 60) % 60;
  const m = 32 + Math.floor(seconds / 60);
  return `14:${pad(m)}:${pad(s)}`;
}

function MonitorMock({ active, reduce }: { active: boolean; reduce: boolean }) {
  const [rows, setRows] = useState<Feed[]>(MONITOR_BASE);
  const idx = useRef(0);
  const sec = useRef(19);

  useEffect(() => {
    if (!active || reduce) {
      setRows(MONITOR_BASE);
      return;
    }
    const id = setInterval(() => {
      const sample = MONITOR_STREAM[idx.current % MONITOR_STREAM.length];
      sec.current += 9 + (idx.current % 5); // monotonically rising timestamps
      const fresh: Feed = { ...sample, id: `s-${idx.current}-${sec.current}`, time: clock(sec.current) };
      idx.current += 1;
      setRows((prev) => [fresh, ...prev].slice(0, 6));
    }, 1500);
    return () => clearInterval(id);
  }, [active, reduce]);

  return (
    <Screen>
      <AnimatePresence initial={false} mode="popLayout">
        {rows.map((e) => {
          const fresh = e.id.startsWith("s-");
          return (
            <motion.div
              key={e.id}
              layout
              initial={fresh ? { opacity: 0, y: -18 } : false}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.4, ease: EXPO }}
              className="flex h-[42px] shrink-0 items-center gap-3 border-b border-border px-3.5"
            >
              <span className="shrink-0 font-mono text-[11px] tabular-nums text-faint">{e.time}</span>
              <span className="hidden w-[104px] shrink-0 truncate font-mono text-[11px] text-secondary md:block">
                {e.agent}
              </span>
              <span className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-muted">{e.action}</span>
              {fresh ? (
                <motion.span
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ ...SETTLE, delay: 0.12 }}
                >
                  <StatusBadge kind={e.kind} />
                </motion.span>
              ) : (
                <StatusBadge kind={e.kind} />
              )}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </Screen>
  );
}

/* ── 2. GOVERNANCE — incoming action caught & held ─────────────────────────── */

const TIERS = [
  { name: "Observed", active: false },
  { name: "Supervised", active: true },
  { name: "Trusted", active: false },
  { name: "Principal", active: false },
];

// phase 0 reset · 1 travel-in · 2 caught/held (hold) → loop
const GOV_DELAYS = [240, 620, 2200];

function GovernanceMock({ active, reduce }: { active: boolean; reduce: boolean }) {
  const p = useSequence(active, GOV_DELAYS, reduce);
  const arrived = reduce || (active && p >= 1);
  const caught = reduce || (active && p >= 2);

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
            caught ? "border-accent/30 bg-accent/[0.06]" : "border-border bg-card"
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
              animate={{ scale: caught ? 1.05 : 1 }}
              transition={SETTLE}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10.5px] font-medium transition-colors duration-300 ease-out ${
                caught ? "border-accent/40 bg-accent/10 text-accent" : "border-pending/30 bg-pending/10 text-pending"
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full transition-colors duration-300 ${caught ? "bg-accent" : "bg-pending"}`} />
              Require approval
            </motion.span>
          </span>
        </div>

        {/* incoming action travels in and is held */}
        <div className="mt-auto overflow-hidden">
          <motion.div
            animate={{ x: arrived ? 0 : 54, opacity: arrived ? 1 : 0 }}
            transition={{ duration: 0.5, ease: EXPO }}
            className={`flex items-center gap-2.5 rounded-lg border bg-card px-3 py-2 transition-colors duration-300 ${
              caught ? "border-blocked/30" : "border-border"
            }`}
          >
            <span className={`h-1.5 w-1.5 shrink-0 rounded-full transition-colors duration-300 ${caught ? "bg-blocked" : "bg-pending"}`} />
            <code className="font-mono text-[11.5px] text-foreground">issue_refund</code>
            <span className="font-mono text-[11.5px] tabular-nums text-muted">$4,200</span>
            <motion.span
              animate={{ opacity: caught ? 1 : 0 }}
              transition={{ duration: 0.25, ease: EXPO }}
              className="ml-auto text-[10.5px] font-medium text-blocked"
            >
              held for approval
            </motion.span>
          </motion.div>
        </div>
      </div>
    </Screen>
  );
}

/* ── 3. INTEGRITY — verify pulse scans the chain ───────────────────────────── */

const INT_NODES = [
  { tag: "previous", hash: "a3f8c2e9b1d4…" },
  { tag: "this event", hash: "7b2e91f0c6a8…" },
  { tag: "next event", hash: "d514c0a7e2b9…" },
];
// phase 0 reset · 1 prev · 2 this · 3 next · 4 settled + linked (hold) → loop
const INT_DELAYS = [240, 360, 360, 360, 2000];

function IntegrityMock({ active, reduce }: { active: boolean; reduce: boolean }) {
  const p = useSequence(active, INT_DELAYS, reduce);
  // At rest (not active) the chain reads fully intact; while active it re-verifies.
  const verifiedTo = (i: number) => reduce || !active || (active && p >= i + 1);
  const pulsing = (i: number) => active && !reduce && p === i + 1;
  const linked = reduce || (active && p >= 4);
  const settled = reduce || !active || (active && p >= 4);

  return (
    <Screen>
      <div className="flex h-full flex-col p-3.5">
        {INT_NODES.map((n, i) => {
          const on = verifiedTo(i);
          const isLast = i === INT_NODES.length - 1 && !linked;
          return (
            <div key={n.tag} className="flex gap-3">
              <div className="flex w-2.5 shrink-0 flex-col items-center">
                <motion.span
                  animate={{ scale: pulsing(i) ? 1.45 : 1 }}
                  transition={SETTLE}
                  className={`mt-0.5 h-2.5 w-2.5 shrink-0 rounded-full border-2 transition-colors duration-300 ${
                    on ? "border-verified bg-verified" : "border-border-strong bg-card"
                  }`}
                />
                {!isLast && (
                  <span className={`w-px flex-1 transition-colors duration-300 ${on ? "bg-verified/50" : "bg-border-strong"}`} />
                )}
              </div>
              <div className="min-w-0 pb-3">
                <div className="text-[9.5px] font-medium uppercase tracking-wider text-faint">{n.tag}</div>
                <div className="mt-0.5 break-all font-mono text-[11px] text-foreground">{n.hash}</div>
              </div>
            </div>
          );
        })}

        <AnimatePresence initial={false} mode="popLayout">
          {linked && (
            <motion.div
              key="linked"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.34, ease: EXPO }}
              className="flex gap-3"
            >
              <div className="flex w-2.5 shrink-0 flex-col items-center">
                <span className="mt-0.5 h-2.5 w-2.5 shrink-0 rounded-full border-2 border-verified bg-verified" />
              </div>
              <div className="min-w-0 pb-3">
                <div className="text-[9.5px] font-medium uppercase tracking-wider text-faint">next event</div>
                <div className="mt-0.5 break-all font-mono text-[11px] text-foreground">9f30ab7c1e55…</div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <motion.div
          className="mt-auto flex items-center gap-2 pt-1"
          animate={{ scale: settled && active && !reduce ? [0.94, 1] : 1 }}
          transition={SETTLE}
        >
          <StatusBadge kind="verified" />
          <span className="text-[11.5px] text-muted">Chain intact</span>
        </motion.div>
      </div>
    </Screen>
  );
}

/* ── 4. REVERSIBILITY (hero) — beat-by-beat reversal that loops ────────────── */

type RevAction = { kind: keyof typeof REV_DOT; action: string; target?: boolean };
const REV_ACTIONS: RevAction[] = [
  { kind: "Idempotent", action: "search(customers)" },
  { kind: "Reversible", action: "create_record(rec_8f2a)", target: true },
  { kind: "Pivot", action: "place_order(ord_77c1)" },
  { kind: "Reversible", action: "update_record(ord_77c1)" },
  { kind: "Idempotent", action: "fetch_url(stripe.com)" },
  { kind: "Compensable", action: "send_email(receipt)" },
];

// phase 0 reset · 1 highlight · 2 strike · 3 mapping · 4 +confirm · 5 badge (hold) → loop
const REV_DELAYS = [320, 150, 150, 150, 150, 2200];

function ReversibilityMock({ active, reduce }: { active: boolean; reduce: boolean }) {
  const p = useSequence(active, REV_DELAYS, reduce);
  const on = (n: number) => reduce || (active && p >= n);
  const b1 = on(1); // target action highlights
  const b2 = on(2); // strikethrough draws
  const b3 = on(3); // mapping activates
  const b4 = on(4); // + delete_record confirms
  const b5 = on(5); // "Reversed cleanly" lands

  return (
    <Screen>
      <div className="flex h-full flex-col">
        {/* compact action list */}
        <div className="flex flex-col">
          {REV_ACTIONS.map((s) => {
            const hot = s.target && b1;
            return (
              <div
                key={s.action}
                className={`flex h-[34px] shrink-0 items-center gap-2.5 border-b border-border px-3.5 transition-colors duration-300 ${
                  hot ? "bg-accent/[0.06]" : ""
                }`}
              >
                <RevChip kind={s.kind} />
                <code
                  className={`min-w-0 flex-1 truncate font-mono text-[11.5px] transition-colors duration-300 ${
                    hot ? "text-accent" : "text-foreground"
                  }`}
                >
                  {s.action}
                </code>
                <span className="hidden shrink-0 font-mono text-[10.5px] text-faint sm:block">
                  {s.target ? "reverting" : "completed"}
                </span>
              </div>
            );
          })}
        </div>

        {/* reversal mapping */}
        <div className="flex flex-1 items-center gap-2.5 border-b border-border px-3.5">
          <code className={`shrink-0 font-mono text-[11.5px] transition-colors duration-300 ${b3 ? "text-accent" : "text-muted"}`}>
            create_record
          </code>
          <span className="h-px flex-1 bg-border" />
          <ArrowRight size={13} weight="bold" className={`-ml-1 shrink-0 transition-colors duration-300 ${b3 ? "text-accent" : "text-faint"}`} />
          <code className={`shrink-0 truncate font-mono text-[11.5px] transition-colors duration-300 ${b3 ? "text-accent" : "text-foreground"}`}>
            delete_record(rec_8f2a)
          </code>
        </div>

        {/* diff */}
        <div className="flex flex-1 flex-col justify-center border-b border-border font-mono text-[11.5px]">
          <div className="flex items-center gap-2 px-3.5 py-1.5">
            <span className="shrink-0 text-faint">−</span>
            <span className="relative">
              <span className="text-tampered">create_record(id=rec_8f2a)</span>
              <motion.span
                initial={false}
                animate={{ scaleX: b2 ? 1 : 0 }}
                style={{ originX: 0 }}
                transition={{ duration: 0.4, ease: EXPO }}
                className="pointer-events-none absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-tampered/70"
              />
            </span>
          </div>
          <motion.div
            className="flex items-center gap-2 px-3.5 py-1.5"
            animate={{ opacity: b4 ? 1 : 0.4 }}
            transition={{ duration: 0.3, ease: EXPO }}
          >
            <span className="shrink-0 text-faint">+</span>
            <span className="text-verified">delete_record(id=rec_8f2a)</span>
          </motion.div>
        </div>

        {/* status */}
        <div className="flex items-center gap-2 px-3.5 py-2.5">
          <motion.span
            initial={false}
            animate={{ opacity: b5 ? 1 : 0.45, scale: b5 && active && !reduce ? [0.92, 1] : 1 }}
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
  const href = PRODUCT_HREF[title] ?? "#";

  return (
    <motion.a
      href={href}
      aria-label={`${title} — ${desc}`}
      variants={variant}
      onMouseEnter={() => setActive(true)}
      onMouseLeave={() => setActive(false)}
      onFocus={() => setActive(true)}
      onBlur={() => setActive(false)}
      className={`group relative flex cursor-pointer flex-col overflow-hidden bg-card p-5 outline-none focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-accent/50 sm:p-6 ${area}`}
    >
      <div className="flex items-start gap-3">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-border bg-inset text-accent">
          <Icon size={16} />
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-1 text-[14.5px] font-medium leading-tight tracking-[-0.01em] text-foreground">
            {title}
            <motion.span
              aria-hidden
              initial={false}
              animate={{ opacity: active ? 1 : 0, x: active && !reduce ? 0 : -4 }}
              transition={{ duration: 0.2, ease: EXPO }}
              className="text-accent"
            >
              <ArrowUpRight size={15} weight="bold" />
            </motion.span>
          </div>
          <div className="mt-0.5 text-[12.5px] leading-snug text-muted">{desc}</div>
        </div>
      </div>
      <Mock active={active} reduce={reduce} />
    </motion.a>
  );
}

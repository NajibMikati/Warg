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
 *   · Reversibility → the session's causal graph (classified nodes, dependency arcs,
 *                    pivot line); the undo cone unwinds leaf→root in reverse causal
 *                    order — each inverse runs, the action strikes through, status
 *                    flips to "reversed". Loops.
 *   · Governance   → an incoming action is judged against the guardrail rules list;
 *                    the matching rule highlights and its outcome badge fires. Repeats.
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
  ArrowArcLeft,
  ArrowUpRight,
  type Icon as PhosphorIcon,
} from "@phosphor-icons/react";
import { PRODUCT_MENU } from "@/lib/site";
import { cn } from "@/lib/utils";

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

/*
 * useCoarsePointer — true on touch devices that can't hover. On those, the
 * in-cell demos can't be triggered by hover, so we auto-play them when the
 * cell scrolls into view instead (and keep the nav arrow always visible).
 */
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

/* ── Shared bits ───────────────────────────────────────────────────────────── */

/*
 * ONE badge geometry across every cell (matches the real console): a bordered
 * chip, 11px/500, rounded-md, px-2 py-0.5, a 6px leading dot — only the colour
 * varies. `Pill` is the neutral chip (Status / Reversibility, like the Events
 * table): the dot carries the colour. `Toned` is the coloured chip (Outcome /
 * Tier / the Verified signature): border + bg + text all take the tone.
 */
const CHIP = "inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium leading-none";

const TONE = {
  verified: { dot: "bg-verified", ring: "border-verified/30 bg-verified/10 text-verified" },
  blocked: { dot: "bg-blocked", ring: "border-blocked/30 bg-blocked/10 text-blocked" },
  pending: { dot: "bg-pending", ring: "border-pending/30 bg-pending/10 text-pending" },
  accent: { dot: "bg-accent", ring: "border-accent/30 bg-accent/10 text-accent" },
  tampered: { dot: "bg-tampered", ring: "border-tampered/30 bg-tampered/10 text-tampered" },
} as const;

function Pill({ dot, children }: { dot: string; children: React.ReactNode }) {
  return (
    <span className={cn(CHIP, "border-border bg-surface text-muted")}>
      <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", dot)} />
      {children}
    </span>
  );
}

const STATUS_META = {
  verified: { dot: "bg-verified", label: "Verified" },
  blocked: { dot: "bg-blocked", label: "Blocked" },
  pending: { dot: "bg-pending", label: "Pending" },
} as const;

function StatusBadge({ kind }: { kind: keyof typeof STATUS_META }) {
  return <Pill dot={STATUS_META[kind].dot}>{STATUS_META[kind].label}</Pill>;
}

/* The reversibility classification chip — neutral, dot-coloured (real console). */
const REV_META = {
  idempotent: { dot: "bg-verified", label: "Idempotent" },
  reversible: { dot: "bg-verified", label: "Reversible" },
  compensable: { dot: "bg-accent", label: "Compensable" },
  pivot: { dot: "bg-pending", label: "Pivot" },
} as const;

function RevBadge({ kind }: { kind: keyof typeof REV_META }) {
  return <Pill dot={REV_META[kind].dot}>{REV_META[kind].label}</Pill>;
}

/* Guardrail outcome chip — coloured (real console OutcomeBadge). */
const OUTCOME_META = {
  block: { tone: "tampered", label: "Block" },
  require_approval: { tone: "pending", label: "Require approval" },
  alert: { tone: "accent", label: "Alert" },
} as const;

function OutcomeBadge({ outcome }: { outcome: keyof typeof OUTCOME_META }) {
  const t = TONE[OUTCOME_META[outcome].tone];
  return (
    <span className={cn(CHIP, t.ring)}>
      <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", t.dot)} />
      {OUTCOME_META[outcome].label}
    </span>
  );
}

/* The integrity Verified signature — coloured green with a check (real console). */
function VerifiedBadge() {
  return (
    <span className={cn(CHIP, TONE.verified.ring)}>
      <Check size={12} weight="bold" /> Verified
    </span>
  );
}

/* Trust-tier tones, exactly as the real Trust Tiers page. */
const TIERS = [
  { id: "observed", label: "Observed", tone: "border-pending/40 bg-pending/10 text-pending", dot: "bg-pending" },
  { id: "supervised", label: "Supervised", tone: "border-blocked/40 bg-blocked/10 text-blocked", dot: "bg-blocked" },
  { id: "trusted", label: "Trusted", tone: "border-accent/40 bg-accent/10 text-accent", dot: "bg-accent" },
  { id: "principal", label: "Principal", tone: "border-verified/40 bg-verified/10 text-verified", dot: "bg-verified" },
] as const;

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
    let interval: ReturnType<typeof setInterval>;
    const push = () => {
      const sample = MONITOR_STREAM[idx.current % MONITOR_STREAM.length];
      sec.current += 9 + (idx.current % 5); // monotonically rising timestamps
      const fresh: Feed = { ...sample, id: `s-${idx.current}-${sec.current}`, time: clock(sec.current) };
      idx.current += 1;
      setRows((prev) => [fresh, ...prev].slice(0, 6));
    };
    // first event lands snappily, then settle into a ~1.5s live cadence
    const first = setTimeout(() => {
      push();
      interval = setInterval(push, 1500);
    }, 260);
    return () => {
      clearTimeout(first);
      clearInterval(interval);
    };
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
              transition={{ duration: 0.32, ease: EXPO }}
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

/* ── 2. GOVERNANCE — trust tiers + the tier-scoped rules (real console) ────── */

// A faithful slice of the Governance page: the four-tier ladder with an agent on
// it, above the tier-scoped guardrail rules (real RuleSentence format + outcome
// chips). Hover = the circuit breaker fires: the agent trips the Supervised
// "delete_record → Block" rule (it lights up) and is demoted Trusted → Supervised.
type TierId = (typeof TIERS)[number]["id"];
const TIER_DOT: Record<TierId, string> = {
  observed: "bg-pending",
  supervised: "bg-blocked",
  trusted: "bg-accent",
  principal: "bg-verified",
};
const GOV_RULES: { tier: TierId; cond: string; outcome: keyof typeof OUTCOME_META; trip?: boolean }[] = [
  { tier: "observed", cond: "irreversible action", outcome: "require_approval" },
  { tier: "supervised", cond: "amount_usd > 5000", outcome: "require_approval" },
  { tier: "supervised", cond: "delete_record", outcome: "block", trip: true },
  { tier: "trusted", cond: "amount_usd > 50000", outcome: "require_approval" },
];
const GOV_REST = 2; // billing-agent rests at Trusted
// phase 0 rest (hold) · 1 trips rule + demoted one tier (hold) → loop
const GOV_DELAYS = [1300, 2200];

function GovernanceMock({ active, reduce }: { active: boolean; reduce: boolean }) {
  const p = useSequence(active, GOV_DELAYS, reduce);
  const demoted = reduce || (active && p >= 1);
  const tier = demoted ? GOV_REST - 1 : GOV_REST; // Trusted → Supervised

  return (
    <Screen>
      <div className="flex h-full flex-col">
        {/* agent + its current tier (updates as it is demoted) */}
        <div className="flex items-center gap-1.5 border-b border-border bg-surface px-3.5 py-1.5 text-[11px]">
          <code className="font-mono text-[11.5px] text-secondary">billing-agent</code>
          <span className="ml-auto inline-flex items-center gap-1.5">
            <span className={cn("h-1.5 w-1.5 rounded-full transition-colors duration-300", TIER_DOT[TIERS[tier].id])} />
            <span className={cn("transition-colors duration-300", TIERS[tier].id === "trusted" ? "text-accent" : "text-blocked")}>
              {TIERS[tier].label}
            </span>
          </span>
        </div>

        {/* the trust ladder — each tier in its own colour; reach retracts on demotion */}
        <div className="px-4 pb-2 pt-2.5">
          <div className="relative">
            <div className="absolute left-[12.5%] right-[12.5%] top-[4px] h-px bg-border-strong" />
            <div className="relative grid grid-cols-4">
              {TIERS.map((t, i) => {
                const within = i <= tier;
                const cur = i === tier;
                return (
                  <div key={t.id} className="flex flex-col items-center gap-1.5">
                    <motion.span
                      initial={false}
                      animate={{ scale: cur && active && !reduce ? 1.25 : 1 }}
                      transition={SETTLE}
                      className={cn(
                        "h-2 w-2 rounded-full ring-2 ring-card transition-opacity duration-300",
                        t.dot,
                        within ? "opacity-100" : "opacity-25",
                      )}
                    />
                    <span
                      className={cn(
                        "text-[10px] leading-none tracking-[-0.01em] transition-colors duration-300",
                        cur ? "font-medium text-foreground" : within ? "text-muted" : "text-faint",
                      )}
                    >
                      {t.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* tier-scoped rules — crops at the bottom edge like the real list */}
        <div className="min-h-0 flex-1 border-t border-border">
          {GOV_RULES.map((r, i) => {
            const lit = !!r.trip && demoted;
            return (
              <div
                key={i}
                className={cn(
                  "flex h-[29px] items-center gap-1.5 border-b border-border px-3 transition-colors duration-300",
                  lit && "bg-tampered/[0.06]",
                )}
              >
                <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", TIER_DOT[r.tier])} />
                <code className="min-w-0 flex-1 truncate font-mono text-[12px] text-foreground">{r.cond}</code>
                <OutcomeBadge outcome={r.outcome} />
              </div>
            );
          })}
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
          <VerifiedBadge />
          <span className="text-[11.5px] text-muted">Chain intact</span>
        </motion.div>
      </div>
    </Screen>
  );
}

/* ── 4. REVERSIBILITY (hero) — a small causal graph that unwinds ──────────── */

// A compact causal graph: four nodes connected by dependency lines (a spine
// plus one branch arc, so it reads as a graph, not a list), with a clear PIVOT
// divider at the point of no return. On hover the undo cone unwinds — the
// reversible/compensable nodes above the pivot reverse one-by-one in reverse
// causal order, stopping at the pivot. That single sequence is what
// "reversibility" means, so it gets the most polish in the bento.
type RClass = "reversible" | "compensable" | "pivot";
// Each action carries the inverse warg computes for it — the heart of the
// feature. Reversible actions have an EXACT inverse (create ↔ delete);
// compensable ones undo via a forward compensating call; the pivot has none.
const REV_NODES: { action: string; cls: RClass; inverse: string | null }[] = [
  { action: "create_record", cls: "reversible", inverse: "delete_record" },
  { action: "update_record", cls: "reversible", inverse: "restore_record" },
  { action: "send_email", cls: "compensable", inverse: "send_correction" },
  { action: "place_order", cls: "pivot", inverse: null },
];
const REV_PIVOT = 3;
// The undo runs in REVERSE causal order (leaf → root), stopping at the pivot:
//   phase 1  causal cone computes (dependents 0–2 highlight)
//   phase 2  send_email's inverse runs · 3 update_record · 4 create_record
//   phase 5  "Reversed cleanly" lands → hold → loop
const REV_UNDO_STEP: Record<number, number> = { 2: 2, 1: 3, 0: 4 };
const REV_DELAYS = [1000, 560, 230, 230, 230, 2200];

const CLS_TEXT: Record<RClass, string> = {
  reversible: "text-verified",
  compensable: "text-accent",
  pivot: "text-pending",
};

const ROW_H = 64;
const DOT_Y = 22; // dot aligns with the action line (line 1) of each row

function ReversibilityMock({ active, reduce }: { active: boolean; reduce: boolean }) {
  const p = useSequence(active, REV_DELAYS, reduce);
  const undone = (i: number) => i !== REV_PIVOT && (reduce || (active && p >= REV_UNDO_STEP[i]!));
  // a dependent node is "in the cone" once it is computed and until it reverses
  const inCone = (i: number) => i !== REV_PIVOT && active && !reduce && p >= 1 && p < 5 && !undone(i);
  const cleanly = reduce || (active && !reduce && p >= 5);

  const yDot = (i: number) => i * ROW_H + DOT_Y;
  const height = REV_NODES.length * ROW_H;

  return (
    <Screen>
      <div className="flex h-full flex-col">
        <div className="border-b border-border bg-surface px-3.5 py-1.5 text-[11px] font-medium uppercase tracking-[0.04em] text-faint">
          Causal graph · session
        </div>

        {/* graph, vertically centred so the cell breathes */}
        <div className="flex min-h-0 flex-1 items-center overflow-hidden">
          <div className="relative w-full pl-11 pr-4">
            {/* one continuous 1.5px spine + a dependency arc; dots ride the axis */}
            <svg
              width={28}
              height={height}
              className="absolute left-3 top-0"
              aria-hidden
              style={{ overflow: "visible" }}
            >
              <line
                x1={14}
                y1={yDot(0)}
                x2={14}
                y2={yDot(REV_PIVOT)}
                className="text-border-strong"
                stroke="currentColor"
                strokeWidth={1.5}
              />
              {/* branch: send_email also depends on create_record */}
              <path
                d={`M 14 ${yDot(2)} C -8 ${yDot(2)}, -8 ${yDot(0)}, 14 ${yDot(0)}`}
                className="text-border-strong"
                stroke="currentColor"
                strokeWidth={1.25}
                fill="none"
                opacity={0.6}
              />
              {REV_NODES.map((n, i) => (
                <g key={n.action}>
                  {/* card-coloured ring masks the spine so the dot sits on the line */}
                  <circle cx={14} cy={yDot(i)} r={6} className="text-card" fill="currentColor" />
                  <circle
                    cx={14}
                    cy={yDot(i)}
                    r={4}
                    fill="currentColor"
                    className={cn(
                      "transition-colors duration-300",
                      undone(i) ? "text-border-strong" : CLS_TEXT[n.cls],
                    )}
                  />
                </g>
              ))}
            </svg>

            <ol className="relative">
              {REV_NODES.map((n, i) => {
                const isUndone = undone(i);
                const cone = inCone(i);
                return (
                  <li key={n.action} className="relative" style={{ height: ROW_H }}>
                    {i === REV_PIVOT && (
                      <span className="pointer-events-none absolute left-0 right-0 top-0 flex -translate-y-[2px] items-center gap-2">
                        <span className="shrink-0 text-[10px] font-medium uppercase tracking-[0.04em] text-pending">
                          pivot · point of no return
                        </span>
                        <span className="h-px flex-1 bg-pending/40" />
                      </span>
                    )}
                    <div
                      className={cn(
                        "flex h-full flex-col justify-center gap-1 rounded-lg px-1.5 transition-colors duration-300",
                        cone && "bg-accent/[0.07]",
                      )}
                    >
                      {/* line 1 — the action + its classification */}
                      <div className="flex items-center gap-2.5">
                        <RevBadge kind={n.cls} />
                        <code
                          className={cn(
                            "relative font-mono text-[13px] tabular-nums transition-colors duration-300",
                            isUndone ? "text-faint" : "text-foreground",
                          )}
                        >
                          {n.action}
                          <motion.span
                            initial={false}
                            animate={{ scaleX: isUndone ? 1 : 0 }}
                            style={{ originX: 0 }}
                            transition={{ duration: 0.34, ease: EXPO }}
                            className="pointer-events-none absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-faint/70"
                          />
                        </code>
                      </div>

                      {/* line 2 — the inverse warg found, and that it ran on undo */}
                      <div className="flex items-center gap-1.5 pl-0.5">
                        {n.inverse ? (
                          <>
                            <ArrowArcLeft
                              size={12}
                              weight="bold"
                              className={cn(
                                "shrink-0 transition-colors duration-300",
                                isUndone ? "text-accent" : "text-faint",
                              )}
                            />
                            <code
                              className={cn(
                                "font-mono text-[12px] transition-colors duration-300",
                                isUndone ? "text-accent" : "text-muted",
                              )}
                            >
                              {n.inverse}
                            </code>
                            <motion.span
                              initial={false}
                              animate={{ opacity: isUndone ? 1 : 0, x: isUndone || reduce ? 0 : -3 }}
                              transition={{ duration: 0.24, ease: EXPO }}
                              className="text-[10px] font-medium uppercase tracking-[0.04em] text-accent"
                            >
                              ran
                            </motion.span>
                          </>
                        ) : (
                          <span className="text-[11.5px] text-faint">committed · no inverse</span>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>

        <div className="flex h-9 shrink-0 items-center gap-2 border-t border-border bg-surface px-3.5">
          <span className="font-mono text-[13px] tabular-nums text-foreground">67%</span>
          <span className="text-[11px] text-muted">reversible</span>
          <span className="relative ml-auto flex h-4 items-center">
            <motion.span
              initial={false}
              animate={{ opacity: cleanly ? 0 : 1 }}
              transition={{ duration: 0.2 }}
              className="text-[11px] text-faint"
            >
              undo in reverse order
            </motion.span>
            <motion.span
              initial={false}
              animate={{ opacity: cleanly ? 1 : 0 }}
              transition={{ duration: 0.24, ease: EXPO }}
              className="absolute right-0 inline-flex items-center gap-1 whitespace-nowrap font-medium text-verified"
            >
              <span className="text-[11px]">↩ Reversed cleanly</span>
            </motion.span>
          </span>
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
    area: "min-h-[300px] md:col-span-2 lg:col-start-1 lg:col-end-8 lg:row-start-1 lg:min-h-0",
  },
  {
    id: "reversibility",
    Icon: ArrowCounterClockwise,
    title: "Reversibility",
    desc: "Map and undo what an agent has done.",
    Mock: ReversibilityMock,
    area: "min-h-[460px] md:col-span-2 md:min-h-[380px] lg:col-start-8 lg:col-end-13 lg:row-start-1 lg:row-end-3 lg:min-h-0",
  },
  {
    id: "governance",
    Icon: ShieldCheck,
    title: "Governance",
    desc: "Policies, trust tiers, and human approvals.",
    Mock: GovernanceMock,
    area: "min-h-[290px] md:col-span-1 lg:col-start-1 lg:col-end-5 lg:row-start-2 lg:min-h-0",
  },
  {
    id: "integrity",
    Icon: SealCheck,
    title: "Integrity",
    desc: "Per-session hash chain. Proof nothing was altered.",
    Mock: IntegrityMock,
    area: "min-h-[290px] md:col-span-1 lg:col-start-5 lg:col-end-8 lg:row-start-2 lg:min-h-0",
  },
];

export function BentoSection() {
  const reduce = useReducedMotion();
  const coarse = useCoarsePointer();

  const container: Variants = {
    hidden: {},
    show: { transition: { staggerChildren: 0.1, delayChildren: 0.04 } },
  };
  const cell: Variants = {
    hidden: reduce ? { opacity: 0 } : { opacity: 0, y: 12 },
    show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EXPO } },
  };

  return (
    <section className="px-5 py-14 sm:py-20">
      <div className="mx-auto max-w-5xl">
        <header className="mx-auto mb-8 max-w-2xl text-center sm:mb-10">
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
          className="grid grid-cols-1 gap-px overflow-hidden rounded-2xl border border-border bg-border md:grid-cols-2 lg:grid-cols-12 lg:grid-rows-[236px_280px]"
        >
          {CELLS.map((c) => (
            <BentoCell key={c.id} def={c} variant={cell} reduce={!!reduce} coarse={coarse} />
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
}: {
  def: CellDef;
  variant: Variants;
  reduce: boolean;
  coarse: boolean;
}) {
  const { Icon, title, desc, Mock, area } = def;
  const [hovered, setHovered] = useState(false);
  const [inView, setInView] = useState(false);
  const ref = useRef<HTMLAnchorElement | null>(null);
  const href = PRODUCT_HREF[title] ?? "#";

  // On touch (no hover), auto-play the demo while the cell is on screen.
  useEffect(() => {
    if (!coarse) return;
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), {
      threshold: 0.55,
    });
    io.observe(el);
    return () => io.disconnect();
  }, [coarse]);

  const active = hovered || (coarse && inView);
  const showArrow = active || coarse; // affordance stays visible on touch

  return (
    <motion.a
      ref={ref}
      href={href}
      aria-label={`${title} — ${desc}`}
      variants={variant}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
      className={`group relative flex cursor-pointer flex-col overflow-hidden bg-card p-4 outline-none focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-accent/50 md:p-5 lg:p-6 ${area}`}
    >
      <div className="flex items-start gap-3">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-border bg-inset text-accent">
          <Icon size={16} />
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-1 text-[15px] font-medium leading-tight tracking-[-0.01em] text-foreground">
            {title}
            <motion.span
              aria-hidden
              initial={false}
              animate={{ opacity: showArrow ? 1 : 0, x: showArrow && !reduce ? 0 : -4 }}
              transition={{ duration: 0.2, ease: EXPO }}
              className="text-accent"
            >
              <ArrowUpRight size={15} weight="bold" />
            </motion.span>
          </div>
          <div className="mt-0.5 text-[13px] leading-snug text-muted">{desc}</div>
        </div>
      </div>
      <Mock active={active} reduce={reduce} />
    </motion.a>
  );
}

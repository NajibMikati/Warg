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

/* ── 2. GOVERNANCE — graduated trust: an agent earns its way up the tiers ──── */

// warg's differentiated concept: agents operate at a trust tier and earn their
// way up. The cell leads with the four-tier ladder (an agent sitting at one
// tier) and shows ONE plain-language rule below. Hover promotes the agent one
// tier up the ladder — the single, calm "graduated trust" beat.
const TIERS = ["Observed", "Supervised", "Trusted", "Principal"];
const GOV_REST_TIER = 1; // billing-agent rests at "Supervised"
// phase 0 at rest tier (hold) · 1 promoted +1 tier (hold) → loop
const GOV_DELAYS = [1100, 1900];

function GovernanceMock({ active, reduce }: { active: boolean; reduce: boolean }) {
  const p = useSequence(active, GOV_DELAYS, reduce);
  // At rest: Supervised. Reduced-motion shows the resolved (promoted) tier.
  const tier = reduce ? GOV_REST_TIER + 1 : active && p >= 1 ? GOV_REST_TIER + 1 : GOV_REST_TIER;

  return (
    <Screen>
      <div className="flex h-full flex-col justify-center gap-5 px-4">
        {/* The four-tier ladder. The "earned" portion of the rail fills indigo to
            the agent's current tier (scaleX), and the agent token slides (x). */}
        <div>
          <div className="relative">
            <div className="absolute left-0 right-0 top-[5px] h-px bg-border-strong" />
            <motion.div
              aria-hidden
              initial={false}
              animate={{ scaleX: tier / (TIERS.length - 1) }}
              transition={{ duration: 0.42, ease: EXPO }}
              className="absolute left-0 top-[5px] h-px w-full origin-left bg-accent"
            />
            <div className="relative grid grid-cols-4">
              {TIERS.map((t, i) => {
                const earned = i <= tier;
                return (
                  <div key={t} className="flex flex-col items-center gap-1.5">
                    <span
                      className={`h-[11px] w-[11px] rounded-full border-2 transition-colors duration-300 ${
                        earned ? "border-accent bg-accent" : "border-border-strong bg-card"
                      }`}
                    />
                    <span
                      className={`text-[10px] tracking-[-0.01em] transition-colors duration-300 ${
                        i === tier ? "font-medium text-foreground" : earned ? "text-muted" : "text-faint"
                      }`}
                    >
                      {t}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* the agent token slides under its current tier */}
          <div className="relative mt-2 h-6">
            <motion.div
              initial={false}
              animate={{ x: `${tier * 100}%` }}
              transition={SETTLE}
              className="absolute left-0 flex w-1/4 justify-center"
            >
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-accent/30 bg-accent/10 px-2 py-0.5 text-[10px] font-medium text-accent">
                <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                billing-agent
              </span>
            </motion.div>
          </div>
        </div>

        {/* one plain-language rule — fully readable at rest, no dense table */}
        <div className="flex items-center gap-2 rounded-lg border border-border bg-surface/60 px-3 py-2">
          <span className="min-w-0 flex-1 text-[11.5px] leading-snug text-secondary">
            When <code className="font-mono text-foreground">amount_usd &gt; 5000</code> →
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-pending/30 bg-pending/10 px-1.5 py-0.5 text-[10px] font-medium text-pending">
            <span className="h-1.5 w-1.5 rounded-full bg-pending" />
            Require approval
          </span>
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

/* ── 4. REVERSIBILITY (hero) — a small causal graph that unwinds ──────────── */

// A compact causal graph: four nodes connected by dependency lines (a spine
// plus one branch arc, so it reads as a graph, not a list), with a clear PIVOT
// divider at the point of no return. On hover the undo cone unwinds — the
// reversible/compensable nodes above the pivot reverse one-by-one in reverse
// causal order, stopping at the pivot. That single sequence is what
// "reversibility" means, so it gets the most polish in the bento.
type RClass = "reversible" | "compensable" | "pivot";
const REV_NODES: { action: string; cls: RClass }[] = [
  { action: "create_record", cls: "reversible" },
  { action: "update_record", cls: "reversible" },
  { action: "send_email", cls: "compensable" },
  { action: "place_order", cls: "pivot" },
];
const REV_PIVOT = 3;
// undo cone unwinds leaf→root: send_email (phase 1) → update (2) → create (3)
const REV_UNDO_STEP: Record<number, number> = { 2: 1, 1: 2, 0: 3 };
// phase 0 mapped (hold) · 1·2·3 undo in reverse, then hold → loop
const REV_DELAYS = [800, 250, 250, 2400];

const CLS: Record<RClass, { label: string; dot: string; text: string }> = {
  reversible: { label: "Reversible", dot: "bg-verified", text: "text-verified" },
  compensable: { label: "Compensable", dot: "bg-accent", text: "text-accent" },
  pivot: { label: "Pivot", dot: "bg-pending", text: "text-pending" },
};

const ROW_H = 64;

function ReversibilityMock({ active, reduce }: { active: boolean; reduce: boolean }) {
  const p = useSequence(active, REV_DELAYS, reduce);
  const undone = (i: number) =>
    i !== REV_PIVOT && (reduce || (active && p >= REV_UNDO_STEP[i]!));
  const undoing = (i: number) =>
    i !== REV_PIVOT && active && !reduce && p === REV_UNDO_STEP[i];

  const yMid = (i: number) => i * ROW_H + ROW_H / 2;
  const height = REV_NODES.length * ROW_H;

  return (
    <Screen>
      <div className="flex h-full flex-col">
        <div className="border-b border-border bg-surface px-3.5 py-1.5 text-[9px] font-medium uppercase tracking-wider text-faint">
          Causal graph · session
        </div>

        {/* graph, vertically centred so the cell breathes */}
        <div className="flex min-h-0 flex-1 items-center overflow-hidden">
          <div className="relative w-full pl-11 pr-4">
            {/* dependency lines + nodes share one SVG so they stay aligned */}
            <svg
              width={28}
              height={height}
              className="absolute left-3 top-0"
              aria-hidden
              style={{ overflow: "visible" }}
            >
              <g className="text-border-strong" stroke="currentColor" fill="none">
                <line x1={14} y1={yMid(0)} x2={14} y2={yMid(2)} strokeWidth={1.5} />
                <line x1={14} y1={yMid(2)} x2={14} y2={yMid(REV_PIVOT)} strokeWidth={1.5} strokeDasharray="2 3" />
                {/* branch: send_email also depends on create_record */}
                <path
                  d={`M 14 ${yMid(2)} C -8 ${yMid(2)}, -8 ${yMid(0)}, 14 ${yMid(0)}`}
                  strokeWidth={1.25}
                  opacity={0.55}
                />
              </g>
              {REV_NODES.map((n, i) => (
                <circle
                  key={n.action}
                  cx={14}
                  cy={yMid(i)}
                  r={4.5}
                  fill="currentColor"
                  className={`transition-colors duration-300 ${undone(i) ? "text-border-strong" : CLS[n.cls].text}`}
                />
              ))}
            </svg>

            <ol className="relative">
              {REV_NODES.map((n, i) => {
                const isUndone = undone(i);
                const isUndoing = undoing(i);
                return (
                  <li key={n.action} className="relative flex items-center" style={{ height: ROW_H }}>
                    {i === REV_PIVOT && (
                      <span className="pointer-events-none absolute left-0 right-0 top-0 flex -translate-y-1/2 items-center gap-2">
                        <span className="shrink-0 text-[8.5px] font-semibold uppercase tracking-wider text-pending">
                          pivot · point of no return
                        </span>
                        <span className="h-px flex-1 bg-pending/40" />
                      </span>
                    )}
                    <div
                      className={`flex w-full items-center gap-2.5 rounded-lg py-1.5 pl-1.5 pr-2 transition-colors duration-300 ${
                        isUndoing ? "bg-accent/[0.07]" : ""
                      }`}
                    >
                      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-border bg-surface px-2 py-0.5 text-[10px] font-medium text-muted">
                        <span className={`h-1.5 w-1.5 rounded-full ${CLS[n.cls].dot}`} />
                        {CLS[n.cls].label}
                      </span>
                      <code
                        className={`relative font-mono text-[12.5px] transition-colors duration-300 ${
                          isUndone ? "text-faint" : "text-foreground"
                        }`}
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
                      <motion.span
                        initial={false}
                        animate={{ opacity: isUndone ? 1 : 0, x: isUndone || reduce ? 0 : -3 }}
                        transition={{ duration: 0.24, ease: EXPO }}
                        className="ml-auto inline-flex shrink-0 items-center gap-1 text-[10px] font-medium text-accent"
                      >
                        <ArrowArcLeft size={11} weight="bold" /> reversed
                      </motion.span>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 border-t border-border bg-surface px-3.5 py-2">
          <span className="font-mono text-[11.5px] font-medium tabular-nums text-foreground">67%</span>
          <span className="text-[11px] text-muted">reversible</span>
          <span className="ml-auto text-[10px] text-faint">undo in reverse order</span>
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
          className="grid grid-cols-1 gap-px overflow-hidden rounded-2xl border border-border bg-border md:grid-cols-2 lg:grid-cols-12 lg:grid-rows-[236px_236px]"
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
              animate={{ opacity: showArrow ? 1 : 0, x: showArrow && !reduce ? 0 : -4 }}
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

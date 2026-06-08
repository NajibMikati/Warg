"use client";

/*
 * Landing SECTION 2 — capability bento grid.
 *
 * The cards are NOT clickable. The ONLY hover effect is that the card's CONTENT
 * performs a small, choreographed live demo of the real feature — the card frame
 * itself never moves, scales, or lifts. Each demo is built from authentic console
 * pieces (event feed, trust-tier rule, causal/reversal graph, hash chain).
 *
 * Identity: light, indigo #5B5BD6, Inter, weight restraint (500 only on titles,
 * never bold). Depth comes from the 1px shared-border table, not elevation.
 *
 * Motion (Emil, applied rigorously):
 *   · STAGING — each demo is a beat-by-beat sequence (action → evaluate → resolve),
 *     never everything at once. A small phase machine drives the beats.
 *   · EASING — entrances on ease-out-expo (0.16,1,0.3,1); stamps/settles on a
 *     restrained ease-out-back (0.34,1.56,0.64,1). Never ease-in.
 *   · TIMING — ~300–500ms per element, the full story reads in ~1–1.5s.
 *   · LOOPING — the sequence loops gently while hovered; phases animate via
 *     `animate` props so transitions retarget smoothly (no hard keyframe restart).
 *   · RESET — on leave, demos ease back to a calm resolved resting state.
 *   · RESTRAINT — only the elements that tell the story move; transform/opacity
 *     only (GPU), nothing reflows (every element keeps its slot, opacity-gated).
 *   · prefers-reduced-motion — render the resolved result, statically.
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
  ShieldWarning,
  type Icon as PhosphorIcon,
} from "@phosphor-icons/react";

const EXPO = [0.16, 1, 0.3, 1] as const;
const SETTLE = [0.34, 1.56, 0.64, 1] as const;

/* ── Phase machine ───────────────────────────────────────────────────────────
 * Advances 0 → durations.length-1 then loops, while `active`. Each entry is how
 * long that phase holds before the next beat. When inactive (or reduced motion),
 * it parks on `rest` so the card shows a calm, resolved snapshot. Cleanup-safe. */
function usePhase(
  active: boolean,
  durations: readonly number[],
  rest: number,
  reduce: boolean,
): number {
  const [phase, setPhase] = useState(rest);
  useEffect(() => {
    if (reduce || !active) {
      setPhase(rest);
      return;
    }
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = (current: number) => {
      timer = setTimeout(() => {
        if (cancelled) return;
        const next = current + 1 >= durations.length ? 0 : current + 1;
        setPhase(next);
        schedule(next);
      }, durations[current]);
    };
    setPhase(0);
    schedule(0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [active, reduce, rest, durations]);
  return phase;
}

/* ── Authentic console chips (mirror components/badges.tsx + governance) ────── */

function StatusChip({ status }: { status: "completed" | "blocked" }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-border bg-surface px-1.5 py-0.5 text-[11px] font-medium capitalize text-muted">
      <span
        className={`h-1.5 w-1.5 rounded-full ${status === "blocked" ? "bg-blocked" : "bg-verified"}`}
      />
      {status}
    </span>
  );
}

function VerifiedChip() {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-verified/30 bg-verified/10 px-1.5 py-0.5 text-[11px] font-semibold text-verified">
      <Check size={12} weight="bold" /> Verified
    </span>
  );
}

function TamperedChip() {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-tampered/40 bg-tampered/10 px-1.5 py-0.5 text-[11px] font-semibold text-tampered">
      <ShieldWarning size={12} weight="fill" /> Tampered
    </span>
  );
}

function Mono({ children }: { children: React.ReactNode }) {
  return (
    <code className="rounded bg-foreground/[0.06] px-1 py-px font-mono text-[12px] text-foreground">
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
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-border bg-surface px-1.5 py-0.5 text-[11px] font-medium text-muted">
      <span className={`h-1.5 w-1.5 rounded-full ${REV_DOT[kind]}`} />
      {kind}
    </span>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * MONITOR — a live, tamper-evident feed.
 * On hover a new event streams in at the top while existing rows ease down to
 * make room (Framer `layout` + popLayout), then a "Verified" badge stamps in
 * with a restrained settle. Loops every ~1.9s; the oldest row fades out the
 * bottom. At rest: three calm, verified rows.
 * ════════════════════════════════════════════════════════════════════════════ */

type FeedRow = {
  id: string;
  time: string;
  agent: string;
  summary: string;
  status: "completed" | "blocked";
  fresh?: boolean;
};

const MONITOR_REST: FeedRow[] = [
  { id: "r1", time: "14:32:07", agent: "data-sync-agent", summary: "create_record(table=customers)", status: "completed" },
  { id: "r2", time: "14:31:58", agent: "support-bot", summary: "send_email(to=customer)", status: "completed" },
  { id: "r3", time: "14:31:40", agent: "ops-agent", summary: "update_record(id=ord_77c1)", status: "completed" },
];
const MONITOR_STREAM: Omit<FeedRow, "id">[] = [
  { time: "14:32:19", agent: "data-sync-agent", summary: "create_record(table=orders)", status: "completed" },
  { time: "14:32:26", agent: "billing-agent", summary: "issue_refund(amount=$4,200)", status: "blocked" },
  { time: "14:32:33", agent: "crawler-agent", summary: "fetch_url(api.stripe.com)", status: "completed" },
  { time: "14:32:41", agent: "support-bot", summary: "send_email(to=lead)", status: "completed" },
];

function MonitorDemo({ active, reduce }: { active: boolean; reduce: boolean }) {
  const [rows, setRows] = useState<FeedRow[]>(MONITOR_REST);
  const cursor = useRef(0);

  useEffect(() => {
    if (reduce || !active) return;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const next = MONITOR_STREAM[cursor.current % MONITOR_STREAM.length];
      cursor.current += 1;
      setRows((prev) =>
        [{ ...next, id: `s${cursor.current}`, fresh: true }, ...prev].slice(0, 3),
      );
      timer = setTimeout(tick, 1900);
    };
    timer = setTimeout(tick, 650);
    return () => clearTimeout(timer);
  }, [active, reduce]);

  return (
    <div className="relative h-[120px] overflow-hidden rounded-lg border border-border bg-background">
      <AnimatePresence initial={false} mode="popLayout">
        {rows.map((e) => (
          <motion.div
            key={e.id}
            layout
            initial={e.fresh ? { opacity: 0, y: -12 } : false}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.42, ease: EXPO }}
            className="flex h-10 items-center gap-3 border-b border-border px-3 last:border-b-0"
          >
            <span className="shrink-0 font-mono text-[11px] tabular-nums text-faint">{e.time}</span>
            <span className="hidden w-[104px] shrink-0 truncate font-mono text-[11px] text-secondary sm:block">
              {e.agent}
            </span>
            <span className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-muted">
              {e.summary}
            </span>
            {e.status === "blocked" ? (
              <StatusChip status="blocked" />
            ) : (
              <motion.span
                initial={e.fresh ? { scale: 0.6, opacity: 0 } : false}
                animate={{ scale: 1, opacity: 1 }}
                transition={e.fresh ? { delay: 0.3, duration: 0.45, ease: SETTLE } : undefined}
              >
                <VerifiedChip />
              </motion.span>
            )}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * GOVERNANCE — interception, beat by beat.
 * 0 clear → 1 an action arrives → 2 the rule highlights as it matches →
 * 3 the "Require approval" outcome illuminates → 4 the action is held.
 * At rest: the resolved held state.
 * ════════════════════════════════════════════════════════════════════════════ */

const GOV_DUR = [500, 700, 600, 650, 1700] as const;

function GovernanceDemo({ active, reduce }: { active: boolean; reduce: boolean }) {
  const p = usePhase(active, GOV_DUR, GOV_DUR.length - 1, reduce);
  const arrived = p >= 1;
  const evaluating = p >= 2;
  const matched = p >= 3;
  const held = p >= 4;

  return (
    <div className="space-y-2.5">
      {/* incoming action under evaluation */}
      <motion.div
        initial={false}
        animate={{ opacity: arrived ? 1 : 0, y: arrived ? 0 : -8 }}
        transition={{ duration: 0.4, ease: EXPO }}
        className="flex items-center gap-2.5 rounded-lg border border-border bg-background px-3 py-2"
      >
        <span
          className={`h-1.5 w-1.5 shrink-0 rounded-full transition-colors duration-300 ease-out ${
            held ? "bg-blocked" : evaluating ? "bg-accent" : "bg-faint"
          }`}
        />
        <code className="font-mono text-[12px] text-foreground">issue_refund</code>
        <span className="font-mono text-[12px] text-muted">$4,200</span>
        <span
          className={`ml-auto shrink-0 text-[11px] font-medium transition-colors duration-300 ease-out ${
            held ? "text-blocked" : evaluating ? "text-accent" : "text-muted"
          }`}
        >
          {held ? "held for approval" : evaluating ? "evaluating…" : "incoming"}
        </span>
      </motion.div>

      {/* the rule it evaluates against — highlights on match */}
      <div
        className={`rounded-lg border px-3 py-2.5 transition-colors duration-300 ease-out ${
          evaluating ? "border-accent/30 bg-accent/[0.06]" : "border-border bg-transparent"
        }`}
      >
        <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12.5px] leading-relaxed text-foreground">
          <span className="text-muted">When</span>
          <Mono>amount_usd</Mono>
          <Mono>&gt; 1000</Mono>
          <span className="text-muted">on</span>
          <Mono>issue_refund</Mono>
          <span className="text-faint">→</span>
          <motion.span
            initial={false}
            animate={{ opacity: matched ? 1 : 0.4, scale: matched ? 1 : 0.96 }}
            transition={{ duration: 0.4, ease: SETTLE }}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-pending/30 bg-pending/10 px-2 py-0.5 text-[11px] font-medium text-pending"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-pending" />
            Require approval
          </motion.span>
        </span>
      </div>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * REVERSIBILITY (hero — the signature) — the reversal executes step by step.
 * 0 rest → 1 target highlights (create_record) → 2 the create→delete arrow draws
 * → 3 the diff resolves (− create_record strikes through) → 4 (+ delete_record
 * appears) → 5 the causal cone undoes in reverse order (place_order) →
 * 6 (create_record) + a "Reversed" stamp lands. At rest: fully reversed.
 * ════════════════════════════════════════════════════════════════════════════ */

const REV_NODES = [
  { label: "search(customers)", kind: "Idempotent" as const },
  { label: "create_record(rec_8f2a)", kind: "Reversible" as const },
  { label: "place_order(ord_77c1)", kind: "Pivot" as const },
];
const REV_DUR = [550, 600, 600, 650, 700, 420, 1700] as const;

function ReversibilityDemo({ active, reduce }: { active: boolean; reduce: boolean }) {
  const p = usePhase(active, REV_DUR, REV_DUR.length - 1, reduce);
  const arrowDrawn = p >= 2;
  const minusShown = p >= 3;
  const plusShown = p >= 4;
  const reversed = p >= 6;

  const undone = (i: number) => (i === 2 && p >= 5) || (i === 1 && p >= 6);
  const target = (i: number) => i === 1 && p >= 1 && p <= 4;

  return (
    <div className="space-y-3">
      {/* causal list — the cone undoes bottom-up */}
      <ol className="overflow-hidden rounded-lg border border-border bg-background">
        {REV_NODES.map((s, i) => (
          <li
            key={s.label}
            className="relative flex items-center gap-2.5 border-b border-border px-3 py-2 last:border-b-0"
          >
            <span className="w-3 shrink-0 text-right font-mono text-[11px] tabular-nums text-faint">
              {i + 1}
            </span>
            <RevChip kind={s.kind} />
            <span className="relative min-w-0 flex-1">
              <motion.code
                initial={false}
                animate={{ opacity: undone(i) ? 0.4 : 1 }}
                transition={{ duration: 0.3, ease: "easeOut" }}
                className="block truncate font-mono text-[12px] text-foreground"
              >
                {s.label}
              </motion.code>
              {/* strike-through draws left → right when the node is undone */}
              <motion.span
                initial={false}
                animate={{ scaleX: undone(i) ? 1 : 0 }}
                transition={{ duration: 0.34, ease: EXPO }}
                style={{ originX: 0 }}
                className="pointer-events-none absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-tampered/70"
              />
            </span>
            {/* target ring while this node is being reversed */}
            <motion.span
              initial={false}
              animate={{ opacity: target(i) ? 1 : 0, scale: target(i) ? 1 : 0.8 }}
              transition={{ duration: 0.35, ease: SETTLE }}
              className="shrink-0 text-accent"
            >
              <ArrowCounterClockwise size={13} weight="bold" />
            </motion.span>
          </li>
        ))}
      </ol>

      {/* reversal — the create_record → delete_record arrow draws in */}
      <div className="flex items-center gap-2.5 rounded-lg border border-border bg-background px-3 py-2.5">
        <code className="shrink-0 font-mono text-[12px] text-muted">create_record</code>
        <span className="relative h-4 flex-1">
          <motion.span
            initial={false}
            animate={{ scaleX: arrowDrawn ? 1 : 0 }}
            transition={{ duration: 0.4, ease: EXPO }}
            style={{ originX: 0 }}
            className="absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-accent/60"
          />
          <motion.span
            initial={false}
            animate={{ opacity: arrowDrawn ? 1 : 0, x: arrowDrawn ? 0 : -4 }}
            transition={{ duration: 0.3, ease: EXPO, delay: arrowDrawn ? 0.32 : 0 }}
            className="absolute right-0 top-1/2 -translate-y-1/2 text-accent"
          >
            <ArrowRight size={13} weight="bold" />
          </motion.span>
        </span>
        <motion.code
          initial={false}
          animate={{ opacity: arrowDrawn ? 1 : 0, x: arrowDrawn ? 0 : -6 }}
          transition={{ duration: 0.34, ease: EXPO, delay: arrowDrawn ? 0.34 : 0 }}
          className="shrink-0 truncate font-mono text-[12px] text-foreground"
        >
          delete_record(rec_8f2a)
        </motion.code>
      </div>

      {/* diff resolves */}
      <div className="overflow-hidden rounded-lg border border-border bg-background font-mono text-[12px]">
        <div className="relative flex items-center gap-2 border-b border-border px-3 py-1.5">
          <span className="text-faint">−</span>
          <span className="relative">
            <motion.span
              initial={false}
              animate={{ opacity: minusShown ? 1 : 0 }}
              transition={{ duration: 0.3, ease: EXPO }}
              className="text-tampered"
            >
              create_record(id=rec_8f2a, table=customers)
            </motion.span>
            <motion.span
              initial={false}
              animate={{ scaleX: minusShown ? 1 : 0 }}
              transition={{ duration: 0.36, ease: EXPO, delay: minusShown ? 0.18 : 0 }}
              style={{ originX: 0 }}
              className="pointer-events-none absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-tampered/70"
            />
          </span>
        </div>
        <motion.div
          initial={false}
          animate={{ opacity: plusShown ? 1 : 0, y: plusShown ? 0 : 4 }}
          transition={{ duration: 0.34, ease: EXPO }}
          className="flex items-center gap-2 px-3 py-1.5 text-verified"
        >
          <span className="text-faint">+</span>
          <span>delete_record(id=rec_8f2a)</span>
        </motion.div>
      </div>

      {/* resolved stamp */}
      <div className="flex h-5 items-center">
        <motion.span
          initial={false}
          animate={{ opacity: reversed ? 1 : 0, scale: reversed ? 1 : 0.7 }}
          transition={{ duration: 0.45, ease: SETTLE }}
          className="inline-flex items-center gap-1.5 rounded-md border border-accent/30 bg-accent/10 px-2 py-0.5 text-[11px] font-medium text-accent"
        >
          <ArrowCounterClockwise size={12} weight="bold" /> Reversed cleanly
        </motion.span>
      </div>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * INTEGRITY — the hash chain links in sequence.
 * 0 clear → 1 prev node → 2 connector draws + this node → 3 connector + next
 * node → 4 "Verified — chain intact" stamps → 5 a byte alters, badge flips to
 * Tampered → 6 re-verify resolves back to Verified. At rest: verified chain.
 * ════════════════════════════════════════════════════════════════════════════ */

const INT_DUR = [450, 450, 560, 560, 1200, 950, 1400] as const;

function IntegrityNode({
  tag,
  shown,
  connectorDrawn,
  last,
  dotClass,
  children,
}: {
  tag: string;
  shown: boolean;
  connectorDrawn?: boolean;
  last?: boolean;
  dotClass: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex gap-3">
      <div className="flex flex-col items-center">
        <motion.span
          initial={false}
          animate={{ scale: shown ? 1 : 0.4, opacity: shown ? 1 : 0 }}
          transition={{ duration: 0.4, ease: SETTLE }}
          className={`mt-1 h-3 w-3 shrink-0 rounded-full border-2 transition-colors duration-200 ease-out ${dotClass}`}
        />
        {!last && (
          <span className="relative mt-0.5 w-px flex-1">
            <span className="absolute inset-0 bg-border" />
            <motion.span
              initial={false}
              animate={{ scaleY: connectorDrawn ? 1 : 0 }}
              transition={{ duration: 0.34, ease: EXPO }}
              style={{ originY: 0 }}
              className="absolute inset-0 bg-border-strong"
            />
          </span>
        )}
      </div>
      <motion.div
        initial={false}
        animate={{ opacity: shown ? 1 : 0, y: shown ? 0 : 4 }}
        transition={{ duration: 0.34, ease: EXPO }}
        className={`min-w-0 ${last ? "pb-0" : "pb-4"}`}
      >
        <div className="text-[10px] font-medium uppercase tracking-wider text-faint">{tag}</div>
        <div className="mt-0.5 break-all font-mono text-[11.5px] text-foreground">{children}</div>
      </motion.div>
    </div>
  );
}

function IntegrityDemo({ active, reduce }: { active: boolean; reduce: boolean }) {
  const p = usePhase(active, INT_DUR, 4, reduce);
  const tampered = p === 5;
  const verifiedShown = p >= 4;

  return (
    <div className="space-y-3">
      <div className="rounded-lg border border-border bg-background p-3.5">
        <IntegrityNode tag="previous" shown={p >= 1} connectorDrawn={p >= 2} dotClass="border-border-strong bg-card">
          a3f8c2e9b1d4…
        </IntegrityNode>
        <IntegrityNode
          tag="this event"
          shown={p >= 2}
          connectorDrawn={p >= 3}
          dotClass={tampered ? "border-tampered bg-tampered" : "border-verified bg-verified"}
        >
          <span className="text-foreground">7b2e</span>
          <span
            className={`transition-colors duration-200 ease-out ${
              tampered ? "text-tampered" : "text-foreground"
            }`}
          >
            {tampered ? "ff" : "91"}
          </span>
          <span className="text-foreground">f0c6a8…</span>
        </IntegrityNode>
        <IntegrityNode tag="next event" shown={p >= 3} last dotClass="border-verified bg-verified">
          d514c0a7e2b9…
        </IntegrityNode>
      </div>

      <div className="flex h-5 items-center gap-2">
        <AnimatePresence mode="wait" initial={false}>
          {verifiedShown && (
            <motion.span
              key={tampered ? "tampered" : "verified"}
              initial={{ opacity: 0, scale: 0.7, filter: "blur(3px)" }}
              animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
              exit={{ opacity: 0, filter: "blur(3px)" }}
              transition={{ duration: 0.3, ease: SETTLE }}
            >
              {tampered ? <TamperedChip /> : <VerifiedChip />}
            </motion.span>
          )}
        </AnimatePresence>
        <span
          className={`text-[12px] transition-[opacity,color] duration-300 ease-out ${
            verifiedShown ? "opacity-100" : "opacity-0"
          } ${tampered ? "text-tampered" : "text-muted"}`}
        >
          {tampered ? "Byte altered — tampering detected" : "Chain intact — all events verified"}
        </span>
      </div>
    </div>
  );
}

/* ── Capability data ───────────────────────────────────────────────────────── */

type Capability = {
  id: string;
  title: string;
  Icon: PhosphorIcon;
  blurb: string;
  Demo: (props: { active: boolean; reduce: boolean }) => React.ReactElement;
  hero?: boolean;
};

const CAPABILITIES: Capability[] = [
  {
    id: "monitor",
    title: "Monitor",
    Icon: Pulse,
    blurb: "A live, tamper-evident feed of every action.",
    Demo: MonitorDemo,
  },
  {
    id: "governance",
    title: "Governance",
    Icon: ShieldCheck,
    blurb: "Policies, trust tiers, and human approvals.",
    Demo: GovernanceDemo,
  },
  {
    id: "reversibility",
    title: "Reversibility",
    Icon: ArrowCounterClockwise,
    blurb: "Map and undo what an agent has done.",
    Demo: ReversibilityDemo,
    hero: true,
  },
  {
    id: "integrity",
    title: "Integrity",
    Icon: SealCheck,
    blurb: "Per-session hash chain. Proof nothing was altered.",
    Demo: IntegrityDemo,
  },
];

/* Asymmetric placement — Reversibility is the tall hero on the right:
 *   ┌──────────┬──────────┬───────────────┐
 *   │ Monitor  │ Govern.  │ Reversibility │
 *   ├──────────┴──────────┤   (hero)      │
 *   │ Integrity (wide)    │               │
 *   └─────────────────────┴───────────────┘ */
const PLACEMENT: Record<string, string> = {
  monitor: "lg:col-start-1 lg:row-start-1",
  governance: "lg:col-start-2 lg:row-start-1",
  reversibility: "lg:col-start-3 lg:row-start-1 lg:row-span-2",
  integrity: "lg:col-start-1 lg:col-span-2 lg:row-start-2",
};

/* ── Section ─────────────────────────────────────────────────────────────── */

export function BentoSection() {
  const reduce = useReducedMotion();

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

        <div className="grid grid-cols-1 gap-px overflow-hidden rounded-2xl border border-border bg-border lg:grid-cols-3 lg:grid-rows-[repeat(2,minmax(240px,1fr))]">
          {CAPABILITIES.map((cap, i) => (
            <BentoCard key={cap.id} cap={cap} index={i} reduce={!!reduce} />
          ))}
        </div>
      </div>
    </section>
  );
}

function BentoCard({
  cap,
  index,
  reduce,
}: {
  cap: Capability;
  index: number;
  reduce: boolean;
}) {
  const { Icon, Demo } = cap;
  const [active, setActive] = useState(false);

  // Per-card scroll-in: each cell reveals (translateY + fade) as it enters, with
  // a small index-based stagger. Per-card `whileInView` (amount-based) is more
  // robust than one tall container observer and reads as a cleaner cascade.
  const variants: Variants = {
    hidden: reduce ? { opacity: 0 } : { opacity: 0, y: 12 },
    show: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.5, ease: EXPO, delay: index * 0.07 },
    },
  };

  return (
    <motion.div
      variants={variants}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.25 }}
      tabIndex={0}
      onMouseEnter={() => setActive(true)}
      onMouseLeave={() => setActive(false)}
      onFocus={() => setActive(true)}
      onBlur={() => setActive(false)}
      className={`relative flex flex-col gap-4 bg-card p-6 outline-none focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-accent/40 ${PLACEMENT[cap.id]}`}
    >
      <div className="flex items-center gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-border bg-inset text-accent">
          <Icon size={18} />
        </span>
        <span className="text-[15px] font-medium tracking-[-0.01em] text-foreground">
          {cap.title}
        </span>
      </div>
      <p className="text-[13.5px] leading-relaxed text-muted">{cap.blurb}</p>
      <div className="mt-auto">
        <Demo active={active} reduce={reduce} />
      </div>
    </motion.div>
  );
}

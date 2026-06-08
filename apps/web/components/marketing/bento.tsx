"use client";

/*
 * Landing SECTION 2 — capability bento grid. Warg's single-product take on
 * Supabase's product grid: four capabilities, each with an authentic, condensed
 * preview pulled from the real console (events table, trust tiers + rules,
 * causal/reversal graph, hash chain). Cards EXPAND IN PLACE (App Store "Today"
 * morph) — they never navigate.
 *
 * Identity: light, indigo #5B5BD6, Inter, weight restraint (500 only on titles/
 * buttons, never bold). Depth from the 1px shared-border table + a single hover
 * elevation.
 *
 * Motion (Emil): animate only 1–2 properties.
 *   · Hover  → scale 1.02 + soft elevation on a spring (stiffness 300/damping 20,
 *     the iOS "Today" settle); siblings dim so focus follows the cursor.
 *   · Press  → scale 0.98.
 *   · Expand → layoutId morph, 350ms ease-out-expo; content fades in.
 *   · Scroll → cells stagger up (12px + fade, 80ms, expo), once.
 *   · prefers-reduced-motion → opacity only; expand fades without transform.
 */

import { useEffect, useState } from "react";
import {
  AnimatePresence,
  LayoutGroup,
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
  X,
  type Icon as PhosphorIcon,
} from "@phosphor-icons/react";

const EXPO = [0.16, 1, 0.3, 1] as const;

/* ── Authentic console chips (mirrors components/badges.tsx + governance) ──── */

const STATUS_DOT: Record<string, string> = {
  completed: "bg-verified",
  blocked: "bg-blocked",
  failed: "bg-failed",
  pending: "bg-pending",
};
function StatusChip({ status }: { status: keyof typeof STATUS_DOT }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-border bg-surface px-1.5 py-0.5 text-[11px] font-medium capitalize text-muted">
      <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[status]}`} />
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

const TIER_TONE: Record<string, string> = {
  Observed: "border-pending/30 bg-pending/10 text-pending",
  Supervised: "border-blocked/30 bg-blocked/10 text-blocked",
  Trusted: "border-accent/30 bg-accent/10 text-accent",
  Principal: "border-verified/30 bg-verified/10 text-verified",
};
function TierChip({ tier }: { tier: keyof typeof TIER_TONE }) {
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${TIER_TONE[tier]}`}
    >
      {tier}
    </span>
  );
}

const OUTCOME_TONE: Record<string, { ring: string; dot: string }> = {
  "Require approval": {
    ring: "border-pending/30 bg-pending/10 text-pending",
    dot: "bg-pending",
  },
  Block: { ring: "border-tampered/30 bg-tampered/10 text-tampered", dot: "bg-tampered" },
};
function OutcomeChip({ outcome }: { outcome: keyof typeof OUTCOME_TONE }) {
  const m = OUTCOME_TONE[outcome];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium ${m.ring}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${m.dot}`} />
      {outcome}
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
  Irreversible: "bg-muted",
};
function RevChip({ kind }: { kind: keyof typeof REV_DOT }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-border bg-surface px-1.5 py-0.5 text-[11px] font-medium text-muted">
      <span className={`h-1.5 w-1.5 rounded-full ${REV_DOT[kind]}`} />
      {kind}
    </span>
  );
}

/* ── Previews (condensed, static — refined for marketing density) ──────────── */

const EVENTS = [
  { time: "14:32:07", agent: "data-sync-agent", summary: "create_record(table=customers)", status: "completed", verified: true },
  { time: "14:31:58", agent: "billing-agent", summary: "issue_refund(amount=$4,200)", status: "blocked", verified: false },
  { time: "14:31:40", agent: "support-bot", summary: "send_email(to=customer)", status: "completed", verified: true },
  { time: "14:31:22", agent: "ops-agent", summary: "update_record(id=ord_77c1)", status: "completed", verified: true },
  { time: "14:30:55", agent: "data-sync-agent", summary: "delete_record(id=rec_8f2a)", status: "completed", verified: true },
];
function MonitorPreview({ detailed = false }: { detailed?: boolean }) {
  const rows = detailed ? EVENTS : EVENTS.slice(0, 3);
  return (
    <div className="divide-y divide-border rounded-lg border border-border bg-background">
      {rows.map((e) => (
        <div key={e.time} className="flex items-center gap-3 px-3 py-2">
          <span className="shrink-0 font-mono text-[11px] tabular-nums text-faint">{e.time}</span>
          <span className="hidden w-[112px] shrink-0 truncate font-mono text-[11px] text-secondary sm:block">
            {e.agent}
          </span>
          <span className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-muted">
            {e.summary}
          </span>
          {e.verified && <VerifiedChip />}
          <StatusChip status={e.status as keyof typeof STATUS_DOT} />
        </div>
      ))}
    </div>
  );
}

function GovernancePreview({ detailed = false }: { detailed?: boolean }) {
  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap gap-1.5">
        {(["Observed", "Supervised", "Trusted", "Principal"] as const).map((t) => (
          <TierChip key={t} tier={t} />
        ))}
      </div>
      <div className="rounded-lg border border-border bg-background px-3 py-2.5">
        <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12.5px] leading-relaxed text-foreground">
          <span className="text-muted">When</span>
          <Mono>amount_usd</Mono>
          <Mono>&gt; 1000</Mono>
          <span className="text-muted">on</span>
          <Mono>issue_refund</Mono>
          <span className="text-faint">→</span>
          <OutcomeChip outcome="Require approval" />
        </span>
      </div>
      {detailed && (
        <div className="rounded-lg border border-border bg-background px-3 py-2.5">
          <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12.5px] leading-relaxed text-foreground">
            <span className="text-muted">When</span>
            <span className="text-muted">agent</span>
            <Mono>finance-agent</Mono>
            <span className="text-muted">runs</span>
            <Mono>delete_record</Mono>
            <span className="text-faint">→</span>
            <OutcomeChip outcome="Block" />
          </span>
        </div>
      )}
    </div>
  );
}

const CAUSAL = [
  { n: 1, type: "search(customers)", kind: "Idempotent", status: "completed" },
  { n: 2, type: "create_record(rec_8f2a)", kind: "Reversible", status: "completed" },
  { n: 3, type: "place_order(ord_77c1)", kind: "Pivot", status: "completed" },
];
function ReversibilityPreview({ detailed = false }: { detailed?: boolean }) {
  return (
    <div className="space-y-3">
      <ol className="overflow-hidden rounded-lg border border-border bg-background">
        {CAUSAL.map((s, i) => (
          <li
            key={s.n}
            className="flex items-center gap-2.5 border-b border-border px-3 py-2 last:border-b-0"
          >
            <span className="w-3 shrink-0 text-right font-mono text-[11px] tabular-nums text-faint">
              {s.n}
            </span>
            <RevChip kind={s.kind as keyof typeof REV_DOT} />
            <code className="min-w-0 flex-1 truncate font-mono text-[12px] text-foreground">
              {s.type}
            </code>
            <span className="hidden shrink-0 font-mono text-[11px] text-faint sm:block">
              {s.status}
            </span>
          </li>
        ))}
      </ol>

      <div className="flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2.5">
        <code className="font-mono text-[12px] text-muted">create_record</code>
        <ArrowArcLeft size={14} weight="bold" className="shrink-0 text-accent" />
        <code className="truncate font-mono text-[12px] text-foreground">delete_record(rec_8f2a)</code>
      </div>

      {detailed && (
        <div className="overflow-hidden rounded-lg border border-border bg-background font-mono text-[12px]">
          <div className="flex items-center gap-2 border-b border-border px-3 py-1.5 text-tampered">
            <span className="text-faint">−</span>
            <span>create_record(id=rec_8f2a, table=customers)</span>
          </div>
          <div className="flex items-center gap-2 px-3 py-1.5 text-verified">
            <span className="text-faint">+</span>
            <span>delete_record(id=rec_8f2a)</span>
          </div>
        </div>
      )}
    </div>
  );
}

function ChainRow({
  tag,
  value,
  kind,
  last = false,
}: {
  tag: string;
  value: string;
  kind: "prev" | "good";
  last?: boolean;
}) {
  const dot = kind === "prev" ? "border-border-strong bg-card" : "border-verified bg-verified";
  return (
    <div className="flex gap-3">
      <div className="flex flex-col items-center">
        <span className={`mt-1 h-3 w-3 shrink-0 rounded-full border-2 ${dot}`} />
        {!last && <span className="w-px flex-1 bg-border-strong" />}
      </div>
      <div className={`min-w-0 ${last ? "pb-0" : "pb-4"}`}>
        <div className="text-[10px] font-medium uppercase tracking-wider text-faint">{tag}</div>
        <div className="mt-0.5 break-all font-mono text-[11.5px] text-foreground">{value}</div>
      </div>
    </div>
  );
}
function IntegrityPreview({ detailed = false }: { detailed?: boolean }) {
  return (
    <div className="space-y-3">
      <div className="rounded-lg border border-border bg-background p-3.5">
        <ChainRow tag="previous" value="a3f8c2e9b1d4…" kind="prev" />
        <ChainRow tag="this event" value="7b2e91f0c6a8…" kind="good" last={!detailed} />
        {detailed && <ChainRow tag="next event" value="d51cujson4e2…" kind="good" last />}
      </div>
      <div className="flex items-center gap-2">
        <VerifiedChip />
        <span className="text-[12px] text-muted">Chain intact — all events verified</span>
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
  copy: string;
  Preview: (props: { detailed?: boolean }) => React.ReactElement;
  hero?: boolean;
};

const CAPABILITIES: Capability[] = [
  {
    id: "monitor",
    title: "Monitor",
    Icon: Pulse,
    blurb: "A live, tamper-evident feed of every action.",
    copy: "Every tool call, decision, and result streams into one searchable timeline — timestamped, attributed to an agent, and hash-linked so the record can't be edited after the fact.",
    Preview: MonitorPreview,
  },
  {
    id: "governance",
    title: "Governance",
    Icon: ShieldCheck,
    blurb: "Policies, trust tiers, and human approvals.",
    copy: "Assign each agent a trust tier and write rules in plain language. Risky actions are blocked or held for a human's approval before they ever run.",
    Preview: GovernancePreview,
  },
  {
    id: "reversibility",
    title: "Reversibility",
    Icon: ArrowCounterClockwise,
    blurb: "Map and undo what an agent has done.",
    copy: "warg classifies every action by how reversible it is and keeps the inverse on hand. When something goes wrong, replay the causal graph and undo it cleanly, in the right order.",
    Preview: ReversibilityPreview,
    hero: true,
  },
  {
    id: "integrity",
    title: "Integrity",
    Icon: SealCheck,
    blurb: "Per-session hash chain. Proof nothing was altered.",
    copy: "Each event is chained to the one before it with a cryptographic hash. Re-verify any session on demand — a single altered byte surfaces immediately as Tampered.",
    Preview: IntegrityPreview,
  },
];

/* Explicit placement so the bento stays asymmetric on desktop:
 *   ┌──────────┬──────────┬───────────────┐
 *   │ Monitor  │ Govern.  │ Reversibility │  ← hero spans rows 1–2 (tall)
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
  const [openId, setOpenId] = useState<string | null>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);

  useEffect(() => {
    if (!openId) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenId(null);
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [openId]);

  const open = CAPABILITIES.find((c) => c.id === openId) ?? null;

  const container: Variants = {
    hidden: {},
    show: { transition: { staggerChildren: 0.08 } },
  };
  const item: Variants = {
    hidden: reduce ? { opacity: 0 } : { opacity: 0, y: 12 },
    show: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.5, ease: EXPO },
    },
  };

  return (
    <section className="px-5 py-24 sm:py-28">
      <div className="mx-auto max-w-5xl">
        <header className="mx-auto mb-12 max-w-2xl text-center">
          <h2
            className="tracking-[-0.02em] text-foreground"
            style={{ fontWeight: 400, fontSize: "clamp(1.75rem, 3.2vw, 2.5rem)", lineHeight: 1.12 }}
          >
            Everything your agents do
            <br />
            <span className="text-muted">captured, checked, and reversible.</span>
          </h2>
        </header>

        <LayoutGroup>
          <motion.div
            variants={container}
            initial="hidden"
            whileInView="show"
            viewport={{ once: true, margin: "-80px" }}
            className="grid grid-cols-1 gap-px overflow-hidden rounded-2xl border border-border bg-border lg:grid-cols-3 lg:grid-rows-[repeat(2,minmax(240px,1fr))]"
          >
            {CAPABILITIES.map((cap) => (
              <BentoCard
                key={cap.id}
                cap={cap}
                itemVariant={item}
                reduce={!!reduce}
                dimmed={hoverId !== null && hoverId !== cap.id}
                isOpen={openId === cap.id}
                onHoverStart={() => setHoverId(cap.id)}
                onHoverEnd={() => setHoverId((h) => (h === cap.id ? null : h))}
                onOpen={() => setOpenId(cap.id)}
              />
            ))}
          </motion.div>

          <AnimatePresence>
            {open && (
              <ExpandedOverlay cap={open} reduce={!!reduce} onClose={() => setOpenId(null)} />
            )}
          </AnimatePresence>
        </LayoutGroup>
      </div>
    </section>
  );
}

function BentoCard({
  cap,
  itemVariant,
  reduce,
  dimmed,
  isOpen,
  onHoverStart,
  onHoverEnd,
  onOpen,
}: {
  cap: Capability;
  itemVariant: Variants;
  reduce: boolean;
  dimmed: boolean;
  isOpen: boolean;
  onHoverStart: () => void;
  onHoverEnd: () => void;
  onOpen: () => void;
}) {
  const { Icon, Preview } = cap;
  return (
    <motion.button
      type="button"
      layoutId={reduce ? undefined : `bento-${cap.id}`}
      variants={itemVariant}
      onHoverStart={onHoverStart}
      onHoverEnd={onHoverEnd}
      onFocus={onHoverStart}
      onBlur={onHoverEnd}
      onClick={onOpen}
      whileHover={reduce ? undefined : { scale: 1.02 }}
      whileTap={reduce ? undefined : { scale: 0.98 }}
      transition={{ type: "spring", stiffness: 300, damping: 20 }}
      style={{ visibility: isOpen ? "hidden" : "visible" }}
      className={`group relative flex flex-col gap-4 bg-card p-6 text-left outline-none transition-shadow duration-300 ease-out hover:z-10 hover:shadow-[0_14px_34px_-14px_rgba(0,0,0,0.18)] focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-accent/50 ${PLACEMENT[cap.id]}`}
    >
      <div
        className={`flex h-full flex-col gap-4 transition-[opacity,filter] duration-200 ease-out ${
          dimmed ? "opacity-45 saturate-[0.6]" : "opacity-100"
        }`}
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
          <Preview detailed={cap.hero} />
        </div>
      </div>
    </motion.button>
  );
}

function ExpandedOverlay({
  cap,
  reduce,
  onClose,
}: {
  cap: Capability;
  reduce: boolean;
  onClose: () => void;
}) {
  const { Icon, Preview } = cap;
  return (
    <>
      <motion.div
        className="fixed inset-0 z-40 bg-background/70 backdrop-blur-sm"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.25, ease: "easeOut" }}
        onClick={onClose}
      />
      <div className="pointer-events-none fixed inset-0 z-50 grid place-items-center p-4">
        <motion.div
          layoutId={reduce ? undefined : `bento-${cap.id}`}
          initial={reduce ? { opacity: 0 } : undefined}
          animate={reduce ? { opacity: 1 } : undefined}
          exit={reduce ? { opacity: 0 } : undefined}
          transition={{ duration: 0.35, ease: EXPO }}
          className="pointer-events-auto relative w-full max-w-2xl overflow-hidden rounded-2xl border border-border bg-card p-7 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.28)]"
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute right-4 top-4 grid h-8 w-8 place-items-center rounded-lg text-muted transition-colors duration-150 hover:bg-surface hover:text-foreground"
          >
            <X size={16} />
          </button>

          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-border bg-inset text-accent">
              <Icon size={20} />
            </span>
            <span className="text-[18px] font-medium tracking-[-0.01em] text-foreground">
              {cap.title}
            </span>
          </div>

          <motion.div
            initial={{ opacity: 0, y: reduce ? 0 : 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: EXPO, delay: reduce ? 0 : 0.12 }}
          >
            <p className="mt-4 max-w-prose text-[14px] leading-relaxed text-secondary">
              {cap.copy}
            </p>
            <div className="mt-5">
              <Preview detailed />
            </div>
          </motion.div>
        </motion.div>
      </div>
    </>
  );
}

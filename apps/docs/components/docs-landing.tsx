import Link from "next/link";
import {
  ArrowRight,
  Check,
  CornerDownLeft,
  FileCode,
  Fingerprint,
  Plug,
  ScrollText,
  ShieldCheck,
  Undo2,
  Zap,
} from "lucide-react";
import type { ReactNode } from "react";

/* ==========================================================================
   Docs home — the "fake console" landing.

   Composio's docs home is a thin MDX shell mounting custom React sections. This
   is warg's version: a two-column hero (left: headline + compact entry cards;
   right: an animated mini-console) plus a four-pillar bento. The console mirrors
   the REAL console palette and event-row layout (see apps/web events-table.tsx)
   so it reads as the product, not a mock. All motion is CSS (off main thread),
   transform + opacity only, custom ease-out, short stagger, reduced-motion safe.
   ========================================================================== */

type BadgeKind = "verified" | "held" | "blocked";

const BADGE: Record<
  BadgeKind,
  { label: string; color: string; dot: boolean; check: boolean }
> = {
  verified: { label: "Verified", color: "var(--wc-verified)", dot: false, check: true },
  held: { label: "Held", color: "var(--wc-pending)", dot: true, check: false },
  blocked: { label: "Blocked", color: "var(--wc-blocked)", dot: true, check: false },
};

function Badge({ kind }: { kind: BadgeKind }) {
  const b = BADGE[kind];
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10.5px] font-medium"
      style={{
        color: b.color,
        borderColor: `color-mix(in srgb, ${b.color} 32%, transparent)`,
        backgroundColor: `color-mix(in srgb, ${b.color} 10%, transparent)`,
      }}
    >
      {b.dot && (
        <span
          className="h-1.5 w-1.5 rounded-full"
          style={{ backgroundColor: b.color }}
        />
      )}
      {b.check && <Check size={11} strokeWidth={2.5} />}
      {b.label}
    </span>
  );
}

type Row = {
  time: string;
  agent: string;
  action: string;
  kind: BadgeKind;
  reversal?: boolean;
};

const ROWS: Row[] = [
  { time: "14:03:02", agent: "billing-agent", action: "stripe.charge", kind: "verified" },
  { time: "14:03:05", agent: "billing-agent", action: "stripe.refund", kind: "held" },
  { time: "14:03:09", agent: "support-agent", action: "slack.post_message", kind: "verified" },
  { time: "14:03:11", agent: "data-agent", action: "db.delete_record", kind: "blocked" },
  { time: "14:03:14", agent: "billing-agent", action: "refund.reverse", kind: "verified", reversal: true },
];

function ConsolePanel() {
  return (
    <div
      className="not-prose overflow-hidden rounded-xl border shadow-sm"
      style={{
        backgroundColor: "var(--wc-card)",
        borderColor: "var(--wc-border)",
      }}
    >
      {/* window chrome */}
      <div
        className="flex h-9 items-center justify-between border-b px-3"
        style={{ backgroundColor: "var(--wc-surface)", borderColor: "var(--wc-border)" }}
      >
        <span
          className="font-mono text-[12px] font-semibold"
          style={{ color: "var(--wc-fg)" }}
        >
          warg <span style={{ color: "var(--wc-accent)" }}>//</span> monitor
        </span>
        <span
          className="inline-flex items-center gap-1.5 font-mono text-[11px]"
          style={{ color: "var(--wc-muted)" }}
        >
          <span
            className="wc-live-dot h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: "var(--wc-verified)" }}
          />
          Live
        </span>
      </div>

      {/* column header */}
      <div
        className="grid grid-cols-[60px_88px_1fr_auto] items-center gap-2 border-b px-3 py-1.5 font-mono text-[10px] lowercase"
        style={{ borderColor: "var(--wc-border)", color: "var(--wc-faint)" }}
      >
        <span>time</span>
        <span>agent</span>
        <span>action</span>
        <span>status</span>
      </div>

      {/* rows */}
      <div>
        {ROWS.map((r, i) => (
          <div
            key={r.time}
            className="wc-row grid grid-cols-[60px_88px_1fr_auto] items-center gap-2 border-b px-3 py-2 last:border-b-0"
            style={{ borderColor: "var(--wc-border)", animationDelay: `${i * 90 + 120}ms` }}
          >
            <span className="font-mono text-[11px]" style={{ color: "var(--wc-faint)" }}>
              {r.time}
            </span>
            <span
              className="truncate font-mono text-[11px]"
              style={{ color: "var(--wc-muted)" }}
            >
              {r.agent}
            </span>
            <span
              className="flex min-w-0 items-center gap-1.5 truncate font-mono text-[11.5px]"
              style={{ color: r.reversal ? "var(--wc-accent)" : "var(--wc-secondary)" }}
            >
              {r.reversal && <Undo2 size={11} strokeWidth={2.25} />}
              <span className="truncate">{r.action}</span>
            </span>
            <Badge kind={r.kind} />
          </div>
        ))}
      </div>

      {/* footer: reversal receipt */}
      <div
        className="wc-row flex items-center gap-1.5 border-t px-3 py-2 font-mono text-[10.5px]"
        style={{
          backgroundColor: "var(--wc-surface)",
          borderColor: "var(--wc-border)",
          color: "var(--wc-muted)",
          animationDelay: `${ROWS.length * 90 + 220}ms`,
        }}
      >
        <Check size={12} strokeWidth={2.5} style={{ color: "var(--wc-verified)" }} />
        <span>compensate:evt_8f2c</span>
        <span style={{ color: "var(--wc-faint)" }}>· hash verified</span>
        <span className="wc-caret ml-0.5" style={{ color: "var(--wc-accent)" }}>
          ▍
        </span>
      </div>
    </div>
  );
}

type Entry = { href: string; title: string; desc: string; icon: ReactNode };

const ENTRIES: Entry[] = [
  {
    href: "/quickstart",
    title: "Quickstart",
    desc: "Swap your base URL and capture the first event in five minutes.",
    icon: <Zap size={16} />,
  },
  {
    href: "/api-reference",
    title: "API reference",
    desc: "Every endpoint: gateway, events, governance, reversibility.",
    icon: <FileCode size={16} />,
  },
  {
    href: "/connectors",
    title: "Connectors",
    desc: "The systems warg captures, governs, and reverses.",
    icon: <Plug size={16} />,
  },
];

function EntryCard({ entry }: { entry: Entry }) {
  return (
    <Link
      href={entry.href}
      className="wc-lift not-prose group flex items-center gap-3 rounded-lg border p-3 no-underline"
      style={{ backgroundColor: "var(--wc-card)", borderColor: "var(--wc-border)" }}
    >
      <span
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md"
        style={{
          backgroundColor: "color-mix(in srgb, var(--warg-accent) 10%, transparent)",
          color: "var(--warg-accent)",
        }}
      >
        {entry.icon}
      </span>
      <span className="flex min-w-0 flex-col">
        <span
          className="text-[14px] font-medium leading-tight"
          style={{ color: "var(--wc-fg)" }}
        >
          {entry.title}
        </span>
        <span
          className="truncate text-[12.5px] leading-snug"
          style={{ color: "var(--wc-muted)" }}
        >
          {entry.desc}
        </span>
      </span>
      <ArrowRight
        size={15}
        className="wc-arrow ml-auto shrink-0"
        style={{ color: "var(--wc-faint)" }}
      />
    </Link>
  );
}

export function DocsHero() {
  return (
    <section className="not-prose grid items-center gap-10 py-2 lg:grid-cols-[1.04fr_1fr] lg:gap-12">
      <div>
        <p
          className="mb-4 font-mono text-[11px] font-medium uppercase tracking-[0.08em]"
          style={{ color: "var(--wc-muted)" }}
        >
          Accountability for AI agents
        </p>
        <h1
          className="text-[2rem] font-medium leading-[1.08] tracking-[-0.02em] sm:text-[2.4rem]"
          style={{ color: "var(--wc-fg)" }}
        >
          Build accountable agents.
        </h1>
        <p
          className="mt-4 max-w-md text-[15px] leading-relaxed"
          style={{ color: "var(--wc-muted)" }}
        >
          Capture every agent action as tamper-evident evidence, govern the risky
          ones before they run, and reverse what should not have happened. No
          changes to your agent.
        </p>
        <div className="mt-7 flex flex-col gap-2.5">
          {ENTRIES.map((e) => (
            <EntryCard key={e.href} entry={e} />
          ))}
        </div>
      </div>
      <ConsolePanel />
    </section>
  );
}

type Pillar = {
  href: string;
  eyebrow: string;
  title: string;
  desc: string;
  icon: ReactNode;
  visual: ReactNode;
};

function MiniRow({ label, kind }: { label: string; kind: BadgeKind }) {
  return (
    <div
      className="flex items-center justify-between rounded-md border px-2 py-1.5"
      style={{ backgroundColor: "var(--wc-card)", borderColor: "var(--wc-border)" }}
    >
      <span className="font-mono text-[10.5px]" style={{ color: "var(--wc-secondary)" }}>
        {label}
      </span>
      <Badge kind={kind} />
    </div>
  );
}

const PILLARS: Pillar[] = [
  {
    href: "/events-and-the-ledger",
    eyebrow: "Capture",
    title: "Every action, on the record.",
    desc: "Each action becomes a canonical event, hash-chained per session into an append-only ledger.",
    icon: <ScrollText size={15} />,
    visual: <MiniRow label="stripe.charge" kind="verified" />,
  },
  {
    href: "/policies",
    eyebrow: "Govern",
    title: "Stop the risky ones first.",
    desc: "Policies and trust tiers decide allow, block, or require approval before an action runs.",
    icon: <ShieldCheck size={15} />,
    visual: <MiniRow label="stripe.refund" kind="held" />,
  },
  {
    href: "/integrity",
    eyebrow: "Verify",
    title: "Prove nothing was altered.",
    desc: "Recompute the SHA-256 chain and check Ed25519 receipts. Trust no one, verify yourself.",
    icon: <Fingerprint size={15} />,
    visual: <MiniRow label="hash 0x8f2c…" kind="verified" />,
  },
  {
    href: "/reversibility",
    eyebrow: "Reverse",
    title: "Undo what should not have run.",
    desc: "Undo is a new governed compensating action, in correct causal order, never a silent rollback.",
    icon: <Undo2 size={15} />,
    visual: (
      <div
        className="flex items-center gap-1.5 rounded-md border px-2 py-1.5 font-mono text-[10.5px]"
        style={{ backgroundColor: "var(--wc-card)", borderColor: "var(--wc-border)", color: "var(--wc-accent)" }}
      >
        <CornerDownLeft size={11} strokeWidth={2.25} />
        refund.reverse
        <Check size={11} strokeWidth={2.5} className="ml-auto" style={{ color: "var(--wc-verified)" }} />
      </div>
    ),
  },
];

function PillarCard({ p }: { p: Pillar }) {
  return (
    <Link
      href={p.href}
      className="wc-lift not-prose flex flex-col rounded-xl border p-4 no-underline"
      style={{ backgroundColor: "var(--wc-card)", borderColor: "var(--wc-border)" }}
    >
      <div className="mb-3 flex items-center gap-2">
        <span
          className="flex h-7 w-7 items-center justify-center rounded-md"
          style={{
            backgroundColor: "color-mix(in srgb, var(--warg-accent) 10%, transparent)",
            color: "var(--warg-accent)",
          }}
        >
          {p.icon}
        </span>
        <span
          className="font-mono text-[10.5px] font-medium uppercase tracking-[0.08em]"
          style={{ color: "var(--wc-muted)" }}
        >
          {p.eyebrow}
        </span>
      </div>
      <h3
        className="text-[15px] font-medium leading-snug"
        style={{ color: "var(--wc-fg)" }}
      >
        {p.title}
      </h3>
      <p
        className="mt-1.5 text-[13px] leading-relaxed"
        style={{ color: "var(--wc-muted)" }}
      >
        {p.desc}
      </p>
      <div className="mt-4">{p.visual}</div>
    </Link>
  );
}

export function HomeFeatures() {
  return (
    <section className="not-prose mt-14">
      <p
        className="font-mono text-[11px] font-medium uppercase tracking-[0.08em]"
        style={{ color: "var(--wc-muted)" }}
      >
        What you get
      </p>
      <h2
        className="mt-2 text-[1.5rem] font-medium tracking-[-0.015em]"
        style={{ color: "var(--wc-fg)" }}
      >
        Everything an action goes through.
      </h2>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {PILLARS.map((p) => (
          <PillarCard key={p.href} p={p} />
        ))}
      </div>
    </section>
  );
}

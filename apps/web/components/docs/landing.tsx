"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  ArrowUUpLeft,
  ListChecks,
  Pulse,
  RocketLaunch,
  SealCheck,
  ShieldCheck,
  type Icon,
} from "@phosphor-icons/react";

/* ------------------------------------------------------------------ *
 * Presentation note. These components follow the Composio docs-home
 * pattern: calm and dense, not flashy. Each card carries a small, mostly
 * static snapshot of the real product (a ledger, a held action, a policy
 * verdict) with at most one quiet live dot. Hover is a neutral 1px lift
 * with a soft shadow, never a moving accent border. Eyebrows are quiet
 * mono labels, headings are medium weight. The product does the talking.
 * ------------------------------------------------------------------ */

/* The eyebrow that sits above a section headline: a quiet uppercase mono
 * label (Composio's decision), not an accent shout. */
export function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <div className="fd-eyebrow not-prose font-mono text-[10.5px] font-medium uppercase tracking-[0.09em] text-muted">
      {children}
    </div>
  );
}

/* A shared mini product panel: bordered, dense, mono. Header carries a
 * label and an optional quiet live dot; the body holds the snapshot. */
function MiniPanel({
  label,
  live = false,
  meta,
  children,
}: {
  label: string;
  live?: boolean;
  meta?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-lg border bg-background/60 font-mono text-[11px]">
      <div className="flex items-center gap-1.5 border-b px-2.5 py-1 text-faint">
        {live && (
          <span className="relative inline-flex">
            <span
              className="size-1.5 rounded-full"
              style={{ background: "rgb(var(--verified))" }}
            />
            <span
              className="absolute inset-0 animate-ping rounded-full opacity-60"
              style={{ background: "rgb(var(--verified))" }}
            />
          </span>
        )}
        <span className="uppercase tracking-[0.05em]">{label}</span>
        {meta && <span className="ml-auto tracking-[0.04em]">{meta}</span>}
      </div>
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * The live Monitor feed: a steady, honest snapshot of warg working. One
 * quiet live dot in the header; the rows themselves hold still so the
 * panel reads as a product surface, not a slideshow.
 * ------------------------------------------------------------------ */
type Status = "Verified" | "Held" | "Reversed";

const STATUS_VAR: Record<Status, string> = {
  Verified: "--verified",
  Held: "--blocked",
  Reversed: "--accent",
};

const ROWS: { t: string; agent: string; action: string; status: Status }[] = [
  { t: "14:03:09", agent: "billing-agent", action: "stripe.refund", status: "Verified" },
  { t: "14:03:11", agent: "ops-agent", action: "slack.post_message", status: "Verified" },
  { t: "14:03:14", agent: "billing-agent", action: "stripe.subscription.cancel", status: "Held" },
  { t: "14:03:18", agent: "data-agent", action: "googlesheets.clear_values", status: "Reversed" },
  { t: "14:03:21", agent: "support-agent", action: "gmail.send_email", status: "Verified" },
];

function StatusPill({ status }: { status: Status }) {
  return (
    <span
      className="ml-auto inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium"
      style={{
        color: `rgb(var(${STATUS_VAR[status]}))`,
        background: `rgb(var(${STATUS_VAR[status]}) / 0.1)`,
      }}
    >
      <span
        className="h-1.5 w-1.5 rounded-full"
        style={{ background: `rgb(var(${STATUS_VAR[status]}))` }}
      />
      {status}
    </span>
  );
}

function MonitorFeed({ className = "" }: { className?: string }) {
  return (
    <div
      className={`overflow-hidden rounded-xl border bg-card shadow-[0_1px_2px_rgb(0_0_0_/_0.04),0_12px_40px_-16px_rgb(0_0_0_/_0.12)] ${className}`}
    >
      <div className="flex items-center gap-2 border-b px-4 py-2.5">
        <span className="relative flex h-2 w-2">
          <span
            className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60"
            style={{ background: "rgb(var(--verified))" }}
          />
          <span
            className="relative inline-flex h-2 w-2 rounded-full"
            style={{ background: "rgb(var(--verified))" }}
          />
        </span>
        <span className="text-[12px] font-medium text-secondary-foreground">Monitor</span>
        <span className="ml-auto font-mono text-[11px] text-faint">gateway · live</span>
      </div>
      <div className="divide-y">
        {ROWS.map((row) => (
          <div key={row.t} className="flex items-center gap-3 px-4 py-2.5">
            <span className="font-mono text-[12px] tabular-nums text-faint">{row.t}</span>
            <span className="text-[13px] font-medium text-foreground">{row.agent}</span>
            <span className="hidden font-mono text-[12px] text-muted sm:inline">{row.action}</span>
            <StatusPill status={row.status} />
          </div>
        ))}
      </div>
    </div>
  );
}

/* Kept for MDX backward-compat; the home leads with the hero feed. */
export function EventFeed() {
  return <MonitorFeed className="not-prose my-7" />;
}

/* ------------------------------------------------------------------ *
 * Hero entry rows: three doors stacked under the headline. Calm neutral
 * hover lift, an accent label, a trailing arrow that nudges on hover.
 * ------------------------------------------------------------------ */
const HERO_ROWS: { href: string; title: string; hint: string; icon: Icon }[] = [
  {
    href: "/docs/quickstart",
    title: "Quickstart",
    hint: "A captured, governed, reversible action in a few minutes.",
    icon: RocketLaunch,
  },
  {
    href: "/docs/gateway",
    title: "Gateway",
    hint: "Point your base URL at warg and capture every call, no code change.",
    icon: ShieldCheck,
  },
  {
    href: "/docs/api-reference",
    title: "API reference",
    hint: "Every endpoint and the event schema, with curl.",
    icon: SealCheck,
  },
];

function QuickstartRow({ href, title, hint, icon: Glyph }: (typeof HERO_ROWS)[number]) {
  return (
    <Link
      href={href}
      className="group flex items-center gap-3 rounded-lg border bg-card px-3 py-2.5 no-underline shadow-[0_1px_0_rgb(0_0_0_/_0.03)] transition-[box-shadow,transform] duration-200 ease-out hover:-translate-y-px hover:shadow-[0_8px_20px_-14px_rgb(0_0_0_/_0.25)]"
    >
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md border text-accent">
        <Glyph size={15} weight="duotone" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-medium tracking-[-0.01em] text-foreground">
          {title}
        </span>
        <span className="block truncate text-[12px] leading-snug text-muted">{hint}</span>
      </span>
      <ArrowRight
        size={14}
        className="shrink-0 text-faint transition-transform duration-200 group-hover:translate-x-0.5"
      />
    </Link>
  );
}

/* ------------------------------------------------------------------ *
 * The hero: two columns, tight. Left holds the headline, one-line intro,
 * and three entry doors; right holds the live Monitor panel.
 * ------------------------------------------------------------------ */
export function DocsHero() {
  return (
    <section className="not-prose mb-14 mt-1 grid grid-cols-1 items-center gap-8 xl:grid-cols-[1.2fr_1fr] xl:gap-12">
      <div>
        <h1 className="text-[32px] font-medium leading-[1.05] tracking-[-0.03em] text-foreground sm:text-[38px]">
          Build accountable agents.
        </h1>
        <p className="mt-3.5 max-w-md text-[14.5px] leading-relaxed text-secondary-foreground">
          Point your agent at warg and every action it takes is recorded, governed,
          reversible, and provable, over one verifiable chain, with no changes to your agent.
        </p>
        <div className="mt-6 flex max-w-xl flex-col gap-2">
          {HERO_ROWS.map((row) => (
            <QuickstartRow key={row.href} {...row} />
          ))}
        </div>
      </div>
      <MonitorFeed className="w-full max-w-xl xl:justify-self-end" />
    </section>
  );
}

/* ------------------------------------------------------------------ *
 * Capability bento: the four stages of an action's life. Each card holds
 * a calm static snapshot of that stage, the way Composio's feature cards
 * carry a small product visual. No scroll choreography, neutral hover.
 * ------------------------------------------------------------------ */
const MONO = "font-mono text-[11px]";

function RecordVisual() {
  const rows = ["a1f3·9c", "7c9e·2d", "4b08·f1"];
  return (
    <MiniPanel label="ledger" live meta="append-only">
      <div className="flex flex-col">
        {rows.map((h) => (
          <div key={h} className="flex items-center gap-2 px-2.5 py-1 text-faint">
            <span className="h-1 w-1 rounded-full bg-faint-foreground/50" />
            <span className={MONO}>{h}</span>
          </div>
        ))}
        <div
          className="flex items-center gap-2 px-2.5 py-1"
          style={{ background: "rgb(var(--accent) / 0.06)" }}
        >
          <span className="h-1 w-1 rounded-full" style={{ background: "rgb(var(--accent))" }} />
          <span className={MONO} style={{ color: "rgb(var(--accent))" }}>
            e2d7·b4
          </span>
          <span className="ml-auto text-[10px] font-medium text-faint">appended</span>
        </div>
      </div>
    </MiniPanel>
  );
}

function InterceptVisual() {
  return (
    <MiniPanel label="gateway" meta="boundary">
      <div className="flex items-center gap-2 px-2.5 py-2">
        <span
          className="inline-flex items-center gap-1.5 rounded-md border bg-card px-2 py-1 text-secondary-foreground"
          style={{ fontFamily: "var(--font-mono)" }}
        >
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: "rgb(var(--blocked))" }} />
          stripe.refund
        </span>
        <span
          className="ml-auto inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium"
          style={{ color: "rgb(var(--blocked))", background: "rgb(var(--blocked) / 0.1)" }}
        >
          held
        </span>
      </div>
    </MiniPanel>
  );
}

function GovernVisual() {
  return (
    <MiniPanel label="policy" meta="trust tier 2">
      <div className="flex items-center gap-2 px-2.5 py-2">
        <ListChecks size={13} className="text-faint" />
        <span className="text-[11px] text-muted">refunds.over.500</span>
        <span
          className="ml-auto inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium"
          style={{ color: "rgb(var(--verified))", background: "rgb(var(--verified) / 0.1)" }}
        >
          <SealCheck size={11} weight="fill" />
          approved
        </span>
      </div>
    </MiniPanel>
  );
}

function ReverseVisual() {
  return (
    <MiniPanel label="cone" meta="inverse">
      <div className="flex items-center gap-2 px-2.5 py-2">
        <ArrowUUpLeft size={13} style={{ color: "rgb(var(--accent))" }} />
        <span className={`${MONO} text-muted line-through`}>stripe.refund</span>
        <span
          className="ml-auto inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium"
          style={{ color: "rgb(var(--accent))", background: "rgb(var(--accent) / 0.1)" }}
        >
          reversed
        </span>
      </div>
    </MiniPanel>
  );
}

const PILLARS: {
  name: string;
  href: string;
  desc: string;
  icon: Icon;
  Visual: () => React.ReactNode;
}[] = [
  {
    name: "Record",
    href: "/docs/concepts",
    desc: "Every action captured as a hash-chained, tamper-evident event.",
    icon: Pulse,
    Visual: RecordVisual,
  },
  {
    name: "Intercept",
    href: "/docs/policies",
    desc: "Risky actions held at the boundary before they run.",
    icon: ShieldCheck,
    Visual: InterceptVisual,
  },
  {
    name: "Govern",
    href: "/docs/approvals",
    desc: "Policies, trust tiers, and approvals decide what proceeds.",
    icon: ListChecks,
    Visual: GovernVisual,
  },
  {
    name: "Reverse",
    href: "/docs/reversibility",
    desc: "Undo an action along its causal cone on the real system.",
    icon: ArrowUUpLeft,
    Visual: ReverseVisual,
  },
];

export function CapabilityBento() {
  return (
    <div className="not-prose my-6 grid grid-cols-1 gap-3 sm:auto-rows-fr sm:grid-cols-2">
      {PILLARS.map((p) => {
        const Glyph = p.icon;
        const Visual = p.Visual;
        return (
          <Link
            key={p.name}
            href={p.href}
            className="group relative flex flex-col justify-between gap-4 overflow-hidden rounded-xl border bg-card p-4 no-underline shadow-[0_1px_0_rgb(0_0_0_/_0.03)] transition-[box-shadow,transform] duration-200 ease-out hover:-translate-y-px hover:shadow-[0_12px_28px_-16px_rgb(0_0_0_/_0.2)]"
          >
            <ArrowUpRight
              size={14}
              className="absolute right-3.5 top-3.5 text-faint transition-transform duration-200 group-hover:-translate-y-px group-hover:translate-x-px"
            />
            <div className="flex flex-col gap-1 pr-5">
              <div className="flex items-center gap-2">
                <span className="grid h-7 w-7 place-items-center rounded-md border text-accent">
                  <Glyph size={15} weight="duotone" />
                </span>
                <span className="text-[15px] font-medium tracking-[-0.01em] text-foreground">
                  {p.name}
                </span>
              </div>
              <p className="text-[13px] leading-[1.5] text-muted">{p.desc}</p>
            </div>
            <Visual />
          </Link>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * MoreLinks: the compact "reach for the rest" list at the foot of the
 * home, a tight column of titled rows with a trailing arrow.
 * ------------------------------------------------------------------ */
const MORE: { href: string; title: string; desc: string }[] = [
  { href: "/docs/quickstart", title: "Quickstart", desc: "A working, accountable agent in a few steps." },
  { href: "/docs/api-reference", title: "API reference", desc: "Every endpoint and the event schema." },
  { href: "/docs/integrations", title: "Connectors", desc: "The systems warg captures, governs, and reverses." },
  { href: "/docs/concepts", title: "How warg works", desc: "The chain, the verdicts, and the proof." },
  { href: "/docs/reversibility", title: "Reversibility", desc: "How an action is undone on the real system." },
  { href: "/docs/evidence-export", title: "Evidence export", desc: "Take the verifiable record anywhere." },
];

export function MoreLinks() {
  return (
    <div className="not-prose my-7 divide-y overflow-hidden rounded-xl border bg-card">
      {MORE.map((m) => (
        <Link
          key={m.href}
          href={m.href}
          className="group flex items-center gap-3 px-4 py-3 no-underline transition-colors duration-150 hover:bg-inset/60"
        >
          <span className="w-40 shrink-0 text-[14px] font-medium tracking-[-0.01em] text-foreground">
            {m.title}
          </span>
          <span className="min-w-0 flex-1 truncate text-[13px] text-muted">{m.desc}</span>
          <ArrowRight
            size={15}
            className="ml-auto shrink-0 text-faint transition-transform duration-200 group-hover:translate-x-0.5"
          />
        </Link>
      ))}
    </div>
  );
}

/* Kept as an alias so existing MDX using <CapabilityGrid /> still renders. */
export const CapabilityGrid = CapabilityBento;

/* ------------------------------------------------------------------ *
 * Quickstart panel: the one-line base_url swap, three SDKs.
 * ------------------------------------------------------------------ */
const SNIPPETS: { id: string; label: string; lines: { text: string; accent?: boolean }[] }[] = [
  {
    id: "openai",
    label: "OpenAI",
    lines: [
      { text: "from openai import OpenAI" },
      { text: "" },
      { text: "client = OpenAI(" },
      { text: '    base_url="https://gateway.trywarg.com/v1",', accent: true },
      { text: '    api_key="sk-...",' },
      { text: ")" },
    ],
  },
  {
    id: "anthropic",
    label: "Anthropic",
    lines: [
      { text: "import anthropic" },
      { text: "" },
      { text: "client = anthropic.Anthropic(" },
      { text: '    base_url="https://gateway.trywarg.com/anthropic",', accent: true },
      { text: '    api_key="sk-ant-...",' },
      { text: ")" },
    ],
  },
  {
    id: "curl",
    label: "curl",
    lines: [
      { text: "curl https://gateway.trywarg.com/v1/chat/completions \\", accent: true },
      { text: '  -H "authorization: Bearer $WARG_KEY" \\' },
      { text: '  -H "content-type: application/json" \\' },
      { text: '  -d \'{"model":"gpt-4o","messages":[]}\'' },
    ],
  },
];

export function QuickstartPanel() {
  const [tab, setTab] = useState(SNIPPETS[0].id);
  const active = SNIPPETS.find((s) => s.id === tab) ?? SNIPPETS[0];

  return (
    <div className="not-prose my-7 overflow-hidden rounded-xl border bg-card">
      <div className="flex items-center gap-1 border-b px-2 py-1.5">
        {SNIPPETS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setTab(s.id)}
            className="rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors duration-150"
            style={{
              color: tab === s.id ? "rgb(var(--foreground))" : "rgb(var(--muted-foreground))",
              background: tab === s.id ? "rgb(var(--inset))" : "transparent",
            }}
          >
            {s.label}
          </button>
        ))}
        <span className="ml-auto pr-2 font-mono text-[11px] text-faint">base_url swap</span>
      </div>
      <pre className="overflow-x-auto px-4 py-3.5 font-mono text-[12.5px] leading-relaxed">
        <code>
          {active.lines.map((line, i) => (
            <div
              key={i}
              style={{
                color: line.accent ? "rgb(var(--accent))" : "rgb(var(--secondary-foreground))",
              }}
            >
              {line.text || "\u00A0"}
            </div>
          ))}
        </code>
      </pre>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Entry cards: the quick-start tiles used by <DocCards> in MDX. Calm
 * neutral hover lift, accent label, trailing arrow.
 * ------------------------------------------------------------------ */
const ENTRY_ICONS: Record<string, Icon> = {
  rocket: RocketLaunch,
  shield: ShieldCheck,
  pulse: Pulse,
  seal: SealCheck,
};

export function DocCards({ children }: { children: React.ReactNode }) {
  return <div className="not-prose my-5 grid grid-cols-1 gap-3 sm:auto-rows-fr sm:grid-cols-2">{children}</div>;
}

export function DocCard({
  href,
  title,
  description,
  icon = "rocket",
}: {
  href: string;
  title: string;
  description: string;
  icon?: keyof typeof ENTRY_ICONS;
}) {
  const Glyph = ENTRY_ICONS[icon] ?? RocketLaunch;
  return (
    <Link
      href={href}
      className="group relative flex flex-col gap-1 overflow-hidden rounded-xl border bg-card p-4 no-underline shadow-[0_1px_0_rgb(0_0_0_/_0.03)] transition-[box-shadow,transform] duration-200 ease-out hover:-translate-y-px hover:shadow-[0_12px_28px_-16px_rgb(0_0_0_/_0.2)]"
    >
      <ArrowUpRight
        size={14}
        className="absolute right-3.5 top-3.5 text-faint transition-transform duration-200 group-hover:-translate-y-px group-hover:translate-x-px"
      />
      <div className="flex items-center gap-2 pr-5">
        <span className="grid h-7 w-7 place-items-center rounded-md border text-accent">
          <Glyph size={15} weight="duotone" />
        </span>
        <span className="text-[15px] font-medium tracking-[-0.01em] text-foreground">{title}</span>
      </div>
      <p className="text-[13px] leading-[1.5] text-muted">{description}</p>
    </Link>
  );
}

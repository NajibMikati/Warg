"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion, useInView, useReducedMotion } from "framer-motion";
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

const EASE = [0.23, 1, 0.32, 1] as const;

/* ------------------------------------------------------------------ *
 * Eyebrow: the small uppercase label that sits above section headlines,
 * the only place all-caps is allowed. Tracked out, accent-tinted.
 * ------------------------------------------------------------------ */
export function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <div className="fd-eyebrow not-prose text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * The live Monitor feed. Honest sample actions, no invented metrics.
 * Rows stagger in, the newest settles from a pending state into its
 * verdict, then the whole sequence replays. The row count never changes,
 * so the panel reads alive without ever resizing.
 * ------------------------------------------------------------------ */
type Status = "Verified" | "Held" | "Reversed" | "Pending";

const STATUS_VAR: Record<Status, string> = {
  Verified: "--verified",
  Held: "--blocked",
  Reversed: "--accent",
  Pending: "--muted-foreground",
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
      className="ml-auto inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors duration-500"
      style={{
        color: `rgb(var(${STATUS_VAR[status]}))`,
        background: `rgb(var(${STATUS_VAR[status]}) / 0.1)`,
      }}
    >
      {status !== "Pending" && (
        <span
          className="h-1.5 w-1.5 rounded-full"
          style={{ background: `rgb(var(${STATUS_VAR[status]}))` }}
        />
      )}
      {status}
    </span>
  );
}

function MonitorFeed({ className = "" }: { className?: string }) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: false, amount: 0.4 });
  const [cycle, setCycle] = useState(0);
  /* The last row arrives "Pending", then settles into its verdict. */
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    if (reduce || !inView) {
      setSettled(true);
      return;
    }
    setSettled(false);
    const settle = setTimeout(() => setSettled(true), ROWS.length * 130 + 520);
    const loop = setInterval(() => setCycle((c) => c + 1), 6200);
    return () => {
      clearTimeout(settle);
      clearInterval(loop);
    };
  }, [reduce, inView, cycle]);

  return (
    <div
      ref={ref}
      className={`overflow-hidden rounded-xl border bg-card shadow-[0_1px_2px_rgb(0_0_0_/_0.04),0_12px_40px_-12px_rgb(0_0_0_/_0.12)] ${className}`}
    >
      <div className="flex items-center gap-2 border-b px-4 py-2.5">
        <span className="relative flex h-2 w-2">
          {!reduce && (
            <span
              className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60"
              style={{ background: "rgb(var(--verified))" }}
            />
          )}
          <span
            className="relative inline-flex h-2 w-2 rounded-full"
            style={{ background: "rgb(var(--verified))" }}
          />
        </span>
        <span className="text-[12px] font-medium text-secondary-foreground">Monitor</span>
        <span className="ml-auto font-mono text-[11px] text-faint">gateway · live</span>
      </div>
      <div className="divide-y">
        {ROWS.map((row, i) => {
          const isLast = i === ROWS.length - 1;
          const status: Status = isLast && !settled ? "Pending" : row.status;
          return (
            <motion.div
              key={`${cycle}-${row.t}`}
              initial={reduce || !inView ? false : { opacity: 0, transform: "translateY(6px)" }}
              animate={{ opacity: 1, transform: "translateY(0px)" }}
              transition={{ duration: 0.4, ease: EASE, delay: reduce ? 0 : i * 0.13 }}
              className="flex items-center gap-3 px-4 py-2.5"
            >
              <span className="font-mono text-[12px] tabular-nums text-faint">{row.t}</span>
              <span className="text-[13px] font-medium text-foreground">{row.agent}</span>
              <span className="hidden font-mono text-[12px] text-muted sm:inline">
                {row.action}
              </span>
              <StatusPill status={status} />
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

/* Kept for MDX backward-compat; the home now leads with the hero feed. */
export function EventFeed() {
  return <MonitorFeed className="not-prose my-7" />;
}

/* ------------------------------------------------------------------ *
 * Hero quickstart rows: full-width stacked entry rows, each an icon +
 * accent label + one-line hint with a trailing arrow. The signature
 * landing-docs entry pattern: three big doors stacked under the headline.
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
      className="group flex items-center gap-3 rounded-lg border bg-card px-3 py-2.5 no-underline transition-[border-color,transform] duration-150 ease-out hover:-translate-y-0.5 hover:border-accent/40"
    >
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md border text-accent">
        <Glyph size={15} weight="duotone" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-semibold tracking-[-0.01em] text-accent">
          {title}
        </span>
        <span className="block truncate text-[12px] leading-snug text-muted">{hint}</span>
      </span>
      <ArrowRight
        size={14}
        className="shrink-0 text-faint transition-[color,transform] duration-150 group-hover:translate-x-0.5 group-hover:text-accent"
      />
    </Link>
  );
}

/* ------------------------------------------------------------------ *
 * The hero: two columns, tight. Left holds the headline, one-line intro,
 * and the three compact entry doors; right holds the live Monitor panel.
 * They share one viewport, the landing-docs opening move.
 * ------------------------------------------------------------------ */
export function DocsHero() {
  return (
    <section className="not-prose mb-12 mt-1 grid grid-cols-1 items-center gap-7 xl:grid-cols-[1.25fr_1fr] xl:gap-10">
      <div>
        <h1 className="text-[32px] font-semibold leading-[1.05] tracking-[-0.03em] text-foreground sm:text-[38px]">
          Build accountable agents.
        </h1>
        <p className="mt-3 max-w-md text-[14.5px] leading-relaxed text-secondary-foreground">
          Point your agent at warg and every action it takes is recorded, governed,
          reversible, and provable, over one verifiable chain, with no changes to your agent.
        </p>
        <div className="mt-5 flex max-w-xl flex-col gap-2">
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
 * Capability bento: the four stages of an action's life, each with a
 * small live demo. The demos play once when the grid scrolls into view,
 * staggered across the cards. Every demo animates only transform/opacity
 * inside a fixed-height stage, so nothing reflows. Reduced motion shows
 * the resolved state.
 * ------------------------------------------------------------------ */
type DemoProps = { play: boolean; delay: number; reduce: boolean };

const MONO = "font-mono text-[11px]";

/* Record: a new hash-chained event appends to the ledger. */
function RecordDemo({ play, delay, reduce }: DemoProps) {
  const hashes = ["a1f3·9c", "7c9e·2d", "4b08·f1"];
  return (
    <div className="flex flex-col justify-center gap-1.5">
      {hashes.map((h, i) => (
        <div key={h} className="flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-faint-foreground/50" />
          <span className={`${MONO} text-faint`}>{h}</span>
        </div>
      ))}
      <motion.div
        initial={reduce ? false : { opacity: 0, transform: "translateX(-6px)" }}
        animate={play ? { opacity: 1, transform: "translateX(0px)" } : undefined}
        transition={{ duration: 0.45, ease: EASE, delay }}
        className="flex items-center gap-2"
      >
        <span className="h-1.5 w-1.5 rounded-full" style={{ background: "rgb(var(--accent))" }} />
        <span className={`${MONO}`} style={{ color: "rgb(var(--accent))" }}>
          e2d7·b4
        </span>
        <span className="ml-auto text-[10px] font-medium text-faint">appended</span>
      </motion.div>
    </div>
  );
}

/* Intercept: a risky action travels to the boundary and is held. */
function InterceptDemo({ play, delay, reduce }: DemoProps) {
  return (
    <div className="relative flex items-center">
      <div
        className="absolute bottom-1 top-1 right-[34%] w-px"
        style={{
          backgroundImage:
            "repeating-linear-gradient(to bottom, rgb(var(--blocked) / 0.6) 0 4px, transparent 4px 8px)",
        }}
      />
      <motion.span
        initial={reduce ? false : { transform: "translateX(0px)" }}
        animate={play ? { transform: "translateX(38%)" } : undefined}
        transition={{ duration: 0.7, ease: EASE, delay }}
        className={`${MONO} inline-flex items-center gap-1.5 rounded-md border bg-card px-2 py-1 text-secondary-foreground`}
      >
        <span className="h-1.5 w-1.5 rounded-full" style={{ background: "rgb(var(--blocked))" }} />
        stripe.refund
      </motion.span>
      <motion.span
        initial={reduce ? false : { opacity: 0 }}
        animate={play ? { opacity: 1 } : undefined}
        transition={{ duration: 0.3, ease: EASE, delay: delay + 0.6 }}
        className="absolute right-0 text-[10px] font-medium"
        style={{ color: "rgb(var(--blocked))" }}
      >
        held
      </motion.span>
    </div>
  );
}

/* Govern: a policy clears the action with an accent pulse. */
function GovernDemo({ play, delay, reduce }: DemoProps) {
  return (
    <div className="flex flex-col justify-center gap-2">
      <div className="flex items-center gap-2">
        <ListChecks size={13} className="text-faint" />
        <span className="text-[11px] text-muted">refunds.over.500</span>
      </div>
      <div className="relative inline-flex w-fit">
        <motion.span
          initial={reduce ? false : { opacity: 0.35 }}
          animate={play ? { opacity: [0.35, 1] } : undefined}
          transition={{ duration: 0.5, ease: EASE, delay }}
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium"
          style={{
            color: "rgb(var(--verified))",
            background: "rgb(var(--verified) / 0.1)",
          }}
        >
          <SealCheck size={12} weight="fill" />
          approved
        </motion.span>
        {!reduce && (
          <motion.span
            initial={{ opacity: 0, transform: "scale(0.9)" }}
            animate={play ? { opacity: [0, 0.5, 0], transform: "scale(1.25)" } : undefined}
            transition={{ duration: 0.9, ease: EASE, delay }}
            className="pointer-events-none absolute inset-0 rounded-full ring-2"
            style={{ ["--tw-ring-color" as string]: "rgb(var(--verified) / 0.5)" }}
          />
        )}
      </div>
    </div>
  );
}

/* Reverse: a settled action flips to reversed along its cone. */
function ReverseDemo({ play, delay, reduce }: DemoProps) {
  return (
    <div className="flex items-center justify-center">
      <div className="relative h-6 w-[150px] overflow-hidden">
        <motion.div
          initial={reduce ? false : { opacity: 1 }}
          animate={play ? { opacity: 0 } : undefined}
          transition={{ duration: 0.4, ease: EASE, delay }}
          className="absolute inset-0 flex items-center gap-2"
        >
          <span className={`${MONO} text-muted`}>stripe.refund</span>
          <span
            className="ml-auto rounded-full px-2 py-0.5 text-[10px] font-medium"
            style={{ color: "rgb(var(--verified))", background: "rgb(var(--verified) / 0.1)" }}
          >
            verified
          </span>
        </motion.div>
        <motion.div
          initial={reduce ? false : { opacity: 0, transform: "translateY(8px)" }}
          animate={play ? { opacity: 1, transform: "translateY(0px)" } : undefined}
          transition={{ duration: 0.4, ease: EASE, delay: delay + 0.35 }}
          className="absolute inset-0 flex items-center gap-2"
        >
          <ArrowUUpLeft size={13} style={{ color: "rgb(var(--accent))" }} />
          <span className={`${MONO} text-muted line-through`}>stripe.refund</span>
          <span
            className="ml-auto rounded-full px-2 py-0.5 text-[10px] font-medium"
            style={{ color: "rgb(var(--accent))", background: "rgb(var(--accent) / 0.1)" }}
          >
            reversed
          </span>
        </motion.div>
      </div>
    </div>
  );
}

const PILLARS: {
  name: string;
  href: string;
  desc: string;
  icon: Icon;
  Demo: (p: DemoProps) => React.ReactNode;
}[] = [
  {
    name: "Record",
    href: "/docs/concepts",
    desc: "Every action captured as a hash-chained, tamper-evident event.",
    icon: Pulse,
    Demo: RecordDemo,
  },
  {
    name: "Intercept",
    href: "/docs/policies",
    desc: "Risky actions held at the boundary before they run.",
    icon: ShieldCheck,
    Demo: InterceptDemo,
  },
  {
    name: "Govern",
    href: "/docs/approvals",
    desc: "Policies, trust tiers, and approvals decide what proceeds.",
    icon: ListChecks,
    Demo: GovernDemo,
  },
  {
    name: "Reverse",
    href: "/docs/reversibility",
    desc: "Undo an action along its causal cone on the real system.",
    icon: ArrowUUpLeft,
    Demo: ReverseDemo,
  },
];

export function CapabilityBento() {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.3 });
  const play = reduce || inView;

  return (
    <div ref={ref} className="not-prose my-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
      {PILLARS.map((p, i) => {
        const Glyph = p.icon;
        const Demo = p.Demo;
        return (
          <Link
            key={p.name}
            href={p.href}
            className="group relative flex flex-col rounded-xl border bg-card p-3.5 no-underline transition-[border-color,transform] duration-150 ease-out hover:-translate-y-0.5 hover:border-accent/40"
          >
            <ArrowUpRight
              size={14}
              className="absolute right-3 top-3 text-faint transition-[color,transform] duration-150 group-hover:translate-x-0.5 group-hover:text-accent"
            />
            <div className="flex items-center gap-2">
              <span className="grid h-7 w-7 place-items-center rounded-md border border-accent/30 text-accent">
                <Glyph size={15} weight="duotone" />
              </span>
              <span className="text-[13.5px] font-semibold tracking-[-0.01em] text-foreground">
                {p.name}
              </span>
            </div>
            <p className="mt-1.5 pr-5 text-[12.5px] leading-snug text-muted">{p.desc}</p>
            <div className="mt-3 h-[60px] rounded-lg border bg-background/60 px-3 py-2">
              <Demo play={!!play} delay={reduce ? 0 : 0.2 + i * 0.18} reduce={!!reduce} />
            </div>
          </Link>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * MoreLinks: the compact "reach for the rest" list at the foot of the
 * home, a tight column of titled rows with a one-line description and a
 * trailing arrow, for everything that does not need a full card.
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
    <div className="not-prose my-7 divide-y rounded-xl border bg-card">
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
            className="ml-auto shrink-0 text-faint transition-[color,transform] duration-150 group-hover:translate-x-0.5 group-hover:text-accent"
          />
        </Link>
      ))}
    </div>
  );
}

/* Kept as an alias so existing MDX using <CapabilityGrid /> still renders. */
export const CapabilityGrid = CapabilityBento;

/* ------------------------------------------------------------------ *
 * Quickstart panel: the one-line base_url swap, three SDKs. No build
 * step, no code change beyond the base URL.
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
 * Entry cards: the quick-start tiles with hover-lift and arrow.
 * ------------------------------------------------------------------ */
const ENTRY_ICONS: Record<string, Icon> = {
  rocket: RocketLaunch,
  shield: ShieldCheck,
  pulse: Pulse,
  seal: SealCheck,
};

export function DocCards({ children }: { children: React.ReactNode }) {
  return <div className="not-prose my-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">{children}</div>;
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
      className="group flex flex-col rounded-xl border bg-card p-3.5 transition-[border-color,transform] duration-150 ease-out hover:-translate-y-0.5 hover:border-accent/40"
    >
      <div className="flex items-center gap-2">
        <span className="grid h-7 w-7 place-items-center rounded-md border text-accent">
          <Glyph size={15} weight="duotone" />
        </span>
        <span className="text-[13.5px] font-semibold tracking-[-0.01em] text-foreground">{title}</span>
        <ArrowRight
          size={14}
          className="ml-auto text-faint transition-[color,transform] duration-150 group-hover:translate-x-0.5 group-hover:text-accent"
        />
      </div>
      <p className="mt-1.5 text-[12.5px] leading-snug text-muted">{description}</p>
    </Link>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion, useInView, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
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
 * Capability grid: the four stages of an action's life. One tile lights
 * at a time, cycling, so the grid reads alive without ever resizing.
 * ------------------------------------------------------------------ */
const PILLARS: { name: string; desc: string; icon: Icon }[] = [
  { name: "Record", desc: "Every action captured as a hash-chained, tamper-evident event.", icon: Pulse },
  { name: "Intercept", desc: "Risky actions held at the boundary before they run.", icon: ShieldCheck },
  { name: "Govern", desc: "Policies, trust tiers, and approvals decide what proceeds.", icon: ListChecks },
  { name: "Reverse", desc: "Undo an action along its causal cone on the real system.", icon: ArrowUUpLeft },
];

export function CapabilityGrid() {
  const reduce = useReducedMotion();
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (reduce) return;
    const id = setInterval(() => setActive((i) => (i + 1) % PILLARS.length), 2200);
    return () => clearInterval(id);
  }, [reduce]);

  return (
    <div className="not-prose my-7 grid grid-cols-1 gap-3 sm:grid-cols-2">
      {PILLARS.map((p, i) => {
        const on = reduce || i === active;
        const Glyph = p.icon;
        return (
          <div
            key={p.name}
            className="relative overflow-hidden rounded-xl border bg-card p-4 transition-colors duration-500"
            style={{
              borderColor: on ? "rgb(var(--accent) / 0.45)" : "rgb(var(--border))",
            }}
          >
            <div
              className="pointer-events-none absolute inset-0 transition-opacity duration-500"
              style={{
                opacity: on ? 1 : 0,
                background:
                  "radial-gradient(120% 100% at 0% 0%, rgb(var(--accent) / 0.08), transparent 60%)",
              }}
            />
            <div className="relative flex items-center gap-2.5">
              <span
                className="grid h-8 w-8 place-items-center rounded-lg border transition-colors duration-500"
                style={{
                  borderColor: on ? "rgb(var(--accent) / 0.35)" : "rgb(var(--border))",
                  color: on ? "rgb(var(--accent))" : "rgb(var(--muted-foreground))",
                }}
              >
                <Glyph size={17} weight="duotone" />
              </span>
              <span className="text-[14px] font-semibold tracking-[-0.01em] text-foreground">
                {p.name}
              </span>
            </div>
            <p className="relative mt-2 text-[13px] leading-relaxed text-muted">{p.desc}</p>
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Event feed: a small echo of the real Monitor feed. Rows stagger in,
 * then replay on a loop. Honest sample actions, no invented metrics.
 * ------------------------------------------------------------------ */
type Status = "Verified" | "Held" | "Reversed";
const FEED: { t: string; agent: string; action: string; status: Status }[] = [
  { t: "14:03:09", agent: "billing-agent", action: "stripe.refund", status: "Verified" },
  { t: "14:03:11", agent: "ops-agent", action: "slack.post_message", status: "Verified" },
  { t: "14:03:14", agent: "billing-agent", action: "stripe.subscription.cancel", status: "Held" },
  { t: "14:03:18", agent: "data-agent", action: "googlesheets.clear_values", status: "Reversed" },
  { t: "14:03:21", agent: "support-agent", action: "gmail.send_email", status: "Verified" },
];

const STATUS_VAR: Record<Status, string> = {
  Verified: "--verified",
  Held: "--blocked",
  Reversed: "--accent",
};

export function EventFeed() {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: false, amount: 0.4 });
  const [cycle, setCycle] = useState(0);

  useEffect(() => {
    if (reduce || !inView) return;
    const id = setInterval(() => setCycle((c) => c + 1), 6000);
    return () => clearInterval(id);
  }, [reduce, inView]);

  return (
    <div
      ref={ref}
      className="not-prose my-7 overflow-hidden rounded-xl border bg-card"
    >
      <div className="flex items-center gap-2 border-b px-4 py-2.5">
        <span className="h-1.5 w-1.5 rounded-full" style={{ background: "rgb(var(--verified))" }} />
        <span className="text-[12px] font-medium text-muted">Live feed</span>
        <span className="ml-auto font-mono text-[11px] text-faint">monitor</span>
      </div>
      <div className="divide-y">
        {FEED.map((row, i) => (
          <motion.div
            key={`${cycle}-${row.t}`}
            initial={reduce || !inView ? false : { opacity: 0, transform: "translateY(6px)" }}
            animate={{ opacity: 1, transform: "translateY(0px)" }}
            transition={{ duration: 0.4, ease: EASE, delay: reduce ? 0 : i * 0.12 }}
            className="flex items-center gap-3 px-4 py-2.5"
          >
            <span className="font-mono text-[12px] tabular-nums text-faint">{row.t}</span>
            <span className="text-[13px] font-medium text-foreground">{row.agent}</span>
            <span className="font-mono text-[12px] text-muted">{row.action}</span>
            <span
              className="ml-auto inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium"
              style={{
                color: `rgb(var(${STATUS_VAR[row.status]}))`,
                background: `rgb(var(${STATUS_VAR[row.status]}) / 0.1)`,
              }}
            >
              {row.status}
            </span>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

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
 * Entry cards: the Composio-style top quick-start tiles.
 * ------------------------------------------------------------------ */
const ENTRY_ICONS: Record<string, Icon> = {
  rocket: RocketLaunch,
  shield: ShieldCheck,
  pulse: Pulse,
  seal: SealCheck,
};

export function DocCards({ children }: { children: React.ReactNode }) {
  return <div className="not-prose my-6 grid grid-cols-1 gap-3 sm:grid-cols-2">{children}</div>;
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
      className="group flex flex-col rounded-xl border bg-card p-4 transition-[border-color,transform] duration-150 ease-out hover:-translate-y-0.5 hover:border-accent/40"
    >
      <div className="flex items-center gap-2.5">
        <span className="grid h-8 w-8 place-items-center rounded-lg border text-accent">
          <Glyph size={17} weight="duotone" />
        </span>
        <span className="text-[14px] font-semibold tracking-[-0.01em] text-foreground">{title}</span>
        <ArrowRight
          size={15}
          className="ml-auto text-faint transition-[color,transform] duration-150 group-hover:translate-x-0.5 group-hover:text-accent"
        />
      </div>
      <p className="mt-2 text-[13px] leading-relaxed text-muted">{description}</p>
    </Link>
  );
}

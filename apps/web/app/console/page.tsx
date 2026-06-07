"use client";

/*
 * OVERVIEW — the console home (default landing). Mirrors Supabase Studio's project
 * home: status-first, dense, grounded. Identity row → KPI status strip →
 * recent activity → explore directory → get-connected (until the workspace has
 * agents).
 *
 * All data is read-only via existing APIs (/api/agents, /api/events, /api/approvals,
 * /api/costs)
 * and recomputed/aggregated client-side; integrity is never trusted from a flag.
 * Live via Supabase Realtime with a slow poll fallback. Skeletons, not spinners.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Pulse,
  ShieldCheck,
  ShieldWarning,
  ArrowUpRight,
  Plug,
  BookOpen,
  Table,
  CurrencyDollar,
  Tray,
  Robot,
  ListChecks,
  Stack,
  ChartLineUp,
  ArrowCounterClockwise,
  type Icon as PhosphorIcon,
} from "@phosphor-icons/react";
import { Skeleton } from "@/components/ui/skeleton";
import { PageTitle, SectionLabel } from "@/components/ui/typography";
import { StatusBadge, type Status } from "@/components/badges";
import { getBrowserSupabase } from "@/lib/supabase-browser";
import { fmtTime, summarize } from "@/lib/event-format";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";
import type { AgentEvent } from "./types";

const NAME_KEY = "warg.workspace.name";
const DEFAULT_NAME = "Loom & Co";
const POLL_MS = 8000;
const RECENT_LIMIT = 8;

interface AgentRow {
  agent_id: string;
  total: number;
  blocked: number;
  last_active: string;
  integrity: { state: "verified" | "tampered" | "checking"; checked: number; tampered: number };
}

interface Metrics {
  eventsToday: number;
  activeAgents: number;
  blocked: number;
  pending: number;
  integrityChecked: number;
  integrityTampered: number;
  agentCount: number;
  spendUsd: number;
  modelCalls: number;
}

export default function OverviewPage() {
  const [workspace, setWorkspace] = useState(DEFAULT_NAME);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [recent, setRecent] = useState<AgentEvent[] | null>(null);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(NAME_KEY);
      if (stored) setWorkspace(stored);
    } catch {}
  }, []);

  const load = useCallback(async () => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    try {
      const [agentsRes, todayRes, recentRes, approvalsRes, costsRes] = await Promise.all([
        fetch(`/api/agents?account_id=${encodeURIComponent(ACCOUNT)}`, { cache: "no-store" }),
        fetch(
          `/api/events?account_id=${encodeURIComponent(ACCOUNT)}&from=${encodeURIComponent(
            startOfToday.toISOString(),
          )}&limit=1`,
          { cache: "no-store" },
        ),
        fetch(`/api/events?account_id=${encodeURIComponent(ACCOUNT)}&limit=${RECENT_LIMIT}`, {
          cache: "no-store",
        }),
        fetch(`/api/approvals?account_id=${encodeURIComponent(ACCOUNT)}`, { cache: "no-store" }),
        fetch(`/api/costs?account_id=${encodeURIComponent(ACCOUNT)}`, { cache: "no-store" }),
      ]);
      const agentsData = await agentsRes.json();
      const todayData = await todayRes.json();
      const recentData = await recentRes.json();
      const approvalsData = await approvalsRes.json();
      const costsData = await costsRes.json();

      const agents: AgentRow[] = agentsData.agents ?? [];
      const dayAgo = Date.now() - 24 * 60 * 60_000;

      setMetrics({
        eventsToday: todayData.total ?? 0,
        activeAgents: agents.filter((a) => new Date(a.last_active).getTime() >= dayAgo).length,
        blocked: agents.reduce((n, a) => n + a.blocked, 0),
        pending: (approvalsData.approvals ?? []).length,
        integrityChecked: agents.reduce((n, a) => n + a.integrity.checked, 0),
        integrityTampered: agents.reduce((n, a) => n + a.integrity.tampered, 0),
        agentCount: agents.length,
        spendUsd: costsData.totals?.costUsd ?? 0,
        modelCalls: costsData.totals?.calls ?? 0,
      });
      setRecent(recentData.events ?? []);
    } catch {
      /* keep last good state */
    }
  }, []);

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(id);
  }, [load]);

  useEffect(() => {
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    const channel = supabase
      .channel("overview-feed")
      .on("postgres_changes", { event: "*", schema: "public", table: "events" }, () => void load())
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [load]);

  const loading = metrics === null;
  const showGetConnected = !loading && metrics.agentCount === 0;
  const tampered = metrics ? metrics.integrityTampered : 0;

  return (
    <div className="flex h-full flex-col">
      {/* Toolbar */}
      <div className="flex h-12 shrink-0 items-center border-b border-border bg-surface px-4">
        <span className="text-[13px] font-medium text-foreground">Overview</span>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        <div className="mx-auto flex w-full max-w-[1080px] flex-col gap-6 px-6 py-6">
          {/* Identity row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <PageTitle>{workspace}</PageTitle>
              <p className="mt-0.5 text-[13px] text-muted">
                Accountability for every action your agents take.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="rounded border border-verified/40 bg-verified/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-verified">
                Production
              </span>
            </div>
          </div>

          {/* Status strip — Supabase reports-style: one calm row of metrics
              separated by hairlines. Each metric is a button into its detail
              view. Numbers stay neutral; color lives only in the small sub-line
              or a leading status dot — never on the value itself. */}
          <div className="overflow-hidden rounded-lg border border-border bg-border">
            <div className="grid grid-cols-2 gap-px sm:grid-cols-3 lg:grid-cols-6">
              <Stat
                label="Events today"
                value={metrics ? fmtInt(metrics.eventsToday) : ""}
                href="/console/monitor/events"
                loading={loading}
              />
              <Stat
                label="Active agents"
                value={metrics ? fmtInt(metrics.activeAgents) : ""}
                sub="last 24h"
                href="/console/monitor/agents"
                loading={loading}
              />
              <Stat
                label="Blocked"
                value={metrics ? fmtInt(metrics.blocked) : ""}
                dotClass={metrics && metrics.blocked > 0 ? "bg-blocked" : undefined}
                sub={metrics && metrics.blocked > 0 ? "policy-blocked actions" : "none blocked"}
                href="/console/monitor/events"
                loading={loading}
              />
              <Stat
                label="Pending approvals"
                value={metrics ? fmtInt(metrics.pending) : ""}
                dotClass={metrics && metrics.pending > 0 ? "bg-pending" : undefined}
                sub={metrics && metrics.pending > 0 ? "awaiting review" : "queue clear"}
                href="/console/monitor/approvals"
                loading={loading}
              />
              <Stat
                label="Verified"
                value={metrics ? fmtInt(metrics.integrityChecked - metrics.integrityTampered) : ""}
                dotClass={tampered > 0 ? "bg-tampered" : undefined}
                href="/console/monitor/agents"
                loading={loading}
                sub={
                  metrics ? (
                    tampered > 0 ? (
                      <span className="inline-flex items-center gap-1 text-tampered">
                        <ShieldWarning size={12} weight="fill" /> {fmtInt(tampered)} tampered
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-verified">
                        <ShieldCheck size={12} weight="fill" /> all events verified
                      </span>
                    )
                  ) : undefined
                }
              />
              <Stat
                label="Spend"
                value={metrics ? fmtUsd(metrics.spendUsd) : ""}
                sub={metrics ? `${fmtInt(metrics.modelCalls)} model calls` : undefined}
                href="/console/monitor/costs"
                loading={loading}
              />
            </div>
          </div>

          {/* Recent activity */}
          <RecentActivity events={recent} />

          {/* Explore — one tap into every part of the console */}
          <ExploreGrid />

          {/* Get connected — only until the workspace has agents. */}
          {showGetConnected && <GetConnected />}
        </div>
      </div>

      {/* Bottom status bar */}
      <div className="flex h-9 shrink-0 items-center gap-2.5 border-t border-border bg-surface px-3 text-[12px] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-verified" />
          Live
        </span>
        <span className="text-border-strong">·</span>
        <span className="font-mono text-[11px] text-faint">public.events</span>
        <span className="text-border-strong">·</span>
        <span className="tabular-nums">
          {metrics ? `${fmtInt(metrics.eventsToday)} today` : "…"}
        </span>
      </div>
    </div>
  );
}

function RecentActivity({ events }: { events: AgentEvent[] | null }) {
  return (
    <section className="overflow-hidden rounded-lg border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border bg-surface px-4 py-2.5">
        <SectionLabel>Recent activity</SectionLabel>
        <Link
          href="/console/monitor/events"
          className="inline-flex items-center gap-1 rounded text-[12px] font-medium text-accent outline-none transition-colors duration-150 hover:text-accent/80 focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          View all events
          <ArrowUpRight size={14} />
        </Link>
      </div>

      {events === null ? (
        <div className="divide-y divide-border">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-2.5">
              <Skeleton className="h-3 w-28" />
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-3 flex-1" />
              <Skeleton className="h-4 w-16" />
            </div>
          ))}
        </div>
      ) : events.length === 0 ? (
        <div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
          <span className="grid h-9 w-9 place-items-center rounded-md border border-border text-faint">
            <Pulse size={16} />
          </span>
          <p className="text-[13px] font-medium text-foreground">No activity yet</p>
          <p className="text-[12.5px] text-muted">
            Connect an agent and its actions will stream in here.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-border">
          {events.map((e) => (
            <Link
              key={e.id}
              href="/console/monitor/events"
              className="flex items-center gap-3 px-4 py-2.5 outline-none transition-colors duration-150 [@media(hover:hover)and(pointer:fine)]:hover:bg-foreground/[0.03] focus-visible:bg-foreground/[0.03]"
            >
              <span className="w-[150px] shrink-0 font-mono text-[12px] tabular-nums text-faint">
                {fmtTime(e.timestamp)}
              </span>
              <span className="w-[140px] shrink-0 truncate font-mono text-[12px] text-secondary">
                {e.agent_id}
              </span>
              <span className="hidden w-[140px] shrink-0 truncate font-mono text-[12px] text-secondary md:block">
                {e.action_type}
              </span>
              <span className="min-w-0 flex-1 truncate text-[13px] text-muted">{summarize(e)}</span>
              <StatusBadge status={e.status as Status} />
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

/* Explore — a calm directory of every console area, so the home page leads
 * everywhere. Grouped by Monitor / Govern / Reverse to match the rail. */
const EXPLORE: { group: string; items: { icon: PhosphorIcon; title: string; desc: string; href: string }[] }[] = [
  {
    group: "Monitor",
    items: [
      { icon: Table, title: "Events", desc: "The full, verifiable log of every action.", href: "/console/monitor/events" },
      { icon: CurrencyDollar, title: "Costs", desc: "Spend and tokens by agent, model, and run.", href: "/console/monitor/costs" },
      { icon: Tray, title: "Approvals", desc: "The human-in-the-loop queue for held actions.", href: "/console/monitor/approvals" },
      { icon: Robot, title: "Agents", desc: "Per-agent activity, integrity, and trust.", href: "/console/monitor/agents" },
    ],
  },
  {
    group: "Govern",
    items: [
      { icon: ListChecks, title: "Rules", desc: "Guardrails that block or hold actions.", href: "/console/governance/rules" },
      { icon: Stack, title: "Trust tiers", desc: "Graduated autonomy per agent.", href: "/console/governance/tiers" },
      { icon: ChartLineUp, title: "Activity", desc: "Every time a rule fired and why.", href: "/console/governance/activity" },
    ],
  },
  {
    group: "Reverse",
    items: [
      { icon: ArrowCounterClockwise, title: "Reversibility", desc: "Undo actions along the causal graph.", href: "/console/reversibility" },
    ],
  },
];

function ExploreGrid() {
  return (
    <section className="flex flex-col gap-4">
      {EXPLORE.map((g) => (
        <div key={g.group}>
          <SectionLabel>{g.group}</SectionLabel>
          <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {g.items.map((it) => (
              <Link
                key={it.href}
                href={it.href}
                className="group flex items-start gap-2.5 rounded-lg border border-border bg-card p-3.5 outline-none transition-colors duration-150 [@media(hover:hover)and(pointer:fine)]:hover:border-border-strong [@media(hover:hover)and(pointer:fine)]:hover:bg-foreground/[0.02] focus-visible:border-accent"
              >
                <it.icon
                  size={15}
                  className="mt-0.5 shrink-0 text-faint transition-colors duration-150 group-hover:text-foreground"
                />
                <span className="min-w-0">
                  <span className="flex items-center gap-1 text-[13px] font-medium text-foreground">
                    {it.title}
                    <ArrowUpRight
                      size={12}
                      className="text-faint opacity-0 transition-opacity duration-150 group-hover:opacity-100 motion-reduce:transition-none"
                    />
                  </span>
                  <span className="mt-0.5 block text-[12px] leading-snug text-muted">{it.desc}</span>
                </span>
              </Link>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}

function GetConnected() {
  return (
    <section>
      <div className="mb-3">
        <h2 className="text-[15px] font-semibold tracking-tight text-foreground">Get connected</h2>
        <p className="mt-0.5 text-[13px] text-muted">
          Route an agent through the gateway to start capturing evidence.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <GetConnectedCard
          icon={<Plug size={16} />}
          title="Connect an agent"
          description="Point your client's base URL at the warg gateway and add your API key. A two-line change."
          href="/console/settings/connect"
          cta="Open Connect"
        />
        <GetConnectedCard
          icon={<BookOpen size={16} />}
          title="Read the quickstart"
          description="OpenAI, Anthropic, and n8n examples with the base-URL swap and your key pre-filled."
          href="/docs/quickstart"
          cta="View docs"
        />
      </div>
    </section>
  );
}

function GetConnectedCard({
  icon,
  title,
  description,
  href,
  cta,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  href: string;
  cta: string;
}) {
  return (
    <Link
      href={href}
      className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4 outline-none transition-colors duration-150 [@media(hover:hover)and(pointer:fine)]:hover:border-border-strong [@media(hover:hover)and(pointer:fine)]:hover:bg-foreground/[0.02] focus-visible:border-accent"
    >
      <span className="grid h-8 w-8 place-items-center rounded-md bg-accent/10 text-accent">
        {icon}
      </span>
      <span className="text-[13.5px] font-medium text-foreground">{title}</span>
      <span className="text-[12.5px] leading-relaxed text-muted">{description}</span>
      <span className="mt-0.5 inline-flex items-center gap-1 text-[12px] font-medium text-accent">
        {cta}
        <ArrowUpRight size={14} />
      </span>
    </Link>
  );
}

/* A single metric cell — a button into its detail view. Calm: grey label
 * (optional leading status dot), a neutral tabular value (never colored), and a
 * small sub-line that carries any semantic color. A faint arrow appears on hover
 * so it reads as actionable without shouting. */
function Stat({
  label,
  value,
  sub,
  href,
  dotClass,
  loading,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  href: string;
  dotClass?: string;
  loading?: boolean;
}) {
  return (
    <Link
      href={href}
      className="group relative flex h-full flex-col gap-2 bg-card px-4 py-3.5 outline-none transition-colors duration-150 [@media(hover:hover)and(pointer:fine)]:hover:bg-foreground/[0.02] focus-visible:bg-foreground/[0.02]"
    >
      <span className="flex items-center gap-1.5 text-[12px] text-muted">
        {dotClass && <span className={cn("h-1.5 w-1.5 rounded-full", dotClass)} />}
        {label}
      </span>
      {loading ? (
        <Skeleton className="h-[26px] w-14" />
      ) : (
        <span className="text-[26px] font-medium leading-none tabular-nums tracking-[-0.01em] text-foreground">
          {value}
        </span>
      )}
      <span className="min-h-[15px] text-[11px] text-faint">{!loading && sub}</span>
      <ArrowUpRight
        size={13}
        className="absolute right-3 top-3.5 text-faint opacity-0 transition-opacity duration-150 group-hover:opacity-100 motion-reduce:transition-none"
      />
    </Link>
  );
}

function fmtInt(n: number): string {
  return n.toLocaleString("en-US");
}

function fmtUsd(n: number): string {
  if (n > 0 && n < 0.01) return "<$0.01";
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

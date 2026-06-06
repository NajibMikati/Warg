"use client";

/*
 * OVERVIEW — the console home (default landing). Mirrors Supabase Studio's project
 * home: status-first, dense, grounded. Identity row → 5-card KPI status strip →
 * recent activity → get-connected (only until the workspace has agents).
 *
 * All data is read-only via existing APIs (/api/agents, /api/events, /api/approvals)
 * and recomputed/aggregated client-side; integrity is never trusted from a flag.
 * Live via Supabase Realtime with a slow poll fallback. Skeletons, not spinners.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Bot,
  Ban,
  Inbox,
  ShieldCheck,
  ShieldAlert,
  ArrowUpRight,
  Plug,
  BookOpen,
} from "lucide-react";
import { CollapseButton } from "@/components/sidebar-state";
import { StatCard } from "@/components/ui/stat-card";
import { Skeleton } from "@/components/ui/skeleton";
import { PageTitle, SectionLabel } from "@/components/ui/typography";
import { StatusBadge, type Status } from "@/components/badges";
import { getBrowserSupabase } from "@/lib/supabase-browser";
import { fmtTime, summarize } from "@/lib/event-format";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import type { AgentEvent } from "./types";

const NAME_KEY = "warg.workspace.name";
const DEFAULT_NAME = "Northwind Trading Co.";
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
      const [agentsRes, todayRes, recentRes, approvalsRes] = await Promise.all([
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
      ]);
      const agentsData = await agentsRes.json();
      const todayData = await todayRes.json();
      const recentData = await recentRes.json();
      const approvalsData = await approvalsRes.json();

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
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border bg-surface px-2">
        <CollapseButton />
        <span className="h-4 w-px bg-border" />
        <span className="text-[12.5px] font-medium text-foreground">Overview</span>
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
              <span className="rounded bg-foreground/[0.06] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
                Demo
              </span>
              <span className="rounded border border-verified/40 bg-verified/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-verified">
                Production
              </span>
            </div>
          </div>

          {/* Status strip — the "is everything okay?" answer at a glance. */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <StatCard
              label="Events today"
              icon={<Activity className="h-3.5 w-3.5" strokeWidth={2} />}
              value={metrics ? fmtInt(metrics.eventsToday) : ""}
              loading={loading}
            />
            <StatCard
              label="Active agents"
              icon={<Bot className="h-3.5 w-3.5" strokeWidth={2} />}
              value={metrics ? fmtInt(metrics.activeAgents) : ""}
              hint="last 24h"
              loading={loading}
            />
            <StatCard
              label="Blocked"
              icon={<Ban className="h-3.5 w-3.5" strokeWidth={2} />}
              value={metrics ? fmtInt(metrics.blocked) : ""}
              tone={metrics && metrics.blocked > 0 ? "blocked" : "neutral"}
              loading={loading}
            />
            <StatCard
              label="Pending approvals"
              icon={<Inbox className="h-3.5 w-3.5" strokeWidth={2} />}
              value={metrics ? fmtInt(metrics.pending) : ""}
              href="/console/approvals"
              badge={
                metrics && metrics.pending > 0 ? (
                  <span className="rounded-full bg-blocked/15 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums leading-none text-blocked">
                    {metrics.pending}
                  </span>
                ) : undefined
              }
              loading={loading}
            />
            {/* Integrity — the north-star metric, most prominent. */}
            <StatCard
              label="Integrity"
              icon={
                tampered > 0 ? (
                  <ShieldAlert className="h-3.5 w-3.5" strokeWidth={2} />
                ) : (
                  <ShieldCheck className="h-3.5 w-3.5" strokeWidth={2} />
                )
              }
              emphasis
              tone={tampered > 0 ? "tampered" : "verified"}
              value={
                metrics
                  ? tampered > 0
                    ? `${fmtInt(tampered)} tampered`
                    : `All ${fmtInt(metrics.integrityChecked)} verified`
                  : ""
              }
              loading={loading}
            />
          </div>

          {/* Recent activity */}
          <RecentActivity events={recent} />

          {/* Get connected — only until the workspace has agents. */}
          {showGetConnected && <GetConnected />}
        </div>
      </div>

      {/* Bottom status bar */}
      <div className="flex h-9 shrink-0 items-center gap-2.5 border-t border-border bg-surface px-3 text-[12px] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="relative flex h-1.5 w-1.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-verified/60 motion-reduce:animate-none" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-verified" />
          </span>
          Live
        </span>
        <span className="text-border-strong">·</span>
        <span className="font-mono text-[11px] text-faint">public.events</span>
        <span className="text-border-strong">·</span>
        <span className="tabular-nums">
          {metrics ? `${fmtInt(metrics.eventsToday)} today` : "—"}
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
          href="/console/events"
          className="inline-flex items-center gap-1 rounded text-[12px] font-medium text-accent outline-none transition-colors duration-150 hover:text-accent/80 focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          View all events
          <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2} />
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
          <span className="grid h-9 w-9 place-items-center rounded-full border border-dashed border-border text-faint">
            <Activity className="h-4 w-4" strokeWidth={1.75} />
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
              href="/console/events"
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
          icon={<Plug className="h-4 w-4" strokeWidth={2} />}
          title="Connect an agent"
          description="Point your client's base URL at the warg gateway and add your API key — a two-line change."
          href="/console/settings/connect"
          cta="Open Connect"
        />
        <GetConnectedCard
          icon={<BookOpen className="h-4 w-4" strokeWidth={2} />}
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
        <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2} />
      </span>
    </Link>
  );
}

function fmtInt(n: number): string {
  return n.toLocaleString("en-US");
}

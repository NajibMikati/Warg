"use client";

/*
 * AGENT DETAIL — an agent's home. Agents are first-class: identified purely by
 * the events they send, this page rolls up everything about ONE agent in the
 * same calm Studio language as Overview — identity + verified status, a KPI
 * strip (events, runs, cost, tokens, blocked), the guardrail rules that govern
 * it, its recent runs, and its recent activity. Deep links open the full Events
 * table scoped to this agent.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowsClockwise,
  CaretLeft,
  ShieldCheck,
  ShieldWarning,
  ArrowUpRight,
  Pulse,
  Scales,
} from "@phosphor-icons/react";
import { Skeleton } from "@/components/ui/skeleton";
import { SectionLabel } from "@/components/ui/typography";
import { StatusBadge, type Status } from "@/components/badges";
import { OutcomeBadge, RuleSentence, type GuardRule } from "../../../governance/rules/shared";
import { buildRuns } from "../../../runs";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { fmtTime, fmtDuration, summarize } from "@/lib/event-format";
import { fmtUsd, fmtTokens } from "@/lib/cost";
import { cn } from "@/lib/utils";
import type { AgentEvent } from "../../../types";

const POLL_MS = 8000;
const RECENT = 50;

interface AgentSummary {
  agent_id: string;
  total: number;
  completed: number;
  failed: number;
  blocked: number;
  pending: number;
  sessions: number;
  last_active: string;
  integrity: { state: "verified" | "tampered" | "checking"; checked: number; tampered: number };
}
interface CostTotals {
  totals: { calls: number; totalTokens: number; costUsd: number };
}
interface TrustInfo {
  tier: string;
  assigned: boolean;
  suspended: boolean;
  time_in_tier_days: number | null;
  incidents: number;
  history: { tier: string; previous: string | null; at: string; reason: string }[];
}
const TIER_LABEL: Record<string, string> = {
  observed: "Observed",
  supervised: "Supervised",
  trusted: "Trusted",
  principal: "Principal",
};

export function AgentDetail({ agentId }: { agentId: string }) {
  const [summary, setSummary] = useState<AgentSummary | null>(null);
  const [cost, setCost] = useState<CostTotals["totals"] | null>(null);
  const [rules, setRules] = useState<GuardRule[] | null>(null);
  const [events, setEvents] = useState<AgentEvent[] | null>(null);
  const [trust, setTrust] = useState<TrustInfo | null>(null);

  const enc = encodeURIComponent(agentId);
  const eventsHref = `/console/monitor/events?agent=${enc}`;

  const load = useCallback(async () => {
    try {
      const [agentsRes, costRes, polRes, evRes, trustRes] = await Promise.all([
        fetch(`/api/agents?account_id=${encodeURIComponent(ACCOUNT)}`, { cache: "no-store" }),
        fetch(`/api/costs?account_id=${encodeURIComponent(ACCOUNT)}&agent_id=${enc}`, {
          cache: "no-store",
        }),
        fetch(`/api/policies?account_id=${encodeURIComponent(ACCOUNT)}`, { cache: "no-store" }),
        fetch(`/api/events?account_id=${encodeURIComponent(ACCOUNT)}&agent_id=${enc}&limit=${RECENT}`, {
          cache: "no-store",
        }),
        fetch(`/api/governance/trust?account_id=${encodeURIComponent(ACCOUNT)}`, { cache: "no-store" }),
      ]);
      const agentsData = await agentsRes.json();
      const found = (agentsData.agents ?? []).find((a: AgentSummary) => a.agent_id === agentId);
      setSummary(found ?? null);

      const trustData = await trustRes.json();
      setTrust((trustData.agents ?? []).find((t: { agent_id: string }) => t.agent_id === agentId) ?? null);

      const costData = await costRes.json();
      setCost(costData.totals ?? null);

      const polData = await polRes.json();
      const all: GuardRule[] = polData.policies ?? [];
      // Rules that govern THIS agent: account-wide (no agent_id) or scoped to it.
      setRules(all.filter((r) => !r.agent_id || r.agent_id === agentId));

      const evData = await evRes.json();
      setEvents(evData.events ?? []);
    } catch {
      /* keep last good */
    }
  }, [agentId, enc]);

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(id);
  }, [load]);

  const runs = useMemo(() => (events ? buildRuns(events) : []), [events]);
  const loading = summary === null && events === null;
  const tampered = summary?.integrity.tampered ?? 0;

  return (
    <div className="flex h-full flex-col">
      {/* Toolbar / breadcrumb */}
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-surface px-4">
        <Link
          href="/console/monitor/agents"
          className="flex h-[26px] items-center gap-1 rounded-md border border-border bg-card pl-1.5 pr-2.5 text-[12px] text-muted outline-none transition-colors duration-150 hover:border-border-strong hover:text-foreground focus-visible:border-accent"
        >
          <CaretLeft size={14} weight="bold" />
          Agents
        </Link>
        <span className="text-border-strong">/</span>
        <span className="truncate font-mono text-[12.5px] text-foreground">{agentId}</span>
        <VerifiedPill state={summary?.integrity.state} tampered={tampered} />
        <button
          onClick={() => void load()}
          aria-label="Refresh"
          className="ml-auto grid h-[26px] w-[26px] place-items-center rounded-md border border-border bg-card text-muted outline-none transition-colors duration-150 hover:border-border-strong hover:text-foreground"
        >
          <ArrowsClockwise size={14} />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        <div className="mx-auto flex w-full max-w-[1080px] flex-col gap-6 px-6 py-6">
          {/* Identity */}
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h1 className="font-mono text-[18px] font-semibold tracking-tight text-foreground">
              {agentId}
            </h1>
            <span className="text-[12.5px] text-muted">
              {summary ? `last active ${fmtTime(summary.last_active)}` : "…"}
            </span>
          </div>

          {/* KPI strip */}
          <div className="overflow-hidden rounded-lg border border-border bg-border">
            <div className="grid grid-cols-2 gap-px sm:grid-cols-3 lg:grid-cols-5">
              <Stat label="Events" value={summary ? fmtInt(summary.total) : ""} href={eventsHref} loading={loading} />
              <Stat label="Runs" value={summary ? fmtInt(summary.sessions) : ""} href={eventsHref} loading={loading} />
              <Stat label="Cost" value={cost ? fmtUsd(cost.costUsd) : "$0"} href="/console/monitor/costs" loading={loading} />
              <Stat label="Tokens" value={cost ? fmtTokens(cost.totalTokens) : "0"} href="/console/monitor/costs" loading={loading} />
              <Stat
                label="Blocked"
                value={summary ? fmtInt(summary.blocked) : ""}
                dotClass={summary && summary.blocked > 0 ? "bg-blocked" : undefined}
                href={`${eventsHref}&status=blocked`}
                loading={loading}
              />
            </div>
          </div>

          {/* Rules affecting this agent */}
          <section className="overflow-hidden rounded-lg border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border bg-surface px-4 py-2.5">
              <SectionLabel>Rules affecting this agent</SectionLabel>
              <Link
                href="/console/governance/rules"
                className="inline-flex items-center gap-1 rounded text-[12px] font-medium text-accent outline-none transition-colors duration-150 hover:text-accent/80 focus-visible:ring-2 focus-visible:ring-accent/50"
              >
                Manage rules
                <ArrowUpRight size={14} />
              </Link>
            </div>
            {rules === null ? (
              <div className="divide-y divide-border">
                {Array.from({ length: 2 }).map((_, i) => (
                  <div key={i} className="px-4 py-3">
                    <Skeleton className="h-4 w-72" />
                  </div>
                ))}
              </div>
            ) : rules.length === 0 ? (
              <EmptyLine icon={<Scales size={16} />} text="No guardrail rules apply to this agent." />
            ) : (
              <div className="divide-y divide-border">
                {rules.map((r) => (
                  <div key={r.id} className="flex items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <RuleSentence rule={r} withOutcome={false} />
                    </div>
                    <span className="shrink-0 rounded bg-foreground/[0.06] px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted">
                      {r.agent_id ? "this agent" : "all agents"}
                    </span>
                    <OutcomeBadge outcome={r.outcome} />
                    {!r.enabled && (
                      <span className="shrink-0 text-[11px] text-faint">disabled</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Trust tier */}
          <section className="overflow-hidden rounded-lg border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border bg-surface px-4 py-2.5">
              <SectionLabel>Trust tier</SectionLabel>
              <Link
                href="/console/governance/tiers"
                className="inline-flex items-center gap-1 rounded text-[12px] font-medium text-accent outline-none transition-colors duration-150 hover:text-accent/80 focus-visible:ring-2 focus-visible:ring-accent/50"
              >
                Manage tiers
                <ArrowUpRight size={14} />
              </Link>
            </div>
            <div className="flex flex-wrap items-center gap-3 px-4 py-3">
              <span className="inline-flex items-center gap-1.5 rounded-md border border-accent/30 bg-accent/10 px-2 py-0.5 text-[11px] font-medium text-accent">
                {TIER_LABEL[trust?.tier ?? "trusted"] ?? "Trusted"}
              </span>
              {trust && !trust.assigned && <span className="text-[11px] text-faint">default</span>}
              {trust?.suspended && (
                <span className="text-[11px] font-medium text-tampered">suspended</span>
              )}
              <span className="text-[12px] text-muted">
                {trust?.time_in_tier_days != null ? `${trust.time_in_tier_days}d in tier` : "no tier change yet"}
              </span>
              <span className="text-[12px] text-muted">
                {trust && trust.incidents > 0 ? `${trust.incidents} recent incident${trust.incidents === 1 ? "" : "s"}` : "no recent incidents"}
              </span>
            </div>
            {trust && trust.history.length > 0 && (
              <div className="divide-y divide-border border-t border-border">
                {trust.history.slice().reverse().slice(0, 5).map((h, i) => (
                  <div key={i} className="flex items-center gap-3 px-4 py-2 text-[12px]">
                    <span className="w-[150px] shrink-0 font-mono tabular-nums text-faint">{fmtTime(h.at)}</span>
                    <span className="text-muted">
                      {h.previous ? `${TIER_LABEL[h.previous] ?? h.previous} → ` : ""}
                      <span className="font-medium text-foreground">{TIER_LABEL[h.tier] ?? h.tier}</span>
                    </span>
                    <span className="min-w-0 flex-1 truncate text-faint">{h.reason}</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Recent runs */}
          <section className="overflow-hidden rounded-lg border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border bg-surface px-4 py-2.5">
              <SectionLabel>Recent runs</SectionLabel>
              <Link
                href={eventsHref}
                className="inline-flex items-center gap-1 rounded text-[12px] font-medium text-accent outline-none transition-colors duration-150 hover:text-accent/80 focus-visible:ring-2 focus-visible:ring-accent/50"
              >
                View runs
                <ArrowUpRight size={14} />
              </Link>
            </div>
            {events === null ? (
              <div className="divide-y divide-border">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="px-4 py-3">
                    <Skeleton className="h-3.5 w-64" />
                  </div>
                ))}
              </div>
            ) : runs.length === 0 ? (
              <EmptyLine icon={<Pulse size={16} />} text="No runs yet." />
            ) : (
              <div className="divide-y divide-border">
                {runs.slice(0, 6).map((run) => (
                  <Link
                    key={run.key}
                    href={eventsHref}
                    className="flex items-center gap-3 px-4 py-2.5 outline-none transition-colors duration-150 [@media(hover:hover)and(pointer:fine)]:hover:bg-foreground/[0.03] focus-visible:bg-foreground/[0.03]"
                  >
                    <span className="w-[150px] shrink-0 font-mono text-[12px] tabular-nums text-faint">
                      {fmtTime(run.start)}
                    </span>
                    <span className="shrink-0 font-mono text-[12px] tabular-nums text-secondary">
                      {run.events.length} event{run.events.length === 1 ? "" : "s"}
                    </span>
                    <span className="shrink-0 font-mono text-[12px] tabular-nums text-muted">
                      {fmtDuration(run.start, run.end)}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[12.5px] text-faint">
                      {run.bySession ? run.id.slice(0, 8) : "grouped"}
                    </span>
                    {run.blocked > 0 && (
                      <span className="shrink-0 text-[11.5px] font-medium text-blocked">
                        {run.blocked} blocked
                      </span>
                    )}
                    {run.failed > 0 && (
                      <span className="shrink-0 text-[11.5px] font-medium text-failed">
                        {run.failed} failed
                      </span>
                    )}
                  </Link>
                ))}
              </div>
            )}
          </section>

          {/* Recent activity */}
          <section className="overflow-hidden rounded-lg border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border bg-surface px-4 py-2.5">
              <SectionLabel>Recent activity</SectionLabel>
              <Link
                href={eventsHref}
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
              <EmptyLine icon={<Pulse size={16} />} text="No activity yet." />
            ) : (
              <div className="divide-y divide-border">
                {events.slice(0, 8).map((e) => (
                  <Link
                    key={e.id}
                    href={eventsHref}
                    className="flex items-center gap-3 px-4 py-2.5 outline-none transition-colors duration-150 [@media(hover:hover)and(pointer:fine)]:hover:bg-foreground/[0.03] focus-visible:bg-foreground/[0.03]"
                  >
                    <span className="w-[150px] shrink-0 font-mono text-[12px] tabular-nums text-faint">
                      {fmtTime(e.timestamp)}
                    </span>
                    <span className="hidden w-[150px] shrink-0 truncate font-mono text-[12px] text-secondary md:block">
                      {e.action_type}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[13px] text-muted">
                      {summarize(e)}
                    </span>
                    <StatusBadge status={e.status as Status} />
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function VerifiedPill({
  state,
  tampered,
}: {
  state?: "verified" | "tampered" | "checking";
  tampered: number;
}) {
  if (!state || state === "checking") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-1.5 py-0.5 text-[11px] font-medium text-muted">
        <span className="h-1.5 w-1.5 rounded-full bg-pending" />
        checking…
      </span>
    );
  }
  if (state === "tampered") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-tampered/40 bg-tampered/10 px-1.5 py-0.5 text-[11px] font-semibold text-tampered">
        <ShieldWarning size={14} weight="fill" />
        {tampered} tampered
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-verified/30 bg-verified/10 px-1.5 py-0.5 text-[11px] font-semibold text-verified">
      <ShieldCheck size={14} weight="fill" />
      Verified
    </span>
  );
}

function EmptyLine({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <div className="flex items-center gap-2.5 px-4 py-8 text-[13px] text-muted">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-dashed border-border text-faint">
        {icon}
      </span>
      {text}
    </div>
  );
}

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
  href?: string;
  dotClass?: string;
  loading?: boolean;
}) {
  const inner = (
    <>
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
    </>
  );
  const cls =
    "group relative flex h-full flex-col gap-2 bg-card px-4 py-3.5 outline-none transition-colors duration-150";
  if (!href) return <div className={cls}>{inner}</div>;
  return (
    <Link
      href={href}
      className={cn(
        cls,
        "[@media(hover:hover)and(pointer:fine)]:hover:bg-foreground/[0.02] focus-visible:bg-foreground/[0.02]",
      )}
    >
      {inner}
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

"use client";

/*
 * AGENT DETAIL — the RECORD PROFILE register, measured against Linear's
 * issue-detail anatomy (nicelydone: page_issue-detail-properties-rail):
 *
 *   CONTENT (left, flexible)  identity leads the page — quiet mark + the
 *       agent's name as the H1 with the integrity verdict beside it — then
 *       tabs (Overview / Activity / Governance) and the tab's panels.
 *   PROPERTIES RAIL (right, 280px, hairline-LEFT)  Linear's sectioned rail,
 *       not a flat fact table: "Properties" (tier, integrity, incidents),
 *       "Stats" (runs, events, blocked, last active), "Identifier" (mono id
 *       + copy). The rail is on the RIGHT like every other console rail —
 *       a record page must not mirror the app's grammar.
 *
 * Data: same read-only APIs as before (/api/agents, /api/costs, /api/policies,
 * /api/events, /api/governance/trust); integrity never trusted from a flag.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowsClockwise,
  CaretLeft,
  Copy,
  ShieldWarning,
  ArrowUpRight,
  Pulse,
  Scales,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusGlyph, type GlyphState } from "@/components/console/status-glyph";
import { AgentMark } from "@/components/console/agent-mark";
import { Tag, type TagHue } from "@/components/console/tag";
import { BarTrendChart, type ChartPoint } from "@/components/console/chart";
import { OutcomeBadge, type GuardRule } from "../../../governance/rules/shared";
import { buildRuns } from "../../../runs";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { fmtTime, fmtDuration, summarize } from "@/lib/event-format";
import { fmtUsd, fmtTokens } from "@/lib/cost";
import { cn } from "@/lib/utils";
import type { AgentEvent } from "../../../types";

const POLL_MS = 8000;
const RECENT = 50;
const CHART_BUCKETS = 20;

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

function tierHue(tier: string | undefined | null): TagHue {
  switch (tier) {
    case "principal":
      return "indigo";
    case "trusted":
      return "mint";
    case "supervised":
      return "sky";
    case "untrusted":
      return "rose";
    default:
      return "indigo";
  }
}

/** event status → glyph (a status mark, NOT an integrity verdict — failed has no
 *  glyph so it reads neutral + a quiet "failed" word; red stays reserved for the
 *  integrity break in the header). */
function statusGlyph(status: string): GlyphState {
  if (status === "completed") return "verified";
  if (status === "blocked") return "blocked";
  if (status === "pending") return "pending";
  return "neutral";
}

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "activity", label: "Activity" },
  { key: "governance", label: "Governance" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

export function AgentDetail({ agentId }: { agentId: string }) {
  const [summary, setSummary] = useState<AgentSummary | null>(null);
  const [cost, setCost] = useState<CostTotals["totals"] | null>(null);
  const [rules, setRules] = useState<GuardRule[] | null>(null);
  const [events, setEvents] = useState<AgentEvent[] | null>(null);
  const [trust, setTrust] = useState<TrustInfo | null>(null);
  const [tab, setTab] = useState<TabKey>("overview");

  const enc = encodeURIComponent(agentId);
  const eventsHref = `/console/monitor/events?agent=${enc}`;
  // Back returns to the list with this agent re-selected (sticky selection).
  const backHref = `/console/monitor/agents?agent=${enc}`;

  const load = useCallback(async () => {
    try {
      const [agentsRes, costRes, polRes, evRes, trustRes] = await Promise.all([
        fetch(`/api/agents?account_id=${encodeURIComponent(ACCOUNT)}`, { cache: "no-store" }),
        // 30d window: Events/Runs are lifetime counts, so the money next to them
        // must cover a real span too — the API's 24h default reads "$0" beside
        // "725 events", which looks broken rather than quiet.
        fetch(`/api/costs?account_id=${encodeURIComponent(ACCOUNT)}&agent_id=${enc}&range=30d`, {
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
  const state = summary?.integrity.state;

  return (
    <div className="flex h-full flex-col">
      {/* Toolbar — back + refresh; identity lives in the facts pane. */}
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-4">
        <Link
          href={backHref}
          className="ui-tap -ml-1 flex h-7 items-center gap-1 rounded-md pl-1.5 pr-2.5 text-[12px] text-muted outline-none hover:bg-foreground/[0.04] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          <CaretLeft size={14} weight="bold" />
          Agents
        </Link>
        <span className="text-border-strong">/</span>
        <span className="truncate text-[12.5px] text-foreground">{agentId}</span>
        <button
          onClick={() => void load()}
          aria-label="Refresh"
          className="ui-tap ml-auto grid h-7 w-7 place-items-center rounded-md text-muted outline-none hover:bg-foreground/[0.04] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          <ArrowsClockwise size={14} />
        </button>
      </div>

      {/* The record: content (left) │ properties rail (right) — the Linear
          issue-detail anatomy; both scroll independently. */}
      <div className="flex min-h-0 flex-1">
        {/* ── CONTENT: identity header + tabs + panels ───────────────────── */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {/* Identity leads the PAGE (Linear puts the title in the content
              column, not the rail): quiet mark, name as H1, verdict beside. */}
          <div className="flex shrink-0 items-center gap-3 px-6 pb-1 pt-5">
            <AgentMark id={agentId} className="h-8 w-8 rounded-lg text-[13px]" />
            <h1 className="truncate text-[16px] font-semibold tracking-[-0.01em] text-foreground">
              {agentId}
            </h1>
            {state === "tampered" ? (
              <span className="flex items-center gap-1 text-[12px] font-medium text-tampered">
                <ShieldWarning size={13} weight="fill" />
                {fmtInt(tampered)} tampered
              </span>
            ) : state === "verified" ? (
              <span className="flex items-center gap-1.5 text-[12px] text-muted">
                <StatusGlyph state="verified" dense tooltip={false} />
                Verified
              </span>
            ) : (
              <span className="text-[12px] text-muted">Verifying…</span>
            )}
          </div>

          <div role="tablist" aria-label="Agent views" className="flex h-10 shrink-0 items-end gap-1 border-b border-border px-4">
            {TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={tab === t.key}
                onClick={() => setTab(t.key)}
                className={cn(
                  "ui-tap relative flex h-10 items-center rounded-t px-3 text-[12.5px] outline-none focus-visible:ring-2 focus-visible:ring-accent/50",
                  tab === t.key
                    ? "font-medium text-foreground"
                    : "text-muted hover:text-foreground",
                )}
              >
                {t.label}
                {/* The underline carries selection (the reference tab grammar). */}
                {tab === t.key && (
                  <span aria-hidden className="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-accent" />
                )}
              </button>
            ))}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {tab === "overview" && (
              <OverviewTab
                summary={summary}
                cost={cost}
                events={events}
                runs={runs}
                loading={loading}
                eventsHref={eventsHref}
              />
            )}
            {tab === "activity" && <ActivityTab events={events} eventsHref={eventsHref} />}
            {tab === "governance" && <GovernanceTab trust={trust} rules={rules} />}
          </div>
        </div>

        {/* ── PROPERTIES RAIL (right, the Linear register): sectioned groups
            with quiet headers, not one flat fact table. ───────────────────── */}
        <aside className="hidden w-[280px] shrink-0 flex-col gap-5 overflow-y-auto border-l border-border px-5 py-4 md:flex">
          <RailSection label="Properties">
            <FactRow label="Trust tier">
              <Tag hue={tierHue(trust?.tier)}>{TIER_LABEL[trust?.tier ?? ""] ?? "Trusted"}</Tag>
              {trust?.suspended && (
                <span className="text-[11px] font-medium text-tampered">suspended</span>
              )}
            </FactRow>
            <FactRow label="In tier">
              <FactValue loading={loading}>
                {trust?.time_in_tier_days != null ? `${trust.time_in_tier_days}d` : "—"}
              </FactValue>
            </FactRow>
            <FactRow label="Incidents">
              <FactValue
                loading={loading}
                className={trust && trust.incidents > 0 ? "font-medium text-tampered" : undefined}
              >
                {trust ? fmtInt(trust.incidents) : "—"}
              </FactValue>
            </FactRow>
          </RailSection>

          <RailSection label="Stats">
            <FactRow label="Runs">
              <FactValue loading={loading}>{summary ? fmtInt(summary.sessions) : "—"}</FactValue>
            </FactRow>
            <FactRow label="Events">
              <FactValue loading={loading}>{summary ? fmtInt(summary.total) : "—"}</FactValue>
            </FactRow>
            <FactRow label="Blocked">
              <FactValue loading={loading}>
                {summary ? (summary.blocked > 0 ? fmtInt(summary.blocked) : "—") : "—"}
              </FactValue>
            </FactRow>
            <FactRow label="Last active">
              <FactValue loading={loading}>
                {summary ? fmtTime(summary.last_active) : "—"}
              </FactValue>
            </FactRow>
          </RailSection>

          <RailSection label="Identifier">
            <CopyId id={agentId} />
          </RailSection>
        </aside>
      </div>
    </div>
  );
}

/* ── properties-rail grammar (Linear's sectioned rail) ──────────────────── */

function RailSection({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col">
      <h3 className="pb-1 text-[11px] font-medium uppercase tracking-wide text-faint">{label}</h3>
      <dl className="flex flex-col">{children}</dl>
    </section>
  );
}

/* The agent id as a copyable chip — the one action a properties rail earns
 * (Linear's "URL copied to clipboard" register: quiet toast confirms). */
function CopyId({ id }: { id: string }) {
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(id);
          toast("Copied to clipboard", { description: id });
        } catch {
          toast.error("Couldn't copy");
        }
      }}
      title="Copy agent id"
      className="ui-tap group mt-0.5 flex h-8 min-w-0 items-center gap-2 rounded-md border border-border bg-inset px-2.5 text-left outline-none hover:border-border-strong focus-visible:ring-2 focus-visible:ring-accent/50"
    >
      <code className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-secondary">{id}</code>
      <Copy size={13} className="shrink-0 text-faint transition-colors group-hover:text-foreground" />
    </button>
  );
}

function FactRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-[32px] items-center justify-between gap-3">
      <dt className="shrink-0 text-[12px] text-muted">{label}</dt>
      <dd className="flex min-w-0 items-center justify-end gap-1.5">{children}</dd>
    </div>
  );
}

function FactValue({
  children,
  loading,
  className,
}: {
  children: React.ReactNode;
  loading?: boolean;
  className?: string;
}) {
  if (loading) return <Skeleton className="h-3.5 w-12" />;
  return (
    <span className={cn("truncate text-[12.5px] tabular-nums text-foreground", className)}>
      {children}
    </span>
  );
}

/* ── shared card grammar (the record-home register) ─────────────────────── */

function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("min-w-0 rounded-surface border border-border bg-card", className)}>
      {children}
    </section>
  );
}

function CardHeader({
  label,
  href,
  hrefLabel = "View all",
}: {
  label: string;
  href?: string;
  hrefLabel?: string;
}) {
  return (
    <div className="flex h-10 items-center justify-between gap-3 border-b border-border px-4">
      <span className="text-[12.5px] font-medium text-foreground">{label}</span>
      {href && (
        <Link
          href={href}
          className="inline-flex items-center gap-1 rounded text-[12px] font-medium text-accent outline-none transition-colors duration-150 hover:text-accent/80 focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          {hrefLabel}
          <ArrowUpRight size={13} />
        </Link>
      )}
    </div>
  );
}

/* ── OVERVIEW tab ───────────────────────────────────────────────────────── */

function OverviewTab({
  summary,
  cost,
  events,
  runs,
  loading,
  eventsHref,
}: {
  summary: AgentSummary | null;
  cost: CostTotals["totals"] | null;
  events: AgentEvent[] | null;
  runs: ReturnType<typeof buildRuns>;
  loading: boolean;
  eventsHref: string;
}) {
  const chartData = useMemo<ChartPoint[]>(() => {
    if (!events || events.length === 0) return [];
    return bucketEvents(events, CHART_BUCKETS).map((b) => ({
      t: new Date(b.start).toISOString(),
      value: b.count,
    }));
  }, [events]);
  const spanMs =
    chartData.length > 1
      ? new Date(chartData[chartData.length - 1].t).getTime() - new Date(chartData[0].t).getTime()
      : 0;
  const fmtX = spanMs > 48 * 3600_000 ? fmtDay : fmtHM;

  return (
    <div className="flex w-full flex-col gap-6 px-6 py-6">
      {/* Highlights — the four numbers an operator quotes. */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <HighlightCard label="Events" value={summary ? fmtInt(summary.total) : null} href={eventsHref} />
        <HighlightCard label="Runs" value={summary ? fmtInt(summary.sessions) : null} href={eventsHref} />
        <HighlightCard
          label="Cost · 30d"
          value={cost ? fmtUsd(cost.costUsd) : loading ? null : "$0"}
          href="/console/monitor/costs"
        />
        <HighlightCard
          label="Tokens · 30d"
          value={cost ? fmtTokens(cost.totalTokens) : loading ? null : "0"}
          href="/console/monitor/costs"
        />
      </div>

      {/* The shape of its recent work. */}
      <Card>
        <div className="flex items-baseline justify-between gap-3 px-4 pt-3.5">
          <span className="text-[12.5px] font-medium text-foreground">Activity</span>
          <span className="text-[11.5px] text-faint">
            Recent {fmtInt(events?.length ?? 0)} events
          </span>
        </div>
        <div className="px-2 pb-2 pt-3">
          {events === null ? (
            <Skeleton className="mx-2 h-[140px]" />
          ) : chartData.length === 0 ? (
            <div className="grid h-[140px] place-items-center text-[12.5px] text-muted">
              No recent activity.
            </div>
          ) : (
            <BarTrendChart
              data={chartData}
              height={140}
              formatX={fmtX}
              formatValue={(n) => `${fmtInt(n)} events`}
              formatTick={(n) => fmtInt(n)}
              ariaLabel="This agent's event volume"
            />
          )}
        </div>
      </Card>

      {/* Recent runs — rows LINK to the run deep-dive (never rebuild run UI). */}
      <Card>
        <CardHeader label="Recent runs" href={eventsHref} />
        {events === null ? (
          <RowSkeletons n={3} />
        ) : runs.length === 0 ? (
          <EmptyLine icon={<Pulse size={16} />} text="No runs yet." />
        ) : (
          <div className="flex flex-col divide-y divide-border">
            {runs.slice(0, 6).map((run) => (
              <Link
                key={run.key}
                href={
                  run.by_session ? `/console/monitor/runs/${encodeURIComponent(run.id)}` : eventsHref
                }
                className="ui-tap flex items-center gap-3 px-4 py-2.5 outline-none hover:bg-foreground/[0.025] focus-visible:bg-foreground/[0.04]"
              >
                <span className="shrink-0 text-[11.5px] tabular-nums text-faint">
                  {fmtTime(run.started_at)}
                </span>
                <span className="min-w-0 flex-1 truncate text-[13px] text-secondary">
                  {run.events.length} event{run.events.length === 1 ? "" : "s"}
                </span>
                <span className="flex shrink-0 items-center gap-3 text-[12px] tabular-nums text-muted">
                  {run.blocked > 0 && <span>{run.blocked} blocked</span>}
                  {run.failed > 0 && <span>{run.failed} failed</span>}
                  <span>{fmtDuration(run.started_at, run.ended_at)}</span>
                </span>
              </Link>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

function HighlightCard({
  label,
  value,
  href,
}: {
  label: string;
  value: string | null;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="ui-tap flex min-w-0 flex-col gap-2 rounded-surface border border-border bg-card p-4 outline-none hover:border-border-strong focus-visible:ring-2 focus-visible:ring-accent/50"
    >
      <span className="text-[12px] text-muted">{label}</span>
      {value === null ? (
        <Skeleton className="h-6 w-14" />
      ) : (
        <span className="text-[20px] font-semibold leading-none tracking-[-0.01em] tabular-nums text-foreground">
          {value}
        </span>
      )}
    </Link>
  );
}

/* ── ACTIVITY tab ───────────────────────────────────────────────────────── */

function ActivityTab({
  events,
  eventsHref,
}: {
  events: AgentEvent[] | null;
  eventsHref: string;
}) {
  return (
    <div className="w-full px-6 py-6">
      <Card>
        <CardHeader label="Recent activity" href={eventsHref} hrefLabel="Open in Activity" />
        {events === null ? (
          <RowSkeletons n={8} />
        ) : events.length === 0 ? (
          <EmptyLine icon={<Pulse size={16} />} text="No activity yet." />
        ) : (
          <div className="flex flex-col divide-y divide-border">
            {events.map((e) => (
              <Link
                key={e.id}
                href={eventsHref}
                className="ui-tap flex items-center gap-3 px-4 py-2.5 outline-none hover:bg-foreground/[0.025] focus-visible:bg-foreground/[0.04]"
              >
                <StatusGlyph state={statusGlyph(e.status)} dense />
                <span className="min-w-0 flex-1 truncate text-[13px] text-secondary">
                  {summarize(e)}
                </span>
                <span className="flex shrink-0 items-center gap-2.5">
                  {e.status !== "completed" && (
                    <span className="text-[12px] text-muted">{e.status}</span>
                  )}
                  <Tag mono>{e.action_type}</Tag>
                  <span className="text-[11.5px] tabular-nums text-faint">
                    {fmtTime(e.timestamp)}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

/* ── GOVERNANCE tab ─────────────────────────────────────────────────────── */

function GovernanceTab({ trust, rules }: { trust: TrustInfo | null; rules: GuardRule[] | null }) {
  return (
    <div className="grid w-full grid-cols-1 gap-3 px-6 py-6 lg:grid-cols-2">
      <Card>
        <CardHeader label="Trust tier" href="/console/governance/tiers" hrefLabel="Manage" />
        <div className="flex flex-col gap-3 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Tag hue={tierHue(trust?.tier)}>{TIER_LABEL[trust?.tier ?? ""] ?? "Trusted"}</Tag>
            {trust && !trust.assigned && <span className="text-[11px] text-faint">default</span>}
            {trust?.suspended && (
              <span className="text-[11px] font-medium text-tampered">suspended</span>
            )}
          </div>
          <dl className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-[12px] text-muted">In tier</dt>
              <dd className="text-[12.5px] tabular-nums text-foreground">
                {trust?.time_in_tier_days != null ? `${trust.time_in_tier_days}d` : "—"}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-[12px] text-muted">Incidents</dt>
              <dd
                className={cn(
                  "text-[12.5px] tabular-nums text-foreground",
                  trust && trust.incidents > 0 && "font-medium text-tampered",
                )}
              >
                {trust ? fmtInt(trust.incidents) : "0"}
              </dd>
            </div>
          </dl>
          {trust && trust.history.length > 0 && (
            <div className="flex flex-col gap-2.5 border-l border-border pl-3">
              {trust.history
                .slice()
                .reverse()
                .slice(0, 5)
                .map((h, i) => (
                  <div key={i} className="flex flex-col gap-0.5">
                    <span className="text-[12px] text-foreground">
                      {h.previous ? `${TIER_LABEL[h.previous] ?? h.previous} → ` : ""}
                      <span className="font-medium">{TIER_LABEL[h.tier] ?? h.tier}</span>
                    </span>
                    <span className="text-[11px] text-faint">
                      {fmtTime(h.at)}
                      {h.reason ? ` · ${h.reason}` : ""}
                    </span>
                  </div>
                ))}
            </div>
          )}
        </div>
      </Card>

      <Card>
        <CardHeader label="Rules affecting" href="/console/governance/rules" hrefLabel="Manage" />
        {rules === null ? (
          <RowSkeletons n={3} />
        ) : rules.length === 0 ? (
          <p className="flex items-center gap-2 p-4 text-[12.5px] text-muted">
            <Scales size={15} className="text-faint" />
            No rules apply.
          </p>
        ) : (
          <div className="flex flex-col divide-y divide-border">
            {rules.map((r) => (
              <div key={r.id} className="flex items-center gap-2 px-4 py-2.5">
                <OutcomeBadge outcome={r.outcome} />
                <span className="min-w-0 flex-1 truncate font-mono text-[12px] text-secondary">
                  {r.action_type}
                </span>
                {r.agent_id ? (
                  <span className="shrink-0 text-[10px] uppercase tracking-wide text-faint">
                    scoped
                  </span>
                ) : null}
                {!r.enabled && (
                  <span className="shrink-0 text-[10px] uppercase tracking-wide text-faint">
                    off
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

/* ── shared bits ────────────────────────────────────────────────────────── */

function RowSkeletons({ n }: { n: number }) {
  return (
    <div className="flex flex-col gap-2.5 p-4">
      {Array.from({ length: n }).map((_, i) => (
        <Skeleton key={i} className="h-4 w-full max-w-[320px]" />
      ))}
    </div>
  );
}

function EmptyLine({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <div className="flex items-center gap-2.5 p-4 text-[13px] text-muted">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-border text-faint">
        {icon}
      </span>
      {text}
    </div>
  );
}

function bucketEvents(events: AgentEvent[], n: number): { count: number; start: number }[] {
  const times = events
    .map((e) => new Date(e.timestamp).getTime())
    .filter((t) => Number.isFinite(t));
  if (times.length === 0) return [];
  const min = Math.min(...times);
  const max = Math.max(...times);
  const width = Math.max((max - min) / n, 1);
  const buckets = Array.from({ length: n }, (_, i) => ({ count: 0, start: min + i * width }));
  for (const t of times) {
    let idx = Math.floor((t - min) / width);
    if (idx >= n) idx = n - 1;
    if (idx < 0) idx = 0;
    buckets[idx]!.count += 1;
  }
  return buckets;
}

function fmtHM(iso: string): string {
  const d = new Date(iso);
  const p = (x: number) => String(x).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}`;
}

function fmtDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function fmtInt(n: number): string {
  return n.toLocaleString("en-US");
}

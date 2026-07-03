"use client";

/*
 * OVERVIEW. The console home (default landing): status-first, dense, grounded,
 * all on the page ground (no boxed cards). Identity row, then the KPI status
 * strip, the activity chart, the action/outcome mix, recent activity, and a
 * get-connected block until the workspace has agents.
 *
 * All data is read-only via existing APIs (/api/agents, /api/events, /api/approvals,
 * /api/costs)
 * and recomputed/aggregated client-side; integrity is never trusted from a flag.
 * Live via Supabase Realtime with a slow poll fallback. Skeletons, not spinners.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Pulse, ArrowUpRight, Plug, BookOpen, Check, X } from "@phosphor-icons/react";
import { Skeleton } from "@/components/ui/skeleton";
import { PageTitle, SectionLabel } from "@/components/ui/typography";
import { type Status } from "@/components/badges";
import { PillLabel } from "@/components/console/pill";
import { ListProps, ListRow, ListView, Prop } from "@/components/console/list";
import { Button } from "@/components/ui/button";
import { TermTooltip } from "@/components/console/info-hint";
import { getBrowserSupabase } from "@/lib/supabase-browser";
import { fmtTime, summarize } from "@/lib/event-format";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { useWorkspace } from "@/lib/workspace";
import { cn } from "@/lib/utils";
import type { AgentEvent } from "./types";
import { ruleLead, ageSince, type Approval } from "./monitor/approvals/approval-card";

const POLL_MS = 8000;
const RECENT_LIMIT = 8;
// A bounded recent window powers the activity chart + the action/outcome mix.
const WINDOW_LIMIT = 500;
const ACTIVITY_BUCKETS = 28;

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
  const { workspace } = useWorkspace();
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [held, setHeld] = useState<Approval[]>([]);
  const [recent, setRecent] = useState<AgentEvent[] | null>(null);
  const [recentWindow, setRecentWindow] = useState<AgentEvent[] | null>(null);
  const [atomicAppend, setAtomicAppend] = useState<true | false | "fallback-enabled" | null>(null);

  useEffect(() => {
    fetch("/api/health", { cache: "no-store" })
      .then((r) => r.json())
      .then((h) => setAtomicAppend(h.atomic_append ?? null))
      .catch(() => {});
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
        fetch(`/api/events?account_id=${encodeURIComponent(ACCOUNT)}&limit=${WINDOW_LIMIT}`, {
          cache: "no-store",
        }),
        fetch(`/api/approvals?account_id=${encodeURIComponent(ACCOUNT)}`, { cache: "no-store" }),
        // 30d so the headline Spend reflects real usage (matches the Costs page);
        // a bare /api/costs defaults to 24h and reads $0.00 whenever today is quiet.
        fetch(`/api/costs?account_id=${encodeURIComponent(ACCOUNT)}&range=30d`, { cache: "no-store" }),
      ]);
      const agentsData = await agentsRes.json();
      const todayData = await todayRes.json();
      const recentData = await recentRes.json();
      const approvalsData = await approvalsRes.json();
      const costsData = await costsRes.json();

      const agents: AgentRow[] = agentsData.agents ?? [];
      const dayAgo = Date.now() - 24 * 60 * 60_000;

      setHeld(approvalsData.approvals ?? []);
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
      const windowEvents: AgentEvent[] = recentData.events ?? [];
      setRecentWindow(windowEvents);
      setRecent(windowEvents.slice(0, RECENT_LIMIT));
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

  // Decide a held action from the home, same endpoint as the Approvals page.
  // Optimistic removal; a failed POST just resyncs from the server.
  const [deciding, setDeciding] = useState<string | null>(null);
  const decide = useCallback(
    async (item: Approval, decision: "approve" | "deny") => {
      setDeciding(item.id);
      setHeld((prev) => prev.filter((a) => a.id !== item.id));
      setMetrics((prev) => (prev ? { ...prev, pending: Math.max(0, prev.pending - 1) } : prev));
      try {
        const res = await fetch("/api/approvals", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ event_id: item.id, decision, account_id: ACCOUNT }),
        });
        if (!res.ok) void load();
      } catch {
        void load();
      } finally {
        setDeciding(null);
      }
    },
    [load],
  );

  return (
    <div className="flex h-full flex-col">
      {/* Toolbar */}
      <div className="flex h-12 shrink-0 items-center border-b border-border px-8">
        <span className="text-[13px] font-medium text-foreground">Overview</span>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-8 px-8 py-7">
          {/* Identity row */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-2">
            <div>
              <PageTitle>{workspace.name}</PageTitle>
              <HealthLine
                loading={loading}
                pending={metrics?.pending ?? 0}
                tampered={tampered}
              />
            </div>
          </div>

          {/* Status strip: one calm row of metrics on the page ground (no boxed
              grid). Each metric links into its detail view; numbers stay neutral,
              color lives only in the leading dot or the small sub-line, never on
              the value itself. */}
          <div className="grid grid-cols-2 gap-x-6 gap-y-6 px-2 sm:grid-cols-3 lg:grid-cols-6">
              {/* The health line above is the ONE alarm home; these stay quiet
                  numbers (a status dot at most) so no alert is voiced twice. */}
              <Stat
                label="Pending approvals"
                term="pending approvals"
                value={metrics ? fmtInt(metrics.pending) : ""}
                dotClass={metrics && metrics.pending > 0 ? "bg-pending" : undefined}
                href="/console/monitor/approvals"
                loading={loading}
              />
              <Stat
                label="Blocked"
                term="blocked"
                value={metrics ? fmtInt(metrics.blocked) : ""}
                dotClass={metrics && metrics.blocked > 0 ? "bg-blocked" : undefined}
                href="/console/monitor/events?status=blocked"
                loading={loading}
              />
              <Stat
                label="Events today"
                term="step"
                value={metrics ? fmtInt(metrics.eventsToday) : ""}
                href="/console/monitor/events"
                loading={loading}
              />
              <Stat
                label="Active agents"
                term="active agents"
                value={metrics ? fmtInt(metrics.activeAgents) : ""}
                sub="last 24h"
                href="/console/monitor/agents"
                loading={loading}
              />
              <Stat
                label="Verified"
                term="verified"
                value={metrics ? fmtInt(metrics.integrityChecked - metrics.integrityTampered) : ""}
                dotClass={tampered > 0 ? "bg-tampered" : undefined}
                sub={metrics ? `of ${fmtInt(metrics.integrityChecked)} checked` : undefined}
                href={tampered > 0 ? "/console/monitor/events?integrity=tampered" : "/console/monitor/agents"}
                loading={loading}
              />
              <Stat
                label="Spend"
                term="spend"
                value={metrics ? fmtUsd(metrics.spendUsd) : ""}
                sub={
                  metrics
                    ? metrics.modelCalls > 0
                      ? `${fmtInt(metrics.modelCalls)} calls · 30d`
                      : "no spend in 30d"
                    : undefined
                }
                href="/console/monitor/costs"
                loading={loading}
              />
          </div>

          {/* Act from home: the top of the approval queue, decidable inline.
              Only exists while something actually waits on a human. */}
          {held.length > 0 && (
            <DecisionQueue held={held} busyId={deciding} onDecide={decide} />
          )}

          {/* Activity over time: the signature view of the home page. */}
          <ActivityChart events={recentWindow} />

          {/* Mix breakdowns: what the agents did and how it resolved. */}
          <div className="grid grid-cols-1 gap-x-10 gap-y-8 lg:grid-cols-2">
            <ActionMix events={recentWindow} />
            <OutcomeMix events={recentWindow} />
          </div>

          {/* Recent activity */}
          <RecentActivity events={recent} />

          {/* Get connected: only until the workspace has agents. */}
          {showGetConnected && <GetConnected />}
        </div>
      </div>

      {/* Bottom status bar. No "Live" pill (LAYOUT.md): demonstrate liveness by
          letting the numbers update, never by announcing it. */}
      <div className="flex h-9 shrink-0 items-center gap-2.5 border-t border-border px-8 text-[12px] text-muted">
        <span className="tabular-nums">
          {metrics ? `${fmtInt(metrics.eventsToday)} events today` : "…"}
        </span>
        {atomicAppend !== null && atomicAppend !== true && (
          <>
            <span className="text-border-strong">·</span>
            <span className="rounded border border-pending/40 bg-pending/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-pending">
              {atomicAppend === "fallback-enabled"
                ? "Non-atomic appends enabled"
                : "Atomic append unavailable"}
            </span>
          </>
        )}
      </div>
    </div>
  );
}

/* One plain sentence of workspace health, directly under the title. Calm when
 * nothing needs attention; the worrying parts link to their filtered view. */
function HealthLine({
  loading,
  pending,
  tampered,
}: {
  loading: boolean;
  pending: number;
  tampered: number;
}) {
  if (loading) {
    return <Skeleton className="mt-1.5 h-3.5 w-64" />;
  }
  if (pending === 0 && tampered === 0) {
    return <p className="mt-0.5 text-[13px] text-muted">All agents operating normally.</p>;
  }
  const parts: React.ReactNode[] = [];
  if (pending > 0) {
    parts.push(
      <Link
        key="pending"
        href="/console/monitor/approvals"
        className="font-medium text-pending underline-offset-2 hover:underline"
      >
        {fmtInt(pending)} action{pending === 1 ? "" : "s"} need your review
      </Link>,
    );
  }
  if (tampered > 0) {
    parts.push(
      <Link
        key="tampered"
        href="/console/monitor/events?integrity=tampered"
        className="font-medium text-tampered underline-offset-2 hover:underline"
      >
        {fmtInt(tampered)} integrity issue{tampered === 1 ? "" : "s"}
      </Link>,
    );
  }
  return (
    <p className="mt-0.5 text-[13px] text-muted">
      {parts.map((p, i) => (
        <span key={i}>
          {i > 0 && <span className="px-1 text-border-strong">·</span>}
          {p}
        </span>
      ))}
    </p>
  );
}

const STATUS_PILL: Partial<Record<Status, { label: string; dot: string }>> = {
  completed: { label: "Completed", dot: "bg-verified" },
  blocked: { label: "Blocked", dot: "bg-blocked" },
  pending: { label: "Pending", dot: "bg-pending" },
  failed: { label: "Failed", dot: "bg-failed" },
};

function StatusPill({ status }: { status: Status }) {
  const m = STATUS_PILL[status];
  return <PillLabel label={m?.label ?? status} dotClassName={m?.dot ?? "bg-muted"} />;
}

/* The act-from-home queue: the first few held actions, decidable inline with the
 * SAME dual-register grammar as the Approvals page — the plain-language
 * consequence leads ("$25,000 is above your $1,000 approval limit."), the
 * machine detail supports quietly in mono beneath. Full context (blast radius,
 * reversibility, trust) stays one click away on the Approvals page. */
const QUEUE_LIMIT = 3;

function DecisionQueue({
  held,
  busyId,
  onDecide,
}: {
  held: Approval[];
  busyId: string | null;
  onDecide: (item: Approval, decision: "approve" | "deny") => void;
}) {
  const shown = held.slice(0, QUEUE_LIMIT);
  const more = held.length - shown.length;
  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-3 px-2">
        <SectionLabel>Needs your decision</SectionLabel>
        <Link
          href="/console/monitor/approvals"
          className="inline-flex items-center gap-1 rounded text-[12px] font-medium text-accent outline-none transition-colors duration-150 hover:text-accent/80 focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          {more > 0 ? `View all ${fmtInt(held.length)}` : "Open approvals"}
          <ArrowUpRight size={14} />
        </Link>
      </div>
      <ListView>
        {shown.map((item) => (
          <ListRow key={item.id}>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] text-foreground">{ruleLead(item)}</p>
              <p className="mt-0.5 truncate font-mono text-[11.5px] tabular-nums text-muted">
                {item.tool_name ?? item.action_type} · {item.agent_id} ·{" "}
                {ageSince(new Date(item.timestamp).getTime())}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Button
                variant="danger"
                size="sm"
                disabled={busyId === item.id}
                onClick={() => onDecide(item, "deny")}
              >
                <X size={14} weight="bold" /> Deny
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={busyId === item.id}
                onClick={() => onDecide(item, "approve")}
              >
                <Check size={14} weight="bold" /> Approve
              </Button>
            </div>
          </ListRow>
        ))}
      </ListView>
    </section>
  );
}

function RecentActivity({ events }: { events: AgentEvent[] | null }) {
  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-3 px-2">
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
        <div className="flex flex-col gap-2.5 px-2 py-1">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-6 w-full" />
          ))}
        </div>
      ) : events.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-12 text-center">
          <span className="grid h-9 w-9 place-items-center rounded-md border border-border text-faint">
            <Pulse size={16} />
          </span>
          <p className="text-[13px] font-medium text-foreground">No activity yet</p>
          <p className="text-[12.5px] text-muted">
            Connect an agent and its actions will stream in here.
          </p>
        </div>
      ) : (
        <ListView>
          {events.map((e) => (
            <ListRow key={e.id} href={`/console/monitor/events?event=${encodeURIComponent(e.id)}`}>
              <div className="flex min-w-0 flex-1 items-center gap-3 lg:min-h-[24px]">
                <span className="shrink-0 font-mono text-[12px] tabular-nums text-faint">
                  {fmtTime(e.timestamp)}
                </span>
                <span className="hidden max-w-[150px] shrink-0 truncate font-mono text-[12px] text-secondary sm:block">
                  {e.agent_id}
                </span>
                <span className="min-w-0 flex-1 truncate text-[13px] text-muted">{summarize(e)}</span>
              </div>
              <ListProps>
                <Prop mono priority="md" className="text-secondary">
                  {e.action_type}
                </Prop>
                <StatusPill status={e.status as Status} />
              </ListProps>
            </ListRow>
          ))}
        </ListView>
      )}
    </section>
  );
}

/* Activity over time.
 * The signature view of the home: events bucketed across the recent window
 * into a calm, monochrome bar chart. Hovering a bar reads out its count and
 * time. No fills beyond foreground tints, so it stays on the clean vibe. */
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

function fmtHM(ms?: number): string {
  if (ms == null) return "";
  const d = new Date(ms);
  const p = (x: number) => String(x).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}`;
}

function ActivityChart({ events }: { events: AgentEvent[] | null }) {
  const [hover, setHover] = useState<number | null>(null);
  const buckets = useMemo(() => (events ? bucketEvents(events, ACTIVITY_BUCKETS) : []), [events]);
  const max = Math.max(1, ...buckets.map((b) => b.count));
  const total = buckets.reduce((n, b) => n + b.count, 0);
  const nonEmpty = buckets.filter((b) => b.count > 0).length;
  const active = hover != null ? buckets[hover] : null;
  // A trend needs spread. Two shapes read as "broken" rather than informative:
  //   • too few events (a handful of stubs), or
  //   • a degenerate distribution where the whole window is crammed into one or
  //     two buckets (a lone tall bar beside flat dashes — a historical burst).
  // In both cases render a calm baseline and state the count plainly instead.
  const maxShare = total > 0 ? max / total : 0;
  const thin = total > 0 && total < 12;
  const degenerate = total >= 12 && (nonEmpty <= 2 || maxShare > 0.6);
  const sparse = thin || degenerate;

  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-3 px-2">
        <SectionLabel>Activity</SectionLabel>
        <span className="font-mono text-[11px] tabular-nums text-faint">
          {active
            ? `${fmtInt(active.count)} events · ${fmtHM(active.start)}`
            : `${fmtInt(total)} events in window`}
        </span>
      </div>
      <div className="px-2">
        {events === null ? (
          <Skeleton className="h-28 w-full" />
        ) : total === 0 ? (
          <div className="flex h-28 items-center justify-center text-[13px] text-muted">
            No activity in the recent window
          </div>
        ) : sparse ? (
          <div className="flex h-28 flex-col items-center justify-center gap-3">
            <div className="flex h-10 w-full items-end gap-[3px]" aria-hidden>
              {Array.from({ length: ACTIVITY_BUCKETS }).map((_, i) => (
                <div key={i} className="h-1 flex-1 rounded-sm bg-foreground/[0.08]" />
              ))}
            </div>
            <span className="text-[12.5px] text-muted">
              {thin
                ? `Collecting events… ${fmtInt(total)} so far`
                : `${fmtInt(total)} events, clustered in a short window`}
            </span>
          </div>
        ) : (
          <>
            <div className="flex h-28 items-end gap-[3px]" onMouseLeave={() => setHover(null)}>
              {buckets.map((b, i) => (
                <div
                  key={i}
                  className="flex h-full flex-1 items-end"
                  onMouseEnter={() => setHover(i)}
                >
                  <div
                    className={cn(
                      "w-full rounded-sm transition-colors duration-100",
                      hover === i ? "bg-foreground/70" : "bg-foreground/15",
                    )}
                    style={{ height: `${Math.max(3, (b.count / max) * 100)}%` }}
                  />
                </div>
              ))}
            </div>
            <div className="mt-2 flex justify-between font-mono text-[10.5px] tabular-nums text-faint">
              <span>{fmtHM(buckets[0]?.start)}</span>
              <span>{fmtHM(buckets[buckets.length - 1]?.start)}</span>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

/* Mix breakdowns. */
function topCounts(events: AgentEvent[], key: (e: AgentEvent) => string, n: number) {
  const m = new Map<string, number>();
  for (const e of events) {
    const k = key(e) || "unknown";
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return Array.from(m.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, n);
}

function ActionMix({ events }: { events: AgentEvent[] | null }) {
  const rows = useMemo(() => topCounts(events ?? [], (e) => e.action_type, 6), [events]);
  const max = Math.max(1, ...rows.map((r) => r.count));

  return (
    <section className="flex flex-col gap-2.5">
      <div className="px-2">
        <SectionLabel>By action</SectionLabel>
      </div>
      <div className="flex-1 px-2">
        {events === null ? (
          <div className="flex flex-col gap-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-4 w-full" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="py-8 text-center text-[13px] text-muted">No actions yet</div>
        ) : (
          <div className="flex flex-col gap-2.5">
            {rows.map((r) => (
              <div key={r.label} className="flex items-center gap-3">
                <span className="w-[120px] shrink-0 truncate font-mono text-[12px] text-secondary">
                  {r.label}
                </span>
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-foreground/[0.06]">
                  <span
                    className="block h-full rounded-full bg-foreground/35"
                    style={{ width: `${(r.count / max) * 100}%` }}
                  />
                </span>
                <span className="w-10 shrink-0 text-right font-mono text-[12px] tabular-nums text-foreground">
                  {fmtInt(r.count)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

const OUTCOME_META: { key: Status; label: string; color: string }[] = [
  { key: "completed", label: "Completed", color: "bg-verified" },
  { key: "blocked", label: "Blocked", color: "bg-blocked" },
  { key: "pending", label: "Pending", color: "bg-pending" },
  { key: "failed", label: "Failed", color: "bg-failed" },
];

function OutcomeMix({ events }: { events: AgentEvent[] | null }) {
  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const e of events ?? []) m[e.status] = (m[e.status] ?? 0) + 1;
    return m;
  }, [events]);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  return (
    <section className="flex flex-col gap-2.5">
      <div className="px-2">
        <SectionLabel>By outcome</SectionLabel>
      </div>
      <div className="flex-1 px-2">
        {events === null ? (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-2.5 w-full rounded-full" />
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-4 w-full" />
            ))}
          </div>
        ) : total === 0 ? (
          <div className="py-8 text-center text-[13px] text-muted">No outcomes yet</div>
        ) : (
          <>
            <div className="flex h-2.5 overflow-hidden rounded-full bg-foreground/[0.06]">
              {OUTCOME_META.map((o) => {
                const c = counts[o.key] ?? 0;
                if (!c) return null;
                return (
                  <span key={o.key} className={o.color} style={{ width: `${(c / total) * 100}%` }} />
                );
              })}
            </div>
            <div className="mt-3.5 flex flex-col gap-2">
              {OUTCOME_META.map((o) => {
                const c = counts[o.key] ?? 0;
                return (
                  <div key={o.key} className="flex items-center gap-2 text-[12.5px]">
                    <span className={cn("h-1.5 w-1.5 rounded-full", o.color)} />
                    <span className="text-muted">{o.label}</span>
                    <span className="ml-auto font-mono tabular-nums text-foreground">{fmtInt(c)}</span>
                    <span className="w-10 text-right font-mono tabular-nums text-faint">
                      {total ? Math.round((c / total) * 100) : 0}%
                    </span>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </section>
  );
}

function GetConnected() {
  return (
    <section className="flex flex-col gap-2.5">
      <div className="px-2">
        <SectionLabel>Get connected</SectionLabel>
        <p className="mt-1 text-[13px] text-muted">
          Route an agent through the gateway to start capturing evidence.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-x-10 gap-y-1 sm:grid-cols-2">
        <GetConnectedCard
          icon={<Plug size={16} />}
          title="Connect an agent"
          description="Point your client's base URL at the warg gateway and add your API key. A two-line change."
          href="/console/settings/connect"
          cta="Connect agents"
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
  // /docs is a separate Next zone: use a plain anchor so we don't try to
  // RSC-prefetch across zones (which 404s the docs app's chunks).
  const crossZone = href.startsWith("/docs");
  const cardClass =
    "group flex items-start gap-3 rounded-md px-2 py-3 outline-none transition-colors duration-150 [@media(hover:hover)and(pointer:fine)]:hover:bg-foreground/[0.03] focus-visible:bg-foreground/[0.03]";
  const body = (
    <>
      <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-md bg-foreground/[0.05] text-secondary transition-colors duration-150 group-hover:text-foreground">
        {icon}
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-[13.5px] font-medium text-foreground">{title}</span>
        <span className="text-[12.5px] leading-relaxed text-muted">{description}</span>
        <span className="mt-1 inline-flex items-center gap-1 text-[12px] font-medium text-accent">
          {cta}
          <ArrowUpRight size={14} />
        </span>
      </span>
    </>
  );
  return crossZone ? (
    <a href={href} className={cardClass}>
      {body}
    </a>
  ) : (
    <Link href={href} className={cardClass}>
      {body}
    </Link>
  );
}

/* A single metric, a link into its detail view, sitting on the page ground (no
 * box). Calm: grey label (optional leading status dot), a neutral tabular value
 * (never colored), and a small sub-line that carries any semantic color. A faint
 * arrow appears beside the label on hover so it reads as actionable. When `term`
 * matches a glossary entry, hovering the tile also teaches the term (hover to
 * learn) — click still navigates. */
function Stat({
  label,
  value,
  sub,
  href,
  dotClass,
  loading,
  term,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  href: string;
  dotClass?: string;
  loading?: boolean;
  term?: string;
}) {
  const tile = (
    <Link href={href} className="group flex flex-col gap-1.5 outline-none">
      <span className="flex items-center gap-1.5 text-[12px] text-muted transition-colors duration-150 group-hover:text-foreground group-focus-visible:text-foreground">
        {dotClass && <span className={cn("h-1.5 w-1.5 rounded-full", dotClass)} />}
        {label}
        <ArrowUpRight
          size={12}
          className="text-faint opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none"
        />
      </span>
      {loading ? (
        <Skeleton className="h-[26px] w-14" />
      ) : (
        <span className="text-[26px] font-medium leading-none tabular-nums tracking-[-0.01em] text-foreground">
          {value}
        </span>
      )}
      <span className="min-h-[15px] text-[11px] text-faint">{!loading && sub}</span>
    </Link>
  );
  return term ? <TermTooltip term={term}>{tile}</TermTooltip> : tile;
}

function fmtInt(n: number): string {
  return n.toLocaleString("en-US");
}

function fmtUsd(n: number): string {
  if (n > 0 && n < 0.01) return "<$0.01";
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

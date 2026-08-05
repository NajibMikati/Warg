"use client";

/*
 * HOME — the record-home register (LAYOUT.md §12, from the Attio/Conduit refs).
 *
 * The page is a stack of CARDS on the canvas, reading top to bottom:
 *
 *   HIGHLIGHTS  four metric cards — Events today / Needs review / Spend 30d /
 *               Verified — big number, quiet label, icon top-right, whole card
 *               deep-links. The one-glance answer to "is everything fine?".
 *   METRICS     two chart cards side by side: Activity (bar) + Spend (line),
 *               each with a headline stat and its window named in the header.
 *   DECISIONS   the act-from-home queue as a card (only when something is held).
 *   BELOW       the live stream card (with the outcome strip in its header)
 *               beside the agents card (monogram rows + top actions).
 *
 * All data is read-only via existing APIs (/api/agents, /api/events,
 * /api/approvals, /api/costs), aggregated client-side; integrity is never
 * trusted from a flag. Live via Supabase Realtime with a slow poll fallback.
 * Skeletons, not spinners. Empty workspaces get the connect hero instead.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import NumberFlow from "@number-flow/react";
import {
  Pulse,
  ArrowUpRight,
  ArrowRight,
  Check,
  X,
  Tray,
  Coins,
  SealCheck,
  Plugs,
  BracketsCurly,
  Globe,
} from "@phosphor-icons/react";
import { Skeleton } from "@/components/ui/skeleton";
import { PageTitle } from "@/components/ui/typography";
import { type Status } from "@/components/badges";
import { PillLabel } from "@/components/console/pill";
import { Tag } from "@/components/console/tag";
import { StatusGlyph } from "@/components/console/status-glyph";
import { Button } from "@/components/ui/button";
import { TermTooltip } from "@/components/console/info-hint";
import { BarTrendChart, TrendChart, type ChartPoint } from "@/components/console/chart";
import { getBrowserSupabase } from "@/lib/supabase-browser";
import { fmtTime, summarize } from "@/lib/event-format";
import { fmtUsdAxis } from "@/lib/cost";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";
import type { AgentEvent } from "./types";
import { ruleLead, ageSince, type Approval } from "./monitor/approvals/approval-card";

const POLL_MS = 8000;
const STREAM_LIMIT = 10;
// A bounded recent window powers the activity chart, outcome strip, top actions.
const WINDOW_LIMIT = 500;
const ACTIVITY_BUCKETS = 24;
const ROSTER_LIMIT = 5;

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

interface CostPoint {
  t: string;
  costUsd: number;
  calls: number;
}

export default function OverviewPage() {
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [agents, setAgents] = useState<AgentRow[]>([]);
  const [held, setHeld] = useState<Approval[]>([]);
  const [recentWindow, setRecentWindow] = useState<AgentEvent[] | null>(null);
  const [costSeries, setCostSeries] = useState<CostPoint[] | null>(null);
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

      const agentRows: AgentRow[] = agentsData.agents ?? [];
      const dayAgo = Date.now() - 24 * 60 * 60_000;

      setAgents(agentRows);
      setHeld(approvalsData.approvals ?? []);
      setMetrics({
        eventsToday: todayData.total ?? 0,
        activeAgents: agentRows.filter((a) => new Date(a.last_active).getTime() >= dayAgo).length,
        blocked: agentRows.reduce((n, a) => n + a.blocked, 0),
        pending: (approvalsData.approvals ?? []).length,
        integrityChecked: agentRows.reduce((n, a) => n + a.integrity.checked, 0),
        integrityTampered: agentRows.reduce((n, a) => n + a.integrity.tampered, 0),
        agentCount: agentRows.length,
        spendUsd: costsData.totals?.costUsd ?? 0,
        modelCalls: costsData.totals?.calls ?? 0,
      });
      setRecentWindow(recentData.events ?? []);
      setCostSeries(costsData.series ?? []);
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
  const empty = !loading && metrics.agentCount === 0;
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
        if (!res.ok) {
          toast.error("Decision didn't save", {
            description: "The server rejected it — the queue has been resynced.",
          });
          void load();
        } else {
          toast(decision === "approve" ? "Approved" : "Denied", {
            description: `${item.action_type} · ${item.agent_id}`,
          });
        }
      } catch {
        toast.error("Decision didn't save", {
          description: "Network error — the queue has been resynced.",
        });
        void load();
      } finally {
        setDeciding(null);
      }
    },
    [load],
  );

  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1 overflow-auto">
        {empty ? (
          <ConnectHero />
        ) : (
          /* FULL BLEED — the dashboard fits the native screen width (no cap;
             the user's monitor is the canvas, padding is the only margin). */
          <div className="w-full px-8 py-7">
            {/* A greeting, not the workspace name — the name already lives in
                the top bar's switcher (saying it twice was a bug, not a theme).
                Below it: ONE plain sentence of health (the single alarm home). */}
            <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
                <PageTitle>{greeting()}</PageTitle>
                <HealthLine loading={loading} pending={metrics?.pending ?? 0} tampered={tampered} />
            </div>
          </div>

            {/* HIGHLIGHTS — the four cards that answer "is everything fine?". */}
            <CardSectionLabel className="mt-7">Highlights</CardSectionLabel>
            <div className="mt-2 grid grid-cols-2 gap-3 xl:grid-cols-4">
              <MetricCard
                label="Events today"
                term="step"
                icon={<Pulse size={15} />}
                value={metrics ? metrics.eventsToday : null}
                sub={metrics ? `${fmtInt(metrics.activeAgents)} active agents` : undefined}
                href="/console/monitor/events"
              />
              <MetricCard
                label="Needs review"
                term="pending approvals"
                icon={<Tray size={15} />}
                value={metrics ? metrics.pending : null}
                sub={metrics ? `${fmtInt(metrics.blocked)} blocked` : undefined}
                tone={metrics && metrics.pending > 0 ? "pending" : undefined}
                href="/console/monitor/approvals"
              />
              <MetricCard
                label="Spend · 30d"
                term="spend"
                icon={<Coins size={15} />}
                value={metrics ? metrics.spendUsd : null}
                format={{
                  style: "currency",
                  currency: "USD",
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                }}
                sub={
                  metrics && metrics.modelCalls > 0
                    ? `${fmtInt(metrics.modelCalls)} model calls`
                    : undefined
                }
                href="/console/monitor/costs"
              />
              <MetricCard
                label="Verified"
                term="verified"
                icon={<SealCheck size={15} />}
                value={metrics ? metrics.integrityChecked - metrics.integrityTampered : null}
                sub={
                  metrics
                    ? tampered > 0
                      ? `${fmtInt(tampered)} tampered`
                      : `of ${fmtInt(metrics.integrityChecked)} checked`
                    : undefined
                }
                subTone={tampered > 0 ? "tampered" : undefined}
                href={
                  tampered > 0
                    ? "/console/monitor/events?integrity=tampered"
                    : "/console/monitor/agents"
                }
              />
          </div>

            {/* METRICS — the two shapes worth a real chart. */}
            <CardSectionLabel className="mt-8">Metrics</CardSectionLabel>
            <div className="mt-2 grid grid-cols-1 gap-3 lg:grid-cols-2">
              <ActivityChartCard events={recentWindow} />
              <SpendChartCard series={costSeries} totalUsd={metrics?.spendUsd ?? 0} />
            </div>

            {/* DECISIONS — inline, only when something is actually held. */}
            {held.length > 0 && (
              <div className="ui-enter mt-8">
                <CardSectionLabel>Needs your decision</CardSectionLabel>
                <div className="mt-2">
                  <DecisionQueue held={held} busyId={deciding} onDecide={decide} />
          </div>
              </div>
            )}

            {/* THE FLOOR — live stream beside the agent roster. */}
            <div className="mt-8 grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1fr)_320px]">
              <StreamCard events={recentWindow} />
              <div className="flex min-w-0 flex-col gap-3">
                <AgentsCard agents={agents} loading={loading} />
                <TopActionsCard events={recentWindow} />
        </div>
            </div>
          </div>
        )}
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

/* ── the card grammar ────────────────────────────────────────────────────────
 * Everything on Home lives in a bordered card (the record-home register). One
 * radius, one hairline, no shadows — the border does the grouping work. */

function CardSectionLabel({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <h2 className={cn("text-[12px] font-medium text-muted", className)}>{children}</h2>
  );
}

function HomeCard({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("min-w-0 rounded-surface border border-border bg-card", className)}>
      {children}
    </section>
  );
}

/* A card header: label left, quiet meta / view-all right. */
function CardHeader({
  label,
  meta,
  href,
  hrefLabel = "View all",
}: {
  label: string;
  meta?: React.ReactNode;
  href?: string;
  hrefLabel?: string;
}) {
  return (
    <div className="flex h-10 items-center justify-between gap-3 border-b border-border px-4">
      <span className="text-[12.5px] font-medium text-foreground">{label}</span>
      <span className="flex items-center gap-3">
        {meta}
        {href && (
        <Link
            href={href}
          className="inline-flex items-center gap-1 rounded text-[12px] font-medium text-accent outline-none transition-colors duration-150 hover:text-accent/80 focus-visible:ring-2 focus-visible:ring-accent/50"
        >
            {hrefLabel}
            <ArrowUpRight size={13} />
        </Link>
        )}
      </span>
      </div>
  );
}

/* ── HIGHLIGHTS · metric cards ───────────────────────────────────────────────
 * Label + icon up top, one big number, one quiet qualifier. The whole card is
 * the link; hovering the label teaches the term. Status hue ONLY when the
 * number itself is a deviation (pending > 0, tampered > 0).
 *
 * The number is a NumberFlow: on live updates (poll / realtime) digits roll to
 * their new value instead of teleporting — motion as state indication (the
 * Emil test: this animates because the DATA changed, and it's interruptible).
 * First paint renders instantly (`animated` only after mount). */
function MetricCard({
  label,
  icon,
  value,
  format,
  sub,
  href,
  tone,
  subTone,
  term,
}: {
  label: string;
  icon: React.ReactNode;
  value: number | null;
  /** Intl format for the NumberFlow (e.g. currency). Defaults to integer. */
  format?: React.ComponentProps<typeof NumberFlow>["format"];
  sub?: string;
  href: string;
  /** Status hue on the big number — only when the NUMBER is the deviation. */
  tone?: "pending" | "tampered";
  /** Status hue on the qualifier — when the deviation is the detail (tampered count). */
  subTone?: "pending" | "tampered";
  term?: string;
}) {
  const labelEl = <span className="text-[12px] text-muted">{label}</span>;
  return (
    <Link
      href={href}
      className="ui-tap group flex min-w-0 flex-col gap-3 rounded-surface border border-border bg-card p-4 outline-none hover:border-border-strong focus-visible:ring-2 focus-visible:ring-accent/50"
    >
      <span className="flex items-center justify-between gap-2">
        {term ? <TermTooltip term={term}>{labelEl}</TermTooltip> : labelEl}
        <span className="text-faint transition-colors duration-150 group-hover:text-muted">
          {icon}
          </span>
      </span>
      <span className="flex flex-col gap-0.5">
        {value === null ? (
          <Skeleton className="h-7 w-16" />
        ) : (
          <NumberFlow
            value={value}
            format={format ?? { maximumFractionDigits: 0 }}
            locales="en-US"
            className={cn(
              "text-[22px] font-semibold leading-none tracking-[-0.01em] tabular-nums",
              tone === "pending" && "text-pending",
              tone === "tampered" && "text-tampered",
              !tone && "text-foreground",
            )}
          />
        )}
        <span
          className={cn(
            "h-4 text-[11.5px]",
            subTone === "tampered" && "font-medium text-tampered",
            subTone === "pending" && "font-medium text-pending",
            !subTone && "text-faint",
          )}
        >
          {sub ?? ""}
        </span>
      </span>
    </Link>
  );
}

/* ── METRICS · chart cards ───────────────────────────────────────────────────
 * The "Growth / Revenue" pair from the reference: a card with the stat headline
 * in its header and the shape below. Bars for event volume, a line for money. */

function ActivityChartCard({ events }: { events: AgentEvent[] | null }) {
  const total = events?.length ?? 0;
  const data = useMemo<ChartPoint[]>(() => {
    if (!events || events.length === 0) return [];
    return bucketEvents(events, ACTIVITY_BUCKETS).map((b) => ({
      t: new Date(b.start).toISOString(),
      value: b.count,
    }));
  }, [events]);

  // The window can span hours or weeks (demo data does both) — pick the axis
  // format from the actual span so ticks always read as landmarks.
  const spanMs =
    data.length > 1 ? new Date(data[data.length - 1].t).getTime() - new Date(data[0].t).getTime() : 0;
  const fmtX = spanMs > 48 * 3600_000 ? fmtDay : fmtHM;

  return (
    <HomeCard>
      {/* Number-led headline (the Insights "3 issues" register): the COUNT is
          the headline, the unit trails muted. "Activity" as a label would only
          repeat what "events" already says. */}
      <div className="flex items-baseline justify-between gap-3 px-4 pt-3.5">
        <div className="flex items-baseline gap-1.5">
          {events !== null ? (
            <NumberFlow
              value={total}
              locales="en-US"
              className="text-[18px] font-semibold leading-none tabular-nums text-foreground"
            />
          ) : (
            <Skeleton className="h-[18px] w-10" />
          )}
          <span className="text-[12.5px] text-muted">events</span>
      </div>
        <span className="text-[11.5px] text-faint">Recent window</span>
      </div>
      <div className="px-2 pb-2 pt-3">
        {events === null ? (
          <Skeleton className="mx-2 h-[150px]" />
        ) : data.length === 0 ? (
          <div className="grid h-[150px] place-items-center text-[12.5px] text-muted">
            No activity in the recent window.
          </div>
        ) : (
          <BarTrendChart
            data={data}
            height={150}
            formatX={fmtX}
            formatValue={(n) => `${fmtInt(n)} events`}
            formatTick={(n) => fmtInt(n)}
            ariaLabel="Event volume over the recent window"
          />
        )}
      </div>
      <OutcomeStrip events={events} />
    </HomeCard>
  );
}

function SpendChartCard({ series, totalUsd }: { series: CostPoint[] | null; totalUsd: number }) {
  const data = useMemo<ChartPoint[]>(
    () =>
      (series ?? []).map((s) => ({
        t: s.t,
        value: s.costUsd,
        meta: [{ label: "calls", value: fmtInt(s.calls) }],
      })),
    [series],
  );
  const quiet = series !== null && data.every((d) => d.value === 0);

  return (
    <HomeCard>
      <div className="flex items-baseline justify-between gap-3 px-4 pt-3.5">
        <div className="flex items-baseline gap-1.5">
          {series !== null ? (
            <NumberFlow
              value={totalUsd}
              locales="en-US"
              format={{
                style: "currency",
                currency: "USD",
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              }}
              className="text-[18px] font-semibold leading-none tabular-nums text-foreground"
            />
          ) : (
            <Skeleton className="h-[18px] w-14" />
          )}
          <span className="text-[12.5px] text-muted">spend</span>
      </div>
        <span className="text-[11.5px] text-faint">Last 30 days</span>
          </div>
      <div className="px-2 pb-2 pt-3">
        {series === null ? (
          <Skeleton className="mx-2 h-[150px]" />
        ) : quiet ? (
          <div className="grid h-[150px] place-items-center text-[12.5px] text-muted">
            No model spend in the last 30 days.
          </div>
        ) : (
          <TrendChart
            data={data}
            variant="line"
            height={150}
            formatX={fmtDay}
            formatValue={fmtUsd}
            formatTick={fmtUsdAxis}
            ariaLabel="Model spend over the last 30 days"
          />
        )}
      </div>
      {/* Keeps the two metric cards the same height (the activity card carries
          its outcome strip down here). */}
      <div className="h-[29px] border-t border-border px-4" aria-hidden />
    </HomeCard>
  );
}

const OUTCOME_META: { key: Status; label: string; color: string }[] = [
  { key: "completed", label: "Completed", color: "bg-verified" },
  { key: "blocked", label: "Blocked", color: "bg-blocked" },
  { key: "pending", label: "Pending", color: "bg-pending" },
  { key: "failed", label: "Failed", color: "bg-failed" },
];

/* The outcome mix as the activity card's footer: one hairline strip + legend. */
function OutcomeStrip({ events }: { events: AgentEvent[] | null }) {
  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const e of events ?? []) m[e.status] = (m[e.status] ?? 0) + 1;
    return m;
  }, [events]);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  return (
    <div className="flex h-[29px] flex-wrap items-center gap-x-4 gap-y-1 border-t border-border px-4">
      {events !== null && total > 0 && (
        <>
          <div className="flex h-1.5 min-w-[120px] flex-1 overflow-hidden rounded-full bg-foreground/[0.06]">
              {OUTCOME_META.map((o) => {
                const c = counts[o.key] ?? 0;
                if (!c) return null;
                return (
                  <span key={o.key} className={o.color} style={{ width: `${(c / total) * 100}%` }} />
                );
              })}
            </div>
          <div className="flex shrink-0 items-center gap-3">
              {OUTCOME_META.map((o) => {
                const c = counts[o.key] ?? 0;
              if (!c) return null;
                return (
                <span key={o.key} className="flex items-center gap-1.5 text-[11px] text-muted">
                    <span className={cn("h-1.5 w-1.5 rounded-full", o.color)} />
                  {o.label}
                  <span className="tabular-nums text-secondary">{fmtInt(c)}</span>
                    </span>
                );
              })}
            </div>
          </>
        )}
      </div>
  );
}

/* ── DECISIONS · the act-from-home queue ─────────────────────────────────────
 * Same dual-register grammar as Approvals (plain consequence leads, machine
 * detail in mono beneath), now a proper card with the count in its header. */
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
    <HomeCard>
      <CardHeader
        label={`${fmtInt(held.length)} held for review`}
        href="/console/monitor/approvals"
        hrefLabel={more > 0 ? `View all ${fmtInt(held.length)}` : "Open approvals"}
      />
      <div className="flex flex-col divide-y divide-border">
        {shown.map((item) => (
          <div key={item.id} className="flex items-center gap-4 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] text-foreground">{ruleLead(item)}</p>
              {/* Only the action token is code — the agent name and age are
                  normal text (mono is for literal code only, DESIGN §3). */}
              <p className="mt-0.5 truncate text-[11.5px] tabular-nums text-muted">
                <span className="font-mono">{item.tool_name ?? item.action_type}</span> ·{" "}
                {item.agent_id} · {ageSince(new Date(item.timestamp).getTime())} ago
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
          </div>
        ))}
      </div>
    </HomeCard>
  );
}

/* ── THE FLOOR · live stream card ────────────────────────────────────────────
 * The most recent actions as identity-rich rows: agent monogram, summary, the
 * hue-coded action tag, status only when it deviates. */
function StreamCard({ events }: { events: AgentEvent[] | null }) {
  const stream = useMemo(() => (events ?? []).slice(0, STREAM_LIMIT), [events]);

  return (
    <HomeCard className="flex flex-col">
      <CardHeader
        label="Latest activity"
        href="/console/monitor"
        meta={
          events !== null ? (
            <span className="text-[11.5px] tabular-nums text-faint">
              {fmtInt(events.length)} in window
            </span>
          ) : undefined
        }
      />
      {events === null ? (
        <div className="flex flex-col gap-2.5 p-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-6 w-full" />
          ))}
        </div>
      ) : stream.length === 0 ? (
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
        <div className="flex flex-col divide-y divide-border">
          {stream.map((e) => (
    <Link
              key={e.id}
              href={`/console/monitor/events?event=${encodeURIComponent(e.id)}`}
              className="ui-tap group flex items-center gap-3 px-4 py-2.5 outline-none hover:bg-foreground/[0.025] focus-visible:bg-foreground/[0.04]"
            >
              {/* Lead with the event's STATUS (semantic), not an agent tile
                  (decorative) — agents aren't people, they don't get avatars. */}
              <StatusGlyph
                state={
                  e.status === "completed"
                    ? "verified"
                    : e.status === "blocked"
                      ? "blocked"
                      : e.status === "pending"
                        ? "pending"
                        : "neutral"
                }
                dense
              />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-[13px] text-foreground">{summarize(e)}</span>
                <span className="truncate text-[11.5px] tabular-nums text-faint">
                  {e.agent_id} · {fmtTime(e.timestamp)}
      </span>
        </span>
              <span className="flex shrink-0 items-center gap-2">
                {e.status !== "completed" && <StatusPill status={e.status as Status} />}
                <Tag mono>{e.action_type}</Tag>
      </span>
    </Link>
          ))}
        </div>
      )}
    </HomeCard>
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

/* ── THE FLOOR · agents card ─────────────────────────────────────────────────
 * WHO is acting: monogram, name, integrity glyph, event count. Rows deep-link
 * to the agent's record page. */
function AgentsCard({ agents, loading }: { agents: AgentRow[]; loading: boolean }) {
  const roster = useMemo(
    () =>
      [...agents]
        .sort((a, b) => new Date(b.last_active).getTime() - new Date(a.last_active).getTime())
        .slice(0, ROSTER_LIMIT),
    [agents],
  );

  return (
    <HomeCard>
      <CardHeader label="Agents" href="/console/monitor/agents" />
      {loading ? (
        <div className="flex flex-col gap-2 p-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-6 w-full" />
          ))}
        </div>
      ) : (
        <div className="flex flex-col divide-y divide-border">
          {roster.map((a) => (
            <Link
              key={a.agent_id}
              href={`/console/monitor/agents/${encodeURIComponent(a.agent_id)}`}
              className="ui-tap group flex items-center gap-2.5 px-4 py-2.5 outline-none hover:bg-foreground/[0.025] focus-visible:bg-foreground/[0.04]"
            >
              <span className="min-w-0 flex-1 truncate text-[13px] text-foreground">
                {a.agent_id}
              </span>
              <StatusGlyph
                state={a.integrity.state === "checking" ? "neutral" : a.integrity.state}
                dense
              />
              <span className="shrink-0 text-[11.5px] tabular-nums text-faint">
                {fmtInt(a.total)}
      </span>
            </Link>
          ))}
        </div>
      )}
    </HomeCard>
  );
}

/* ── THE FLOOR · top actions card ────────────────────────────────────────────
 * What the fleet actually does: the most common action types in the window as
 * hue-tagged proportion rows. */
function TopActionsCard({ events }: { events: AgentEvent[] | null }) {
  const rows = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of events ?? []) {
      const k = e.action_type || "unknown";
      m.set(k, (m.get(k) ?? 0) + 1);
    }
    return Array.from(m.entries())
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 4);
  }, [events]);
  const max = Math.max(1, ...rows.map((r) => r.count));
  if (events !== null && rows.length === 0) return null;

  return (
    <HomeCard>
      <CardHeader label="Top actions" />
      {events === null ? (
        <div className="flex flex-col gap-2 p-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-4 w-full" />
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-2.5 p-4">
          {rows.map((r) => (
            <div key={r.label} className="flex items-center gap-2.5">
              <span className="w-[112px] shrink-0">
                <Tag mono className="max-w-full">
                  {r.label}
                </Tag>
        </span>
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-foreground/[0.06]">
                <span
                  className="block h-full rounded-full bg-foreground/35"
                  style={{ width: `${(r.count / max) * 100}%` }}
                />
              </span>
              <span className="w-8 shrink-0 text-right text-[11.5px] tabular-nums text-foreground">
                {fmtInt(r.count)}
              </span>
            </div>
          ))}
        </div>
      )}
    </HomeCard>
  );
}

/* ── EMPTY WORKSPACE · the connect hero ──────────────────────────────────────
 * A workspace with zero agents doesn't get a dashboard of zeros — it gets ONE
 * job, stated plainly: connect an agent through one of the three doors. The
 * hero owns the canvas (centered, generous), and disappears forever after the
 * first agent shows up. */
const DOORS = [
  {
    icon: Globe,
    title: "Gateway",
    lead: "Swap your LLM base URL. Two lines, no code changes.",
    href: "/console/settings/connect?path=gateway",
    hue: "indigo",
  },
  {
    icon: Plugs,
    title: "MCP proxy",
    lead: "Put warg in front of any MCP server your agent uses.",
    href: "/console/settings/connect?path=mcp",
    hue: "sky",
  },
  {
    icon: BracketsCurly,
    title: "SDK",
    lead: "Wrap your own code for deep in-process control.",
    href: "/console/settings/connect?path=sdk",
    hue: "mint",
  },
] as const;

function ConnectHero() {
  return (
    <div className="flex min-h-full items-center justify-center px-8 py-16">
      <div className="w-full max-w-[520px]">
        <h1 className="text-[22px] font-semibold tracking-[-0.01em] text-foreground">
          Connect your first agent
        </h1>
        <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
          Route an agent through warg and every action it takes becomes signed,
          reviewable evidence — held for approval when a rule says so, reversible
          when it shouldn&apos;t have happened.
        </p>

        <div className="mt-7 flex flex-col gap-1">
          {DOORS.map((d) => (
            <Link
              key={d.title}
              href={d.href}
              className="group flex items-center gap-3.5 rounded-md px-3 py-3.5 outline-none transition-colors duration-150 hover:bg-foreground/[0.03] focus-visible:bg-foreground/[0.03]"
            >
              {/* Plate-tinted door tiles — identity color (pastel plates), never
                  status hues. Each door has its own hue so the three paths read
                  as distinct at a glance (the onboarding-checklist idiom). */}
              <span
                className="grid h-9 w-9 shrink-0 place-items-center rounded-md"
                style={{
                  backgroundColor: `var(--plate-${d.hue})`,
                  color: `var(--ink-${d.hue})`,
                }}
              >
                <d.icon size={17} weight="duotone" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-[13.5px] font-medium text-foreground">{d.title}</span>
                <span className="truncate text-[12.5px] text-muted">{d.lead}</span>
              </span>
              <ArrowRight
                size={15}
                className="shrink-0 text-faint transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-foreground motion-reduce:transition-none"
              />
    </Link>
          ))}
        </div>

        <p className="mt-6 px-3 text-[12.5px] text-muted">
          Prefer to read first?{" "}
          {/* /docs is a separate Next zone: plain anchor, no cross-zone prefetch. */}
          <a
            href="/docs/quickstart"
            className="font-medium text-accent underline-offset-2 hover:underline"
          >
            The quickstart
          </a>{" "}
          has OpenAI, Anthropic, and n8n examples with your key pre-filled.
        </p>
      </div>
    </div>
  );
}

/* ── helpers ────────────────────────────────────────────────────────────── */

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

function greeting(): string {
  const h = new Date().getHours();
  if (h < 5) return "Working late";
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

function fmtInt(n: number): string {
  return n.toLocaleString("en-US");
}

function fmtUsd(n: number): string {
  if (n > 0 && n < 0.01) return "<$0.01";
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

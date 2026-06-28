"use client";

/*
 * AGENT DETAIL — page thesis (one agent's home, Linear issue-view two-column model).
 *   JOB:      inspect one agent's standing.
 *   ANSWER:   its integrity (tampered count) + trust tier + what governs it.
 *   NEXT:     manage its rules / tiers, or open its runs.
 *   SUPPRESS: raw machine detail; nothing is boxed.
 *
 * Layout: a TWO-COLUMN canvas (same spatial model as the run deep-dive). The MAIN
 * column is "what it did" — identity header, a borderless stat strip, then its
 * recent runs and recent activity (flowing ListRows; runs LINK to the run deep-
 * dive, never rebuilt here). The right GOVERNANCE column is "what governs it" — the
 * trust tier + its history and the guardrail rules affecting the agent, persistent
 * beside the activity. Integrity is the one rationed color (DESIGN §2): the header
 * states "N tampered" in red only when the chain broke. Inter for all data; mono
 * only for literal code. Returning re-selects the agent in the list (?agent=<id>).
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowsClockwise,
  CaretLeft,
  ShieldWarning,
  ArrowUpRight,
  Pulse,
  Scales,
} from "@phosphor-icons/react";
import { Skeleton } from "@/components/ui/skeleton";
import { SectionLabel } from "@/components/ui/typography";
import { StatusGlyph, type GlyphState } from "@/components/console/status-glyph";
import { ListIdentity, ListProps, ListRow, ListView, Prop } from "@/components/console/list";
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

/** event status → glyph (a status mark, NOT an integrity verdict — failed has no
 *  glyph so it reads neutral + a quiet "failed" word; red stays reserved for the
 *  integrity break in the header). */
function statusGlyph(status: string): GlyphState {
  if (status === "completed") return "verified";
  if (status === "blocked") return "blocked";
  if (status === "pending") return "pending";
  return "neutral";
}

export function AgentDetail({ agentId }: { agentId: string }) {
  const [summary, setSummary] = useState<AgentSummary | null>(null);
  const [cost, setCost] = useState<CostTotals["totals"] | null>(null);
  const [rules, setRules] = useState<GuardRule[] | null>(null);
  const [events, setEvents] = useState<AgentEvent[] | null>(null);
  const [trust, setTrust] = useState<TrustInfo | null>(null);

  const enc = encodeURIComponent(agentId);
  const eventsHref = `/console/monitor/events?agent=${enc}`;
  // Back returns to the list with this agent re-selected (sticky selection).
  const backHref = `/console/monitor/agents?agent=${enc}`;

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
  const state = summary?.integrity.state;

  return (
    <div className="flex h-full flex-col">
      {/* Toolbar — quiet on the canvas; identity lives in the body header. */}
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-8">
        <Link
          href={backHref}
          className="-ml-2 flex h-7 items-center gap-1 rounded-md pl-1.5 pr-2.5 text-[12px] text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.04] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          <CaretLeft size={14} weight="bold" />
          Agents
        </Link>
        <span className="text-border-strong">/</span>
        <span className="truncate text-[12.5px] text-foreground">{agentId}</span>
        <button
          onClick={() => void load()}
          aria-label="Refresh"
          className="ml-auto grid h-7 w-7 place-items-center rounded-md text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.04] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          <ArrowsClockwise size={14} />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
        <div className="mx-auto flex w-full max-w-[1180px] flex-col gap-8 px-8 py-7 lg:flex-row lg:gap-12">
          {/* ── MAIN: identity + metrics + what it did ──────────────────────── */}
          <div className="flex min-w-0 flex-1 flex-col gap-7">
            {/* Header — name + the one loud integrity signal + last-active. */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <h1 className="text-[20px] font-semibold tracking-tight text-foreground">{agentId}</h1>
              {state === "tampered" ? (
                <span className="flex items-center gap-1.5 text-[13px] font-medium text-tampered">
                  <ShieldWarning size={15} weight="fill" />
                  {tampered} tampered
                </span>
              ) : state === "verified" ? (
                <span className="flex items-center gap-1.5 text-[13px] text-secondary">
                  <StatusGlyph state="verified" dense tooltip={false} />
                  Verified
                </span>
              ) : (
                <span className="text-[13px] text-muted">Verifying…</span>
              )}
              <span className="ml-auto text-[12.5px] text-muted">
                {summary ? `last active ${fmtTime(summary.last_active)}` : "…"}
              </span>
            </div>

            {/* Stat strip — borderless, number over label, on the page ground. */}
            <div className="grid grid-cols-2 gap-x-8 gap-y-5 sm:grid-cols-3 lg:grid-cols-5">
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

            {/* Recent runs — rows LINK to the run deep-dive (never rebuild run UI). */}
            <Section label="Recent runs" action={<ManageLink href={eventsHref}>View all</ManageLink>}>
              {events === null ? (
                <RowSkeletons n={3} />
              ) : runs.length === 0 ? (
                <EmptyLine icon={<Pulse size={16} />} text="No runs yet." />
              ) : (
                <ListView>
                  {runs.slice(0, 6).map((run) => (
                    <ListRow
                      key={run.key}
                      href={
                        run.by_session
                          ? `/console/monitor/runs/${encodeURIComponent(run.id)}`
                          : eventsHref
                      }
                    >
                      <ListIdentity className="gap-3">
                        <span className="shrink-0 font-mono text-[11.5px] tabular-nums text-faint">
                          {fmtTime(run.started_at)}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-[13px] text-secondary">
                          {run.events.length} event{run.events.length === 1 ? "" : "s"}
                        </span>
                      </ListIdentity>
                      <ListProps>
                        <Prop className="tabular-nums text-muted">
                          {fmtDuration(run.started_at, run.ended_at)}
                        </Prop>
                        {run.blocked > 0 && (
                          <Prop priority="md" className="text-muted">
                            {run.blocked} blocked
                          </Prop>
                        )}
                        {run.failed > 0 && (
                          <Prop priority="md" className="text-muted">
                            {run.failed} failed
                          </Prop>
                        )}
                      </ListProps>
                    </ListRow>
                  ))}
                </ListView>
              )}
            </Section>

            {/* Recent activity (this agent's events) */}
            <Section
              label="Recent activity"
              action={<ManageLink href={eventsHref}>View all</ManageLink>}
            >
              {events === null ? (
                <RowSkeletons n={6} />
              ) : events.length === 0 ? (
                <EmptyLine icon={<Pulse size={16} />} text="No activity yet." />
              ) : (
                <ListView>
                  {events.slice(0, 8).map((e) => (
                    <ListRow key={e.id} href={eventsHref}>
                      <ListIdentity className="gap-2.5">
                        <StatusGlyph state={statusGlyph(e.status)} dense />
                        <span className="min-w-0 flex-1 truncate text-[13px] text-muted">
                          {summarize(e)}
                        </span>
                      </ListIdentity>
                      <ListProps>
                        <Prop priority="lg" mono className="text-faint">
                          {e.action_type}
                        </Prop>
                        {e.status !== "completed" && (
                          <Prop priority="md" className="text-muted">
                            {e.status}
                          </Prop>
                        )}
                        <Prop className="tabular-nums text-faint">{fmtTime(e.timestamp)}</Prop>
                      </ListProps>
                    </ListRow>
                  ))}
                </ListView>
              )}
            </Section>
          </div>

          {/* ── GOVERNANCE: what governs the agent (persistent beside activity) ── */}
          <aside className="flex w-full shrink-0 flex-col gap-7 lg:w-[300px]">
            {/* Trust tier + its history */}
            <Section
              label="Trust tier"
              action={<ManageLink href="/console/governance/tiers">Manage</ManageLink>}
            >
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                <span className="inline-flex items-center rounded-md border border-accent/30 bg-accent/10 px-2 py-0.5 text-[11.5px] font-medium text-accent">
                  {TIER_LABEL[trust?.tier ?? "trusted"] ?? "Trusted"}
                </span>
                {trust && !trust.assigned && <span className="text-[11px] text-faint">default</span>}
                {trust?.suspended && (
                  <span className="text-[11px] font-medium text-tampered">suspended</span>
                )}
              </div>
              <dl className="mt-2 flex flex-col gap-1.5">
                <MiniFact
                  label="In tier"
                  value={trust?.time_in_tier_days != null ? `${trust.time_in_tier_days}d` : "—"}
                />
                <MiniFact
                  label="Incidents"
                  value={trust ? String(trust.incidents) : "0"}
                  valueClassName={trust && trust.incidents > 0 ? "font-medium text-tampered" : undefined}
                />
              </dl>
              {trust && trust.history.length > 0 && (
                <div className="mt-3 flex flex-col gap-2.5 border-l border-border pl-3">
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
            </Section>

            {/* Rules affecting this agent — compact (outcome + action); full
                sentences live on the Rules page. */}
            <Section
              label="Rules affecting"
              action={<ManageLink href="/console/governance/rules">Manage</ManageLink>}
            >
              {rules === null ? (
                <RowSkeletons n={3} />
              ) : rules.length === 0 ? (
                <p className="flex items-center gap-2 py-1 text-[12.5px] text-muted">
                  <Scales size={15} className="text-faint" />
                  No rules apply.
                </p>
              ) : (
                <div className="flex flex-col">
                  {rules.map((r) => (
                    <div key={r.id} className="flex items-center gap-2 py-1.5">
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
            </Section>
          </aside>
        </div>
      </div>
    </div>
  );
}

/* A section on the page ground: a quiet label (+ optional action) and its content
 * separated by space, never a bordered card. */
function Section({
  label,
  action,
  children,
}: {
  label: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-3">
        <SectionLabel>{label}</SectionLabel>
        {action}
      </div>
      {children}
    </section>
  );
}

function ManageLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1 rounded text-[12px] font-medium text-accent outline-none transition-colors duration-150 hover:text-accent/80 focus-visible:ring-2 focus-visible:ring-accent/50"
    >
      {children}
      <ArrowUpRight size={14} />
    </Link>
  );
}

function MiniFact({
  label,
  value,
  valueClassName,
}: {
  label: string;
  value: string;
  valueClassName?: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-[12px] text-muted">{label}</dt>
      <dd className={cn("tabular-nums text-[12.5px] text-foreground", valueClassName)}>{value}</dd>
    </div>
  );
}

function RowSkeletons({ n }: { n: number }) {
  return (
    <div className="flex flex-col gap-2.5 px-2 py-1">
      {Array.from({ length: n }).map((_, i) => (
        <Skeleton key={i} className="h-4 w-full max-w-[320px]" />
      ))}
    </div>
  );
}

function EmptyLine({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <div className="flex items-center gap-2.5 px-2 py-6 text-[13px] text-muted">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-border text-faint">
        {icon}
      </span>
      {text}
    </div>
  );
}

/* Borderless stat — number over label on the page ground (no card). Optional link
 * (whole tile, quiet hover) preserves the deep-link to the scoped events/costs;
 * Blocked carries a status dot when non-zero. */
function Stat({
  label,
  value,
  href,
  dotClass,
  loading,
}: {
  label: string;
  value: React.ReactNode;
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
        <Skeleton className="h-[27px] w-14" />
      ) : (
        <span className="text-[27px] font-medium leading-none tabular-nums tracking-[-0.01em] text-foreground">
          {value}
        </span>
      )}
    </>
  );
  if (!href) return <div className="flex flex-col gap-1.5">{inner}</div>;
  return (
    <Link
      href={href}
      className="-mx-2 flex flex-col gap-1.5 rounded-md px-2 py-1 outline-none transition-colors duration-150 [@media(hover:hover)and(pointer:fine)]:hover:bg-foreground/[0.03] focus-visible:bg-foreground/[0.03]"
    >
      {inner}
    </Link>
  );
}

function fmtInt(n: number): string {
  return n.toLocaleString("en-US");
}

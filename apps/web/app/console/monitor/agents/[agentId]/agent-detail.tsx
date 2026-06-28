"use client";

/*
 * AGENT DETAIL — page thesis (Linear issue-view model, like the run deep-dive).
 *   JOB:      inspect one agent's standing and what it has been doing.
 *   ANSWER:   its integrity + trust tier + a living activity feed.
 *   NEXT:     manage rules/tiers, open a run, or drill into an event.
 *   SUPPRESS: dashboard slop (no stat cards, no duplicate run + activity sections).
 *
 * Layout: ONE canvas, TWO columns — the activity feed fills the left (what varies),
 * a persistent properties column on the right (what defines the agent: counts,
 * trust, rules). Same spatial principle as /runs/[id]: soft bg-surface wash on the
 * right, no hard divider, no bordered cards. Inter for data; mono only for code.
 * Back returns to /agents?agent=<id> (sticky selection).
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowsClockwise,
  CaretLeft,
  ShieldWarning,
  ArrowUpRight,
  Scales,
} from "@phosphor-icons/react";
import { Skeleton } from "@/components/ui/skeleton";
import { SectionLabel } from "@/components/ui/typography";
import { StatusGlyph, type GlyphState } from "@/components/console/status-glyph";
import { ListIdentity, ListProps, ListRow, ListView, Prop } from "@/components/console/list";
import { OutcomeBadge, RuleSentence, type GuardRule } from "../../../governance/rules/shared";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { fmtTime, summarize } from "@/lib/event-format";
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
  const backHref = `/console/monitor/agents?agent=${enc}`;
  const runsHref = `/console/monitor/runs`;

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

  const loading = summary === null && events === null;
  const tampered = summary?.integrity.tampered ?? 0;
  const state = summary?.integrity.state;
  const tier = tierLabel(trust?.tier);

  return (
    <div className="flex h-full min-w-0 flex-col overflow-hidden">
      {/* Toolbar */}
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-6">
        <Link
          href={backHref}
          className="flex h-7 items-center gap-1 rounded-md px-1.5 text-[12px] text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.04] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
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

      {/* Two-column canvas — feed left, properties right (run deep-dive model). */}
      <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
        {/* LEFT: integrity header + the activity feed (primary). */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <div className="shrink-0 px-6 pb-3 pt-5">
            <div className="flex min-w-0 items-start gap-3">
              <StatusGlyph
                state={
                  state === "tampered" ? "tampered" : state === "verified" ? "verified" : "pending"
                }
                size={20}
                tooltip={false}
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <h1 className="text-[15px] font-semibold text-foreground">{agentId}</h1>
                  {state === "tampered" && (
                    <span className="flex items-center gap-1 text-[12.5px] font-medium text-tampered">
                      <ShieldWarning size={13} weight="fill" />
                      {tampered} tampered
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  {tier} tier
                  {trust?.suspended ? " · suspended" : ""}
                  {summary ? ` · last active ${fmtTime(summary.last_active)}` : ""}
                </p>
              </div>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-6 pb-8">
            <div className="mb-2 flex items-center justify-between gap-3">
              <SectionLabel>Activity</SectionLabel>
              <Link
                href={eventsHref}
                className="inline-flex items-center gap-1 text-[12px] font-medium text-accent outline-none hover:text-accent/80"
              >
                View all
                <ArrowUpRight size={13} />
              </Link>
            </div>

            {loading && events === null ? (
              <div className="flex flex-col gap-2.5 py-1">
                {Array.from({ length: 8 }).map((_, i) => (
                  <Skeleton key={i} className="h-6 w-full" />
                ))}
              </div>
            ) : !events || events.length === 0 ? (
              <p className="py-8 text-[13px] text-muted">No activity yet.</p>
            ) : (
              <ListView>
                {events.map((e) => (
                  <ListRow
                    key={e.id}
                    href={`${eventsHref}&event=${encodeURIComponent(e.id)}`}
                  >
                    <ListIdentity className="gap-2.5">
                      <StatusGlyph state={statusGlyph(e.status)} dense />
                      <span className="min-w-0 flex-1 truncate text-[13px] text-foreground">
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
          </div>
        </div>

        {/* RIGHT: properties column — soft zone wash, compact facts (not stat cards). */}
        <aside className="hidden w-[320px] shrink-0 flex-col bg-surface lg:flex">
          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-5 py-5">
            <PropertiesBlock title="Overview">
              {loading ? (
                <PropSkeletons n={5} />
              ) : (
                <dl className="flex flex-col gap-2.5">
                  <PropFact
                    label="Events"
                    value={summary ? fmtInt(summary.total) : "—"}
                    href={eventsHref}
                  />
                  <PropFact
                    label="Runs"
                    value={summary ? fmtInt(summary.sessions) : "—"}
                    href={runsHref}
                  />
                  <PropFact
                    label="Cost"
                    value={cost ? fmtUsd(cost.costUsd) : "$0"}
                    href="/console/monitor/costs"
                  />
                  <PropFact
                    label="Tokens"
                    value={cost ? fmtTokens(cost.totalTokens) : "0"}
                    href="/console/monitor/costs"
                  />
                  <PropFact
                    label="Blocked"
                    value={summary ? fmtInt(summary.blocked) : "—"}
                    href={`${eventsHref}&status=blocked`}
                    valueClassName={summary && summary.blocked > 0 ? "text-blocked" : undefined}
                    dotClass={summary && summary.blocked > 0 ? "bg-blocked" : undefined}
                  />
                </dl>
              )}
            </PropertiesBlock>

            <PropertiesBlock
              title="Trust"
              action={
                <ManageLink href="/console/governance/tiers">Manage</ManageLink>
              }
            >
              <p className="text-[13px] text-secondary">
                <span className="font-medium text-foreground">{tier}</span>
                {trust && !trust.assigned && (
                  <span className="text-faint"> · default</span>
                )}
                {trust?.suspended && (
                  <span className="font-medium text-tampered"> · suspended</span>
                )}
              </p>
              <p className="text-[12px] text-muted">
                {trust?.time_in_tier_days != null
                  ? `${trust.time_in_tier_days}d in tier`
                  : "no tier change yet"}
                {trust && trust.incidents > 0
                  ? ` · ${trust.incidents} recent incident${trust.incidents === 1 ? "" : "s"}`
                  : " · no recent incidents"}
              </p>
              {trust && trust.history.length > 0 && (
                <ul className="mt-2 flex flex-col gap-2 border-t border-border pt-3">
                  {trust.history
                    .slice()
                    .reverse()
                    .slice(0, 4)
                    .map((h, i) => (
                      <li key={i} className="text-[12px] leading-snug text-muted">
                        <span className="font-mono tabular-nums text-faint">{fmtTime(h.at)}</span>
                        {" · "}
                        {h.previous ? `${TIER_LABEL[h.previous] ?? h.previous} → ` : ""}
                        <span className="text-secondary">
                          {TIER_LABEL[h.tier] ?? h.tier}
                        </span>
                        {h.reason ? <span className="text-faint"> · {h.reason}</span> : null}
                      </li>
                    ))}
                </ul>
              )}
            </PropertiesBlock>

            <PropertiesBlock
              title="Rules"
              action={
                <ManageLink href="/console/governance/rules">Manage</ManageLink>
              }
            >
              {rules === null ? (
                <PropSkeletons n={2} />
              ) : rules.length === 0 ? (
                <p className="flex items-center gap-2 text-[12.5px] text-muted">
                  <Scales size={14} className="shrink-0 text-faint" />
                  No rules apply.
                </p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {rules.slice(0, 5).map((r) => (
                    <li key={r.id} className="flex flex-col gap-1">
                      <div className="text-[12.5px] leading-snug text-secondary">
                        <RuleSentence rule={r} withOutcome={false} />
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] text-faint">
                          {r.agent_id ? "this agent" : "all agents"}
                        </span>
                        <OutcomeBadge outcome={r.outcome} />
                        {!r.enabled && (
                          <span className="text-[11px] text-faint">disabled</span>
                        )}
                      </div>
                    </li>
                  ))}
                  {rules.length > 5 && (
                    <li className="text-[12px] text-muted">{rules.length - 5} more…</li>
                  )}
                </ul>
              )}
            </PropertiesBlock>
          </div>
        </aside>
      </div>
    </div>
  );
}

function tierLabel(tier: string | undefined | null): string {
  if (!tier) return "Trusted";
  return TIER_LABEL[tier] ?? tier;
}

function PropertiesBlock({
  title,
  action,
  children,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="mb-6 flex flex-col gap-2.5 last:mb-0">
      <div className="flex items-center justify-between gap-2">
        <SectionLabel>{title}</SectionLabel>
        {action}
      </div>
      {children}
    </section>
  );
}

function PropFact({
  label,
  value,
  href,
  valueClassName,
  dotClass,
}: {
  label: string;
  value: string;
  href?: string;
  valueClassName?: string;
  dotClass?: string;
}) {
  const inner = (
    <span
      className={cn(
        "flex items-center gap-1.5 tabular-nums",
        href && "text-accent",
        valueClassName,
      )}
    >
      {dotClass && <span className={cn("h-1.5 w-1.5 rounded-full", dotClass)} />}
      {value}
    </span>
  );
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="shrink-0 text-[12.5px] text-muted">{label}</dt>
      <dd className="min-w-0 truncate text-[13px] text-foreground">
        {href ? (
          <Link
            href={href}
            className="outline-none transition-colors hover:text-accent/80 focus-visible:underline"
          >
            {inner}
          </Link>
        ) : (
          inner
        )}
      </dd>
    </div>
  );
}

function ManageLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-0.5 text-[11.5px] font-medium text-accent outline-none hover:text-accent/80"
    >
      {children}
      <ArrowUpRight size={12} />
    </Link>
  );
}

function PropSkeletons({ n }: { n: number }) {
  return (
    <div className="flex flex-col gap-2">
      {Array.from({ length: n }).map((_, i) => (
        <Skeleton key={i} className="h-3.5 w-full max-w-[200px]" />
      ))}
    </div>
  );
}

function fmtInt(n: number): string {
  return n.toLocaleString("en-US");
}

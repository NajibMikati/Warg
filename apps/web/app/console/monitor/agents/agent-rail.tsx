"use client";

/*
 * AGENTS ▸ rail — an agent's standing as a PEEK (mirrors the Runs rail).
 *
 * Selecting an agent opens it here in the frame's locked 280px ConsoleRail: its
 * integrity (the tampered story, the one loud thing), trust tier, cost, and the
 * activity counts. The rich detail (rules, trust history, recent runs/activity)
 * lives on the full /console/monitor/agents/[agentId] page, reached via one quiet
 * "Open agent →" affordance — not duplicated at 280px.
 *
 * Idle (nothing selected): a quiet agent-set summary (agents · tampered · events ·
 * runs) + "Select an agent to inspect it." — the Runs idle-rail pattern.
 *
 * Fields come only from existing GETs: /api/agents (counts + integrity), the trust
 * tier from /api/governance/trust (joined in the list), and cost from
 * /api/costs?agent_id (fetched here on select). No invented fields.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, ShieldWarning } from "@phosphor-icons/react";
import { StatusGlyph, type GlyphState } from "@/components/console/status-glyph";
import { InfoHint } from "@/components/console/info-hint";
import { Button } from "@/components/ui/button";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { fmtTime } from "@/lib/event-format";
import { fmtUsd, fmtTokens } from "@/lib/cost";
import { cn } from "@/lib/utils";
import type { AgentRow } from "./agent-table";

export interface AgentTrust {
  agent_id: string;
  tier: string;
  assigned: boolean;
  suspended: boolean;
  time_in_tier_days: number | null;
  incidents: number;
}

const TIER_LABEL: Record<string, string> = {
  observed: "Observed",
  supervised: "Supervised",
  trusted: "Trusted",
  principal: "Principal",
};

export function tierLabel(tier: string | undefined | null): string {
  if (!tier) return "Trusted";
  return TIER_LABEL[tier] ?? tier;
}

/** integrity state → the pre-attentive glyph that carries it (DESIGN §2). */
export function agentGlyph(state: AgentRow["integrity"]["state"]): GlyphState {
  if (state === "tampered") return "tampered";
  if (state === "verified") return "verified";
  return "pending";
}

/* ── The selected-agent peek ─────────────────────────────────────────────── */

export function AgentRail({ agent, trust }: { agent: AgentRow; trust: AgentTrust | null }) {
  const [cost, setCost] = useState<{ calls: number; totalTokens: number; costUsd: number } | null>(
    null,
  );

  useEffect(() => {
    let alive = true;
    setCost(null);
    fetch(
      `/api/costs?account_id=${encodeURIComponent(ACCOUNT)}&agent_id=${encodeURIComponent(agent.agent_id)}`,
      { cache: "no-store" },
    )
      .then((r) => r.json())
      .then((d) => alive && setCost(d.totals ?? null))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [agent.agent_id]);

  const { integrity } = agent;

  return (
    <RailFrame title="Agent">
      {/* Header: identity + the integrity verdict (the loudest thing in the rail). */}
      <div className="flex flex-col gap-2 px-4 py-3.5">
        <div className="flex items-center gap-2">
          <StatusGlyph state={agentGlyph(integrity.state)} />
          <span className="min-w-0 flex-1 truncate font-mono text-[13px] font-medium text-foreground">
            {agent.agent_id}
          </span>
        </div>
        {integrity.state === "tampered" ? (
          <p className="flex items-center gap-1.5 text-[12.5px] font-medium text-tampered">
            <ShieldWarning size={14} weight="fill" />
            {integrity.tampered} tampered event{integrity.tampered === 1 ? "" : "s"}
            <InfoHint term="tampered" className="text-tampered/70" />
          </p>
        ) : integrity.state === "verified" ? (
          <p className="flex items-center gap-1.5 text-[12.5px] text-secondary">
            All {integrity.checked} checked event{integrity.checked === 1 ? "" : "s"} verified
            <InfoHint term="hash chain" />
          </p>
        ) : (
          <p className="text-[12.5px] text-muted">Verifying chain…</p>
        )}
      </div>

      {/* Trust tier — quiet, with the suspended/incident signals when they matter. */}
      <div className="flex flex-wrap items-center gap-2 border-t border-border px-4 py-3.5">
        <span className="inline-flex items-center rounded-md border border-accent/30 bg-accent/10 px-2 py-0.5 text-[11px] font-medium text-accent">
          {tierLabel(trust?.tier)}
        </span>
        {trust && !trust.assigned && <span className="text-[11px] text-faint">default</span>}
        {trust?.suspended && <span className="text-[11px] font-medium text-tampered">suspended</span>}
        {trust && trust.incidents > 0 && (
          <span className="text-[11.5px] text-muted">
            {trust.incidents} recent incident{trust.incidents === 1 ? "" : "s"}
          </span>
        )}
      </div>

      {/* Quiet supporting facts — present but suppressed (DESIGN §3). */}
      <dl className="flex flex-col gap-2.5 border-t border-border px-4 py-3.5">
        <Fact label="Events" value={`${agent.total}`} />
        <Fact label="Runs" value={`${agent.sessions}`} />
        <Fact
          label="Cost"
          value={cost ? `${fmtUsd(cost.costUsd)} · ${fmtTokens(cost.totalTokens)} tok` : "…"}
        />
        {agent.blocked > 0 && (
          <Fact label="Blocked" value={`${agent.blocked}`} valueClassName="text-blocked" />
        )}
        {agent.failed > 0 && (
          <Fact label="Failed" value={`${agent.failed}`} valueClassName="text-failed" />
        )}
        <Fact label="Last active" value={fmtTime(agent.last_active)} mono />
      </dl>

      {/* The one affordance into the full agent home (rules, trust history, runs). */}
      <div className="mt-auto border-t border-border p-4">
        <Button asChild variant="neutral" size="sm" className="w-full">
          <Link href={`/console/monitor/agents/${encodeURIComponent(agent.agent_id)}`}>
            Open agent <ArrowRight size={14} weight="bold" />
          </Link>
        </Button>
      </div>
    </RailFrame>
  );
}

/* ── The idle agent-set summary ──────────────────────────────────────────── */

export interface AgentsSummary {
  count: number;
  tampered: number;
  events: number;
  runs: number;
}

export function AgentsIdleRail({ summary }: { summary: AgentsSummary }) {
  const clean = summary.tampered === 0;
  return (
    <RailFrame title="Agents">
      <div className="flex flex-col gap-6 p-4">
        <dl className="flex flex-col gap-2.5">
          <Fact label="Agents" value={`${summary.count}`} />
          <Fact
            label={
              <span className="flex items-center gap-1">
                Tampered <InfoHint term="tampered" />
              </span>
            }
            value={`${summary.tampered}`}
            valueClassName={summary.tampered > 0 ? "font-medium text-tampered" : "text-faint"}
          />
          <Fact label="Events" value={`${summary.events}`} />
          <Fact label="Runs" value={`${summary.runs}`} />
        </dl>

        <p className="text-[12.5px] leading-relaxed text-secondary">
          {clean
            ? "Every agent's recent chain is intact."
            : `${summary.tampered} agent${summary.tampered === 1 ? "" : "s"} has a broken chain. Select it to see where.`}
        </p>

        <p className="text-[12px] leading-relaxed text-muted">Select an agent to inspect it.</p>
      </div>
    </RailFrame>
  );
}

/* ── Shared rail chrome (matches the Runs rail) ──────────────────────────── */

function RailFrame({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-full flex-col">
      <div className="flex h-12 shrink-0 items-center border-b border-border px-4 text-[13px] font-medium">
        {title}
      </div>
      {children}
    </div>
  );
}

function Fact({
  label,
  value,
  valueClassName,
  mono,
}: {
  label: React.ReactNode;
  value: string;
  valueClassName?: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="shrink-0 text-[12.5px] text-muted">{label}</dt>
      <dd
        className={cn(
          "min-w-0 truncate text-[13px] text-foreground",
          mono ? "font-mono text-[12px] tabular-nums" : "tabular-nums",
          valueClassName,
        )}
      >
        {value}
      </dd>
    </div>
  );
}

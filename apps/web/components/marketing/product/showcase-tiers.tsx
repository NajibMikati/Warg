"use client";

/*
 * TRUST TIERS SHOWCASE — a faithful slice of Governance ▸ Trust tiers
 * (apps/web/app/console/governance/tiers/page.tsx + lib/trust.ts). Graduated
 * autonomy: four tiers with inherited baselines, agents graded from their own
 * verified history. Not interactive — on a loop, support-bot earns its
 * promotion (Eligible → tier steps Trusted → Principal, counts adjust).
 */

import { CheckCircle, ShieldWarning } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { ShowcaseFrame, useInViewOnce, useLoopedPhases, useReduce } from "./primitives";

type Tier = "observed" | "supervised" | "trusted" | "principal";

const TIER_META: Record<Tier, { label: string; cls: string; baseline: string }> = {
  observed: { label: "Observed", cls: "border-pending/30 bg-pending/10 text-pending", baseline: "Every action held for a human." },
  supervised: { label: "Supervised", cls: "border-blocked/30 bg-blocked/10 text-blocked", baseline: "Irreversible & money-moving held." },
  trusted: { label: "Trusted", cls: "border-accent/30 bg-accent/10 text-accent", baseline: "Only irreversible actions held." },
  principal: { label: "Principal", cls: "border-verified/30 bg-verified/10 text-verified", baseline: "Nothing held. Still recorded." },
};
const ORDER: Tier[] = ["observed", "supervised", "trusted", "principal"];

function TierBadge({ tier }: { tier: Tier }) {
  const m = TIER_META[tier];
  return (
    <span className={cn("inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-medium transition-colors duration-300", m.cls)}>
      {m.label}
    </span>
  );
}

type Agent = {
  agent_id: string;
  total: number;
  baseTier: Tier;
  inTier: string;
  failMode: "open" | "closed";
};

const AGENTS: Agent[] = [
  { agent_id: "support-bot", total: 1204, baseTier: "trusted", inTier: "31d", failMode: "open" },
  { agent_id: "billing-agent", total: 842, baseTier: "supervised", inTier: "14d", failMode: "closed" },
  { agent_id: "data-sync", total: 56, baseTier: "trusted", inTier: "—", failMode: "open" },
  { agent_id: "finance-agent", total: 2103, baseTier: "principal", inTier: "3d", failMode: "closed" },
];

const GRID = "grid grid-cols-[minmax(150px,1.4fr)_120px_72px_minmax(170px,1fr)_120px]";
const HEAD = ["Agent", "Tier", "In tier", "Status", "Failure mode"];

export function TiersShowcase() {
  const reduce = useReduce();
  const { ref, inView } = useInViewOnce<HTMLDivElement>();
  // 0 idle · 1 support-bot eligible · 2 promoted to Principal
  const phase = useLoopedPhases(inView, [1800, 2000, 3200], reduce);
  const promoted = phase >= 2;
  const eligible = phase === 1;

  const counts: Record<Tier, number> = { observed: 0, supervised: 1, trusted: promoted ? 1 : 2, principal: promoted ? 2 : 1 };

  return (
    <div ref={ref}>
      <ShowcaseFrame>
        <div className="flex h-11 items-center border-b border-border bg-surface px-4">
          <span className="text-[13px] font-medium text-foreground">Trust tiers</span>
        </div>

        {/* Tier summary cards */}
        <div className="grid grid-cols-2 gap-px border-b border-border bg-border lg:grid-cols-4">
          {ORDER.map((t) => (
            <div key={t} className="flex flex-col gap-1.5 bg-card px-3 py-3">
              <div className="flex items-center justify-between">
                <TierBadge tier={t} />
                <span className="font-mono text-[13px] tabular-nums text-foreground transition-all duration-300">{counts[t]}</span>
              </div>
              <span className="text-[11px] leading-snug text-faint">{TIER_META[t].baseline}</span>
            </div>
          ))}
        </div>

        {/* Agents table */}
        <div className="relative overflow-hidden bg-background">
          <div className="min-w-[600px]">
            <div className={`${GRID} h-8 border-b border-border bg-surface`}>
              {HEAD.map((h) => (
                <div key={h} className="flex items-center px-3 text-[11px] font-medium uppercase tracking-wide text-faint">{h}</div>
              ))}
            </div>
            {AGENTS.map((a) => {
              const isStar = a.agent_id === "support-bot";
              const tier: Tier = isStar && promoted ? "principal" : a.baseTier;
              return (
                <div key={a.agent_id} className="grid h-12 grid-cols-[minmax(150px,1.4fr)_120px_72px_minmax(170px,1fr)_120px] border-b border-border">
                  <div className="flex min-w-0 flex-col justify-center px-3">
                    <span className="truncate font-mono text-[12.5px] text-foreground">{a.agent_id}</span>
                    <span className="text-[11px] text-faint">{a.total.toLocaleString()} events</span>
                  </div>
                  <div className="flex items-center px-3"><TierBadge tier={tier} /></div>
                  <div className="flex items-center px-3 font-mono text-[12px] tabular-nums text-muted">{a.inTier}</div>
                  <div className="flex items-center px-3">
                    <Status agent={a} eligible={isStar && eligible} promoted={isStar && promoted} />
                  </div>
                  <div className="flex items-center px-3">
                    <span className={cn("rounded-md border px-1.5 py-0.5 text-[11px]", a.failMode === "closed" ? "border-blocked/40 text-blocked" : "border-border text-muted")}>
                      {a.failMode === "closed" ? "Fail closed" : "Fail open"}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-background to-transparent sm:hidden" />
        </div>

        <div className="flex h-9 items-center border-t border-border bg-surface px-3 text-[12px] text-muted">
          <span className="tabular-nums">{AGENTS.length} agents</span>
        </div>
      </ShowcaseFrame>
    </div>
  );
}

function Status({ agent, eligible, promoted }: { agent: Agent; eligible: boolean; promoted: boolean }) {
  if (agent.agent_id === "data-sync") {
    return (
      <span className="inline-flex items-center gap-1.5 text-[12px] text-blocked">
        <ShieldWarning size={14} weight="fill" /> Demote: 28 repeats in one run
      </span>
    );
  }
  if (eligible || promoted) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[12px] text-verified">
        <CheckCircle size={14} weight="fill" /> {promoted ? "Promoted to Principal" : "Eligible for Principal"}
      </span>
    );
  }
  return <span className="text-[12px] text-faint">Clean</span>;
}

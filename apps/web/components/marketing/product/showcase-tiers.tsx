"use client";

/*
 * TRUST TIERS SHOWCASE — renders the REAL TierCard + AgentRow from
 * app/console/governance/tiers/tier-row.tsx and the real TIERS data from
 * lib/trust.ts. Non-interactive (ShowcaseFrame). On a loop, support-bot earns
 * its promotion: Eligible → tier steps Trusted → Principal, counts adjust.
 */

import { useMemo } from "react";
import { TIERS, type Tier } from "@/lib/trust";
import { AgentRow, TierCard, TIERS_GRID, type AgentTrust } from "@/app/console/governance/tiers/tier-row";
import { ShowcaseFrame, useInViewOnce, useLoopedPhases, useReduce } from "./primitives";

const noop = () => {};

function base(): AgentTrust[] {
  return [
    { agent_id: "support-bot", tier: "trusted", assigned: true, suspended: false, since: null, time_in_tier_days: 31, incidents: 0, tampered: 0, suggestion: null, breaker: null, fail_mode: "open", total: 1204, last_active: "" },
    { agent_id: "billing-agent", tier: "supervised", assigned: true, suspended: false, since: null, time_in_tier_days: 14, incidents: 0, tampered: 0, suggestion: null, breaker: null, fail_mode: "closed", total: 842, last_active: "" },
    { agent_id: "data-sync", tier: "trusted", assigned: false, suspended: false, since: null, time_in_tier_days: null, incidents: 0, tampered: 0, suggestion: null, breaker: { action: "demote", to: "supervised", reason: "28 repeats in one run" }, fail_mode: "open", total: 56, last_active: "" },
    { agent_id: "finance-agent", tier: "principal", assigned: true, suspended: false, since: null, time_in_tier_days: 3, incidents: 0, tampered: 0, suggestion: null, breaker: null, fail_mode: "closed", total: 2103, last_active: "" },
  ];
}

export function TiersShowcase() {
  const reduce = useReduce();
  const { ref, inView } = useInViewOnce<HTMLDivElement>();
  // 0 idle · 1 support-bot eligible · 2 promoted to Principal
  const phase = useLoopedPhases(inView, [1800, 2200, 3400], reduce);

  const agents = useMemo<AgentTrust[]>(() => {
    const a = base();
    const star = a[0]!;
    if (phase === 1) star.suggestion = { to: "principal", reason: "90d clean in Trusted" };
    if (phase >= 2) star.tier = "principal";
    return a;
  }, [phase]);

  const counts = useMemo(() => {
    const c: Record<Tier, number> = { observed: 0, supervised: 0, trusted: 0, principal: 0 };
    for (const a of agents) c[a.tier] += 1;
    return c;
  }, [agents]);

  return (
    <div ref={ref}>
      <ShowcaseFrame>
        <div className="flex h-12 items-center border-b border-border bg-surface px-4">
          <span className="text-[13px] font-medium text-foreground">Trust tiers</span>
        </div>

        <div className="bg-background px-4 py-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {TIERS.map((t) => (
              <TierCard key={t.id} t={t} count={counts[t.id]} />
            ))}
          </div>

          <h2 className="mb-2 mt-6 text-[11px] font-semibold uppercase tracking-wider text-faint">Agents</h2>
          <div className="relative overflow-hidden rounded-lg border border-border">
            <div className="min-w-[760px]">
              <div className={`grid border-b border-border bg-surface text-[11px] font-medium uppercase tracking-wide text-muted ${TIERS_GRID}`}>
                <div className="px-4 py-2.5">Agent</div>
                <div className="px-4 py-2.5">Tier</div>
                <div className="px-4 py-2.5">In tier</div>
                <div className="px-4 py-2.5">Status</div>
                <div className="px-4 py-2.5">Failure mode</div>
                <div className="px-4 py-2.5 text-right">Actions</div>
              </div>
              {agents.map((a) => (
                <AgentRow key={a.agent_id} a={a} busy={false} onPost={noop} />
              ))}
            </div>
            <div className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-background to-transparent sm:hidden" />
          </div>
        </div>
      </ShowcaseFrame>
    </div>
  );
}

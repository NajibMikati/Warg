"use client";

/*
 * GOVERNANCE > TRUST TIERS. Govern agents by graduated, earned autonomy instead
 * of a hand-written rule per agent. Every agent sits in a tier with an inherited
 * baseline policy; promotion is suggested from clean history and a circuit
 * breaker revokes trust automatically. Tier changes are recorded as accountable
 * events.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowsClockwise } from "@phosphor-icons/react";
import { Skeleton } from "@/components/ui/skeleton";
import { SectionLabel } from "@/components/ui/typography";
import { PillLabel } from "@/components/console/pill";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";
import { TIERS, NATIVE_CONDITIONS, type Tier } from "@/lib/trust";
import { AgentRow, TIERS_GRID as GRID, TIER_DOT, type AgentTrust } from "./tier-row";

export default function TiersPage() {
  const [agents, setAgents] = useState<AgentTrust[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    fetch(`/api/governance/trust?account_id=${ACCOUNT}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setAgents(d.agents ?? []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);
  useEffect(load, [load]);

  const post = useCallback(
    async (body: Record<string, unknown>) => {
      setBusy(String(body.agent_id));
      try {
        await fetch("/api/governance/trust", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ account_id: ACCOUNT, ...body }),
        });
        load();
      } finally {
        setBusy(null);
      }
    },
    [load],
  );

  const counts = useMemo(() => {
    const c: Record<Tier, number> = { observed: 0, supervised: 0, trusted: 0, principal: 0 };
    for (const a of agents) c[a.tier] += 1;
    return c;
  }, [agents]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-surface px-4">
        <span className="text-[13px] font-medium">Trust tiers</span>
        <button
          onClick={load}
          aria-label="Refresh"
          className="ml-auto grid h-[26px] w-[26px] place-items-center rounded-md border border-border bg-card text-muted outline-none transition-colors duration-150 hover:border-border-strong hover:text-foreground"
        >
          <ArrowsClockwise size={14} />
        </button>
      </div>

      <div className="flex shrink-0 items-center gap-2 border-b border-border bg-surface px-4 py-2 text-[12px] text-muted">
        Govern by tier, not by a rule per agent. Each tier inherits a baseline; trust is earned from
        clean history and revoked by the circuit breaker.
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        <div className="mx-auto max-w-[1080px] px-6 py-6">
          {/* ── Tier definitions (reference, de-boxed) — the definitions are constant,
                the COUNT is what varies per tier (stated once, on the page ground). ── */}
          <SectionLabel>Trust tiers</SectionLabel>
          <div className="mt-2 flex flex-col gap-3">
            {TIERS.map((t) => (
              <div key={t.id} className="flex items-start gap-3 px-2">
                <PillLabel label={t.label} dotClassName={TIER_DOT[t.id]} className="mt-px shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-[12.5px] leading-snug text-foreground">{t.summary}</p>
                  <p className="text-[12px] leading-snug text-muted">{t.baseline}</p>
                </div>
                <span className="shrink-0 text-right">
                  <span className="text-[13px] tabular-nums text-foreground">{counts[t.id]}</span>{" "}
                  <span className="text-[11px] text-faint">agent{counts[t.id] === 1 ? "" : "s"}</span>
                </span>
              </div>
            ))}
          </div>

          {/* ── warg-native conditions (reference, de-boxed) ─────────────────── */}
          <div className="mt-8">
            <SectionLabel>warg-native conditions</SectionLabel>
            <div className="mt-2 flex flex-col gap-2.5">
              {NATIVE_CONDITIONS.map((c) => (
                <div key={c.key} className="flex items-start gap-3 px-2">
                  <span className="mt-0.5 inline-flex h-4 items-center rounded bg-foreground/[0.06] px-1.5 text-[10px] font-medium uppercase tracking-wide text-muted">
                    {c.enforced === "inline" ? "inline" : "breaker"}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-medium text-foreground">{c.label}</div>
                    <div className="text-[12px] text-muted">{c.detail}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* ── Agents (de-boxed flowing rows on the page ground) ────────────── */}
          <div className="mt-8">
            <SectionLabel>Agents</SectionLabel>
            <div className="mt-2">
              <div className={cn("grid border-b border-border text-[11px] font-medium uppercase tracking-wide text-faint", GRID)}>
                <div className="px-4 py-2.5">Agent</div>
                <div className="px-4 py-2.5">Tier</div>
                <div className="px-4 py-2.5">In tier</div>
                <div className="px-4 py-2.5">Status</div>
                <div className="px-4 py-2.5">Failure mode</div>
                <div className="px-4 py-2.5 text-right">Actions</div>
              </div>

              {loading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className={cn("grid items-center border-b border-border last:border-b-0", GRID)}>
                    <div className="px-4 py-3"><Skeleton className="h-3 w-28" /></div>
                    <div className="px-4 py-3"><Skeleton className="h-4 w-20" /></div>
                    <div className="px-4 py-3"><Skeleton className="h-3 w-10" /></div>
                    <div className="px-4 py-3"><Skeleton className="h-3 w-40" /></div>
                    <div className="px-4 py-3"><Skeleton className="h-7 w-20" /></div>
                    <div className="flex justify-end px-4 py-3"><Skeleton className="h-7 w-24" /></div>
                  </div>
                ))
              ) : agents.length === 0 ? (
                <div className="flex flex-col items-center gap-2 px-4 py-16 text-center">
                  <p className="text-[14px] font-medium text-foreground">No agents yet</p>
                  <p className="text-[13px] text-muted">
                    Connect an agent so warg can grade its trust from real activity.
                  </p>
                  <Link
                    href="/console/settings/connect"
                    className="mt-1 text-[13px] font-medium text-accent outline-none hover:underline"
                  >
                    Open Connect
                  </Link>
                </div>
              ) : (
                agents.map((a) => (
                  <AgentRow key={a.agent_id} a={a} busy={busy === a.agent_id} onPost={post} />
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

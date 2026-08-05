"use client";

/*
 * GOVERNANCE > TRUST TIERS. Reference sections plus a flowing agents list on the
 * page ground, agent detail and every control in the rail (the same third tier as
 * Runs / Reversals).
 *   JOB:      govern agents by graduated, earned autonomy, a tier per agent, not a
 *             hand-written rule each. Promotion is earned from clean history; the
 *             circuit breaker revokes trust automatically. Changes are accountable.
 *   ANSWER:   the agents LEAD (the varying, actionable part — same order as
 *             Reversals: activity first, reference second); the tier ladder and
 *             warg-native conditions follow as quiet reference, said once.
 *   NEXT:     select an agent to inspect it, then promote / demote / suspend or set
 *             its failure mode from the rail.
 *   SUPPRESS: the model down to two de-boxed reference blocks; the controls move off
 *             the row into the rail, so the row stays a quiet glyph + id + tier.
 *
 * The marketing AgentRow / TierCard (tier-row.tsx) are left untouched for the
 * product page; the console builds its own selectable rows.
 */

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowsClockwise } from "@phosphor-icons/react";
import { Skeleton } from "@/components/ui/skeleton";
import { SectionLabel } from "@/components/ui/typography";
import { StatusGlyph } from "@/components/console/status-glyph";
import { PillLabel } from "@/components/console/pill";
import { ConsoleRail, useConsoleRail } from "@/components/console/rail";
import { useListNav } from "@/components/console/use-list-nav";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";
import { TIERS, NATIVE_CONDITIONS, tierDef, type Tier } from "@/lib/trust";
import { TIER_DOT, type AgentTrust } from "./tier-row";
import { TierRail, TiersIdleRail, standingOf, type TiersSummary } from "./tier-rail";

function rowDomId(id: string): string {
  return `agent-row-${id}`;
}

export default function TiersPage() {
  return (
    <Suspense fallback={<div className="h-full bg-background" />}>
      <TiersInner />
    </Suspense>
  );
}

function TiersInner() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();

  const [agents, setAgents] = useState<AgentTrust[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  const selectedId = sp?.get("agent") ?? null;
  const { openRail } = useConsoleRail();

  const load = useCallback(() => {
    setLoading(true);
    fetch(`/api/governance/trust?account_id=${ACCOUNT}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setAgents(d.agents ?? []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);
  useEffect(load, [load]);

  const select = useCallback(
    (id: string) => {
      if (id !== selectedId) {
        const p = new URLSearchParams(sp?.toString() ?? "");
        p.set("agent", id);
        router.replace(`${pathname}?${p.toString()}`, { scroll: false });
      }
      openRail();
    },
    [router, pathname, sp, selectedId, openRail],
  );

  useEffect(() => {
    if (!selectedId || loading) return;
    document.getElementById(rowDomId(selectedId))?.scrollIntoView({ block: "nearest" });
  }, [selectedId, loading]);

  // The shared keyboard-triage gesture over the agents list.
  useListNav({
    ids: useMemo(() => agents.map((a) => a.agent_id), [agents]),
    selectedId,
    onSelect: select,
    onClear: useCallback(() => {
      const p = new URLSearchParams(sp?.toString() ?? "");
      p.delete("agent");
      router.replace(`${pathname}${p.toString() ? `?${p.toString()}` : ""}`, { scroll: false });
    }, [sp, router, pathname]),
  });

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

  const selected = useMemo(
    () => (selectedId ? agents.find((a) => a.agent_id === selectedId) ?? null : null),
    [agents, selectedId],
  );

  const summary = useMemo<TiersSummary>(
    () => ({
      total: agents.length,
      counts,
      eligible: agents.filter((a) => a.suggestion && !a.breaker && !a.suspended).length,
      breakers: agents.filter((a) => a.breaker).length,
    }),
    [agents, counts],
  );

  // Memoized so ConsoleRail receives a stable node (its effect is keyed on the
  // node); a fresh element every render would loop the shell.
  const railInner = useMemo(
    () =>
      selected ? (
        <TierRail a={selected} busy={busy === selected.agent_id} onPost={post} />
      ) : (
        <TiersIdleRail summary={summary} />
      ),
    [selected, busy, post, summary],
  );

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-8">
        <span className="text-[13px] font-medium">Trust tiers</span>
        {!loading && agents.length > 0 && (
          <span className="text-[12px] tabular-nums text-muted">
            {agents.length} agent{agents.length === 1 ? "" : "s"}
            {summary.eligible > 0 && (
              <span className="text-verified"> · {summary.eligible} eligible for promotion</span>
            )}
            {summary.breakers > 0 && (
              <span className="text-tampered"> · {summary.breakers} breaker tripped</span>
            )}
          </span>
        )}
        <button
          onClick={load}
          aria-label="Refresh"
          className="ml-auto grid h-7 w-7 place-items-center rounded-md text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.04] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          <ArrowsClockwise size={14} />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
        <div className="w-full px-8 py-7">
          <p className="mb-6 max-w-2xl px-1 text-[12.5px] leading-relaxed text-muted">
            Govern by tier, not by a rule per agent. Each tier inherits a baseline; trust is earned
            from clean history and revoked by the circuit breaker.
          </p>

          {/* Agents LEAD — the varying, actionable part. Reference sits below. */}
          <SectionLabel>Agents</SectionLabel>
          <div className="mt-2 flex flex-col">
            {loading ? (
              <div className="flex flex-col gap-2.5 px-2 py-1">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-7 w-full" />
                ))}
              </div>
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
                  Connect agents
                </Link>
              </div>
            ) : (
              agents.map((a) => (
                <AgentTierRow
                  key={a.agent_id}
                  a={a}
                  selected={a.agent_id === selectedId}
                  onSelect={select}
                />
              ))
            )}
          </div>

          {/* Tier definitions (reference, de-boxed). The definitions are constant;
              the COUNT is what varies, stated once on the page ground. */}
          <div className="mt-9">
            <SectionLabel>Trust tiers</SectionLabel>
            <div className="mt-2 flex flex-col gap-3">
              {TIERS.map((t) => (
                <div key={t.id} className="flex items-start gap-3 px-1">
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
          </div>

          {/* warg-native conditions (reference, de-boxed). */}
          <div className="mt-8">
            <SectionLabel>warg-native conditions</SectionLabel>
            <div className="mt-2 flex flex-col gap-2.5">
              {NATIVE_CONDITIONS.map((c) => (
                <div key={c.key} className="flex items-start gap-3 px-1">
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
        </div>
      </div>

      <ConsoleRail>{railInner}</ConsoleRail>
    </div>
  );
}

/* An agent row, on the page ground. The whole row selects (opens the rail); the
 * glyph carries standing, the id and tier identify it, and the controls live in
 * the rail. Clean and scannable, no inline mutation controls. */
function AgentTierRow({
  a,
  selected,
  onSelect,
}: {
  a: AgentTrust;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const standing = standingOf(a);
  return (
    <div
      id={rowDomId(a.agent_id)}
      role="button"
      tabIndex={0}
      aria-current={selected}
      onClick={() => onSelect(a.agent_id)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(a.agent_id);
        }
      }}
      className={cn(
        "group flex min-h-[42px] w-full cursor-pointer items-start gap-2.5 rounded-md px-2 py-2 text-[13px] outline-none transition-colors duration-100 ease-out",
        selected
          ? "bg-accent/[0.08] text-foreground"
          : "hover:bg-foreground/[0.04] focus-visible:bg-foreground/[0.04] active:bg-foreground/[0.04]",
      )}
    >
      <span className="flex min-h-[24px] shrink-0 items-center">
        <StatusGlyph state={standing.glyph} dense tooltip={false} />
      </span>

      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex min-h-[24px] items-center gap-1.5">
          <span className="truncate font-mono text-[12.5px] text-foreground">{a.agent_id}</span>
          {!a.assigned && <span className="shrink-0 text-[10px] text-faint">default</span>}
        </span>
        <span className={cn("truncate text-[12px]", standing.tone)} title={standing.title}>
          {standing.text}
        </span>
      </div>

      <div className="flex min-h-[24px] shrink-0 items-center gap-3">
        <span className="hidden tabular-nums text-[12px] text-faint lg:inline">{a.total} events</span>
        <PillLabel label={tierDef(a.tier).label} dotClassName={TIER_DOT[a.tier]} />
      </div>
    </div>
  );
}

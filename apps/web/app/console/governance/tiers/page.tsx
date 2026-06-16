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
import {
  ArrowsClockwise,
  ArrowUp,
  ArrowDown,
  Prohibit,
  ShieldWarning,
  CheckCircle,
} from "@phosphor-icons/react";
import { Skeleton } from "@/components/ui/skeleton";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";
import { TIERS, TIER_ORDER, NATIVE_CONDITIONS, tierDef, tierRank, type Tier } from "@/lib/trust";

interface AgentTrust {
  agent_id: string;
  tier: Tier;
  assigned: boolean;
  suspended: boolean;
  since: string | null;
  time_in_tier_days: number | null;
  incidents: number;
  tampered: number;
  suggestion: { to: Tier; reason: string } | null;
  breaker: { action: "suspend" | "demote"; to?: Tier; reason: string } | null;
  fail_mode: "open" | "closed";
  total: number;
  last_active: string;
}

/** Shared so the header, skeleton, and rows never drift out of alignment. */
const GRID = "grid-cols-[minmax(150px,1.3fr)_130px_78px_minmax(170px,1fr)_122px_132px]";

const TIER_TONE: Record<Tier, string> = {
  observed: "border-pending/30 bg-pending/10 text-pending",
  supervised: "border-blocked/30 bg-blocked/10 text-blocked",
  trusted: "border-accent/30 bg-accent/10 text-accent",
  principal: "border-verified/30 bg-verified/10 text-verified",
};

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
          {/* Per-tier inherited policy */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {TIERS.map((t) => (
              <div key={t.id} className="rounded-lg border border-border bg-card p-3.5">
                <div className="flex items-center justify-between">
                  <span className={cn("inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium", TIER_TONE[t.id])}>
                    {t.label}
                  </span>
                  <span className="font-mono text-[15px] tabular-nums text-foreground">{counts[t.id]}</span>
                </div>
                <p className="mt-2 text-[12px] leading-snug text-foreground">{t.summary}</p>
                <p className="mt-1 text-[11.5px] leading-snug text-muted">{t.baseline}</p>
              </div>
            ))}
          </div>

          {/* warg-native conditions */}
          <h2 className="mb-2 mt-7 text-[11px] font-semibold uppercase tracking-wider text-faint">
            warg-native conditions
          </h2>
          <div className="overflow-hidden rounded-lg border border-border bg-card">
            {NATIVE_CONDITIONS.map((c, i) => (
              <div
                key={c.key}
                className={cn(
                  "flex items-start gap-3 px-4 py-2.5",
                  i < NATIVE_CONDITIONS.length - 1 && "border-b border-border",
                )}
              >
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

          {/* Agents by tier */}
          <h2 className="mb-2 mt-7 text-[11px] font-semibold uppercase tracking-wider text-faint">
            Agents
          </h2>
          <div className="overflow-hidden rounded-lg border border-border">
            <div className={cn("grid border-b border-border bg-surface text-[11px] font-medium uppercase tracking-wide text-muted", GRID)}>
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
  );
}

function AgentRow({
  a,
  busy,
  onPost,
}: {
  a: AgentTrust;
  busy: boolean;
  onPost: (body: Record<string, unknown>) => void;
}) {
  const rank = tierRank(a.tier);
  const up = TIER_ORDER[rank + 1];
  const down = TIER_ORDER[rank - 1];
  return (
    <div className={cn("grid items-center border-b border-border last:border-b-0", GRID)}>
      <div className="min-w-0 px-4 py-3">
        <Link
          href={`/console/monitor/agents/${encodeURIComponent(a.agent_id)}`}
          className="truncate font-mono text-[12.5px] text-foreground outline-none hover:text-accent hover:underline"
        >
          {a.agent_id}
        </Link>
        <div className="text-[11px] text-faint tabular-nums">{a.total} events</div>
      </div>

      <div className="px-4 py-3">
        <span className={cn("inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium", TIER_TONE[a.tier])}>
          {tierDef(a.tier).label}
        </span>
        {!a.assigned && <span className="ml-1 text-[10px] text-faint">default</span>}
      </div>

      <div className="px-4 py-3 font-mono text-[12px] tabular-nums text-muted">
        {a.time_in_tier_days === null ? "·" : `${a.time_in_tier_days}d`}
      </div>

      <div className="min-w-0 px-4 py-3">
        {a.suspended ? (
          <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-tampered">
            <Prohibit size={13} weight="bold" /> Suspended
          </span>
        ) : a.breaker ? (
          <span className="inline-flex items-center gap-1.5 text-[12px] text-blocked" title={a.breaker.reason}>
            <ShieldWarning size={13} weight="fill" />
            {a.breaker.action === "suspend" ? "Suspend suggested" : `Demote to ${a.breaker.to}`}: {a.breaker.reason}
          </span>
        ) : a.suggestion ? (
          <span className="inline-flex items-center gap-1.5 text-[12px] text-verified" title={a.suggestion.reason}>
            <CheckCircle size={13} weight="fill" /> Eligible for {tierDef(a.suggestion.to).label}
          </span>
        ) : (
          <span className="text-[12px] text-faint">
            {a.incidents > 0 ? `${a.incidents} recent incident${a.incidents === 1 ? "" : "s"}` : "Clean"}
          </span>
        )}
      </div>

      <div className="px-4 py-3">
        <select
          value={a.fail_mode}
          onChange={(e) => onPost({ agent_id: a.agent_id, fail_mode: e.target.value })}
          disabled={busy}
          aria-label={`Failure mode for ${a.agent_id}`}
          title={
            a.fail_mode === "closed"
              ? "Fail closed blocks the action if warg cannot evaluate it. Safer for high-risk agents but can interrupt them during a warg outage."
              : "Fail open lets the action through if warg cannot evaluate it. This is the default."
          }
          className={cn(
            "h-7 w-full rounded-md border bg-card px-1.5 text-[11.5px] outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50",
            a.fail_mode === "closed" ? "border-blocked/40 text-blocked" : "border-border text-muted",
          )}
        >
          <option value="open">Fail open</option>
          <option value="closed">Fail closed</option>
        </select>
      </div>

      <div className="flex items-center justify-end gap-1 px-3 py-3">
        {a.suspended ? (
          <RowBtn label="Reinstate" onClick={() => onPost({ agent_id: a.agent_id, action: "reinstate" })} disabled={busy} />
        ) : (
          <>
            {a.breaker && (
              <RowBtn
                label={a.breaker.action === "suspend" ? "Suspend" : `Demote`}
                tone="danger"
                onClick={() =>
                  a.breaker!.action === "suspend"
                    ? onPost({ agent_id: a.agent_id, action: "suspend", reason: a.breaker!.reason })
                    : onPost({ agent_id: a.agent_id, tier: a.breaker!.to, previous: a.tier, reason: a.breaker!.reason })
                }
                disabled={busy}
              />
            )}
            {up && (
              <IconBtn label={`Promote to ${tierDef(up).label}`} onClick={() => onPost({ agent_id: a.agent_id, tier: up, previous: a.tier })} disabled={busy}>
                <ArrowUp size={14} weight="bold" />
              </IconBtn>
            )}
            {down && (
              <IconBtn label={`Demote to ${tierDef(down).label}`} onClick={() => onPost({ agent_id: a.agent_id, tier: down, previous: a.tier })} disabled={busy}>
                <ArrowDown size={14} weight="bold" />
              </IconBtn>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function RowBtn({
  label,
  onClick,
  disabled,
  tone,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  tone?: "danger";
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "h-7 rounded-md border px-2.5 text-[11.5px] font-medium outline-none transition-colors duration-150 disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-accent/50",
        tone === "danger"
          ? "border-tampered/30 bg-tampered/10 text-tampered hover:bg-tampered/15"
          : "border-border-strong bg-card text-foreground hover:bg-foreground/[0.04]",
      )}
    >
      {label}
    </button>
  );
}

function IconBtn({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="grid h-7 w-7 place-items-center rounded-md border border-border bg-card text-muted outline-none transition-colors duration-150 hover:border-border-strong hover:text-foreground disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-accent/50"
    >
      {children}
    </button>
  );
}

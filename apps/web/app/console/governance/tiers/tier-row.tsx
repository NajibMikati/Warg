"use client";

/*
 * Trust-tier presentational pieces — the per-tier summary card and the agent
 * row. Extracted so the console Trust-tiers page and the marketing product page
 * render the SAME card + row. Behavior arrives via callbacks; the marketing
 * surface passes no-ops inside a non-interactive frame.
 */

import Link from "next/link";
import { ArrowUp, ArrowDown, Prohibit, ShieldWarning, CheckCircle } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { TIER_ORDER, tierDef, tierRank, type Tier, type TierDef } from "@/lib/trust";

export interface AgentTrust {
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
export const TIERS_GRID = "grid-cols-[minmax(150px,1.3fr)_130px_78px_minmax(170px,1fr)_122px_132px]";

export const TIER_TONE: Record<Tier, string> = {
  observed: "border-pending/30 bg-pending/10 text-pending",
  supervised: "border-blocked/30 bg-blocked/10 text-blocked",
  trusted: "border-accent/30 bg-accent/10 text-accent",
  principal: "border-verified/30 bg-verified/10 text-verified",
};

export function TierCard({ t, count }: { t: TierDef; count: number }) {
  return (
    <div className="rounded-lg border border-border bg-card p-3.5">
      <div className="flex items-center justify-between">
        <span className={cn("inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium", TIER_TONE[t.id])}>
          {t.label}
        </span>
        <span className="font-mono text-[15px] tabular-nums text-foreground">{count}</span>
      </div>
      <p className="mt-2 text-[12px] leading-snug text-foreground">{t.summary}</p>
      <p className="mt-1 text-[11.5px] leading-snug text-muted">{t.baseline}</p>
    </div>
  );
}

export function AgentRow({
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
    <div className={cn("grid items-center border-b border-border last:border-b-0", TIERS_GRID)}>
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

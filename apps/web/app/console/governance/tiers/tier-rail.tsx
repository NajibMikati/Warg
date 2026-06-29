"use client";

/*
 * TRUST TIERS rail. The agent trust detail, the same third tier as the
 * Runs / Reversals rails. Selecting an agent opens its standing here: tier, time
 * in tier, incidents, the circuit-breaker or promotion reasoning, the failure
 * mode, and every mutation (promote / demote / suspend / reinstate). The list row
 * stays a quiet glyph + id + tier; all the controls live here.
 *
 * Idle (nothing selected): the tier distribution and counts plus
 * "Select an agent to inspect it."
 */

import Link from "next/link";
import { ArrowDown, ArrowUp } from "@phosphor-icons/react";
import { StatusGlyph, type GlyphState } from "@/components/console/status-glyph";
import { PillLabel } from "@/components/console/pill";
import { cn } from "@/lib/utils";
import { TIERS, TIER_ORDER, tierDef, tierRank, type Tier } from "@/lib/trust";
import { TIER_DOT, type AgentTrust } from "./tier-row";

export interface TiersSummary {
  total: number;
  counts: Record<Tier, number>;
  eligible: number;
  breakers: number;
}

/* Standing maps to a StatusGlyph state and a one-line gloss. The glyph is the
 * pre-attentive mark; a non-zero incident count is the one loud (red) signal. */
export function standingOf(a: AgentTrust): {
  glyph: GlyphState;
  text: string;
  tone: string;
  title?: string;
} {
  if (a.suspended) {
    return { glyph: "tampered", text: "Suspended", tone: "font-medium text-tampered" };
  }
  if (a.breaker) {
    return {
      glyph: "blocked",
      text:
        a.breaker.action === "suspend"
          ? `Suspend suggested: ${a.breaker.reason}`
          : `Demote to ${a.breaker.to}: ${a.breaker.reason}`,
      tone: "text-blocked",
      title: a.breaker.reason,
    };
  }
  if (a.suggestion) {
    return {
      glyph: "verified",
      text: `Eligible for ${tierDef(a.suggestion.to).label}`,
      tone: "text-secondary",
      title: a.suggestion.reason,
    };
  }
  if (a.incidents > 0) {
    return {
      glyph: "neutral",
      text: `${a.incidents} recent incident${a.incidents === 1 ? "" : "s"}`,
      tone: "font-medium text-tampered",
    };
  }
  return { glyph: "verified", text: "Clean", tone: "text-faint" };
}

function fmtFull(ts: string | null): string {
  if (!ts) return "never";
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "never";
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

/* The selected-agent detail panel. */
export function TierRail({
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
  const standing = standingOf(a);

  return (
    <RailFrame title="Agent">
      {/* Header: glyph + id, the tier, and the standing line. */}
      <div className="flex flex-col gap-2.5 px-4 py-3.5">
        <div className="flex items-center gap-2">
          <StatusGlyph state={standing.glyph} />
          <Link
            href={`/console/monitor/agents/${encodeURIComponent(a.agent_id)}`}
            className="min-w-0 flex-1 truncate font-mono text-[12.5px] text-foreground underline-offset-2 hover:text-accent hover:underline"
          >
            {a.agent_id}
          </Link>
        </div>
        <div className="flex items-center gap-2">
          <PillLabel label={tierDef(a.tier).label} dotClassName={TIER_DOT[a.tier]} />
          {!a.assigned && <span className="text-[10px] text-faint">default tier</span>}
        </div>
        <span className={cn("text-[12px]", standing.tone)} title={standing.title}>
          {standing.text}
        </span>
      </div>

      {/* Quiet facts. */}
      <dl className="flex flex-col gap-2.5 border-t border-border px-4 py-3.5">
        <Fact
          label="Time in tier"
          value={a.time_in_tier_days === null ? "new" : `${a.time_in_tier_days}d`}
        />
        <Fact label="Events" value={`${a.total}`} />
        <Fact
          label="Incidents"
          value={`${a.incidents}`}
          valueClassName={a.incidents > 0 ? "font-medium text-tampered" : "text-faint"}
        />
        <Fact label="Last active" value={fmtFull(a.last_active)} />
      </dl>

      {/* The reasoning behind a breaker or a promotion suggestion. */}
      {(a.breaker || a.suggestion) && (
        <div className="border-t border-border px-4 py-3.5">
          <div className="mb-1 text-[12px] text-muted">
            {a.breaker ? "Circuit breaker" : "Promotion suggestion"}
          </div>
          <p className="text-[12.5px] leading-relaxed text-secondary">
            {a.breaker?.reason ?? a.suggestion?.reason}
          </p>
        </div>
      )}

      {/* Failure mode. */}
      <div className="border-t border-border px-4 py-3.5">
        <div className="mb-2 text-[12px] text-muted">Failure mode</div>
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
            "h-8 w-full rounded-md border bg-card px-2 text-[12px] outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50",
            a.fail_mode === "closed" ? "border-blocked/40 text-blocked" : "border-border text-muted",
          )}
        >
          <option value="open">Fail open</option>
          <option value="closed">Fail closed</option>
        </select>
        <p className="mt-1.5 text-[11.5px] leading-relaxed text-faint">
          {a.fail_mode === "closed"
            ? "Blocks the action when warg cannot evaluate it."
            : "Lets the action through when warg cannot evaluate it."}
        </p>
      </div>

      {/* Mutations, co-located with the agent they act on. */}
      <div className="mt-auto flex flex-col gap-2 border-t border-border px-4 py-3.5">
        {a.suspended ? (
          <RailButton onClick={() => onPost({ agent_id: a.agent_id, action: "reinstate" })} disabled={busy}>
            Reinstate
          </RailButton>
        ) : (
          <>
            {a.breaker && (
              <RailButton
                tone="danger"
                disabled={busy}
                onClick={() =>
                  a.breaker!.action === "suspend"
                    ? onPost({ agent_id: a.agent_id, action: "suspend", reason: a.breaker!.reason })
                    : onPost({ agent_id: a.agent_id, tier: a.breaker!.to, previous: a.tier, reason: a.breaker!.reason })
                }
              >
                {a.breaker.action === "suspend" ? "Suspend now" : `Demote to ${tierDef(a.breaker.to!).label}`}
              </RailButton>
            )}
            {up && (
              <RailButton
                disabled={busy}
                onClick={() => onPost({ agent_id: a.agent_id, tier: up, previous: a.tier })}
              >
                <ArrowUp size={14} weight="bold" /> Promote to {tierDef(up).label}
              </RailButton>
            )}
            {down && (
              <RailButton
                disabled={busy}
                onClick={() => onPost({ agent_id: a.agent_id, tier: down, previous: a.tier })}
              >
                <ArrowDown size={14} weight="bold" /> Demote to {tierDef(down).label}
              </RailButton>
            )}
          </>
        )}
      </div>
    </RailFrame>
  );
}

/* The idle tiers summary, the tier distribution at a glance. */
export function TiersIdleRail({ summary }: { summary: TiersSummary }) {
  return (
    <RailFrame title="Trust tiers">
      <div className="flex flex-col gap-6 p-4">
        <p className="text-[13px] text-secondary">
          {summary.total === 0
            ? "No agents graded yet."
            : `${summary.total} agent${summary.total === 1 ? "" : "s"} graded by trust.`}
        </p>

        <dl className="flex flex-col gap-2.5">
          {TIERS.map((t) => (
            <div key={t.id} className="flex items-baseline justify-between gap-3">
              <dt className="flex items-center gap-1.5 text-[12.5px] text-muted">
                <span className={cn("h-1.5 w-1.5 rounded-full", TIER_DOT[t.id])} />
                {t.label}
              </dt>
              <dd className="text-[13px] tabular-nums text-foreground">{summary.counts[t.id]}</dd>
            </div>
          ))}
        </dl>

        {(summary.eligible > 0 || summary.breakers > 0) && (
          <dl className="flex flex-col gap-2.5 border-t border-border pt-4">
            {summary.eligible > 0 && (
              <Fact label="Eligible to promote" value={`${summary.eligible}`} valueClassName="text-secondary" />
            )}
            {summary.breakers > 0 && (
              <Fact label="Breaker tripped" value={`${summary.breakers}`} valueClassName="font-medium text-blocked" />
            )}
          </dl>
        )}

        <p className="text-[12px] leading-relaxed text-muted">Select an agent to inspect it.</p>
      </div>
    </RailFrame>
  );
}

/* Shared rail chrome (mirrors the Reversals / Checkpoints rails). */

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
}: {
  label: string;
  value: string;
  valueClassName?: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="shrink-0 text-[12.5px] text-muted">{label}</dt>
      <dd className={cn("min-w-0 truncate text-[13px] text-foreground", valueClassName)}>{value}</dd>
    </div>
  );
}

function RailButton({
  onClick,
  children,
  tone,
  disabled,
}: {
  onClick: () => void;
  children: React.ReactNode;
  tone?: "danger";
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "inline-flex h-8 items-center justify-center gap-1.5 rounded-md border px-2.5 text-[12.5px] font-medium outline-none transition-colors duration-150 disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-accent/50",
        tone === "danger"
          ? "border-tampered/30 bg-tampered/[0.06] text-tampered hover:bg-tampered/10"
          : "border-border bg-card text-foreground hover:border-border-strong hover:bg-foreground/[0.04]",
      )}
    >
      {children}
    </button>
  );
}

"use client";

/*
 * GOVERNANCE → TRUST TIERS — page thesis (reference sections + a flowing agents list).
 *   JOB:      govern agents by graduated, earned autonomy — a tier per agent, not a
 *             hand-written rule each. Promotion is earned from clean history; the
 *             circuit breaker revokes trust automatically. Changes are accountable.
 *   ANSWER:   the tier ladder + warg-native conditions as quiet reference (said once
 *             on the page ground); the agents themselves as a flowing list.
 *   NEXT:     promote / demote / suspend an agent, set its failure mode, or open it.
 *   SUPPRESS: the model down to two de-boxed reference blocks; no cards, no table.
 *
 * Recomposed to the signed-off Linear template: the agents table is now flowing
 * ListRows on the page ground (StatusGlyph carries standing; inline controls in the
 * edge-anchored props), and the reference sits above it de-boxed. The marketing
 * AgentRow/TierCard (tier-row.tsx) are left untouched for the product page.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, ArrowsClockwise } from "@phosphor-icons/react";
import { Skeleton } from "@/components/ui/skeleton";
import { SectionLabel } from "@/components/ui/typography";
import { StatusGlyph, type GlyphState } from "@/components/console/status-glyph";
import { PillLabel } from "@/components/console/pill";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";
import { TIERS, NATIVE_CONDITIONS, TIER_ORDER, tierDef, tierRank, type Tier } from "@/lib/trust";
import { TIER_DOT, type AgentTrust } from "./tier-row";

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
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-8">
        <span className="text-[13px] font-medium">Trust tiers</span>
        {!loading && agents.length > 0 && (
          <span className="text-[12px] tabular-nums text-muted">
            {agents.length} agent{agents.length === 1 ? "" : "s"}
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
        <div className="w-full max-w-[1040px] px-8 py-7">
          <p className="mb-6 max-w-2xl px-1 text-[12.5px] leading-relaxed text-muted">
            Govern by tier, not by a rule per agent. Each tier inherits a baseline; trust is earned
            from clean history and revoked by the circuit breaker.
          </p>

          {/* ── Tier definitions (reference, de-boxed) — definitions are constant; the
                COUNT is what varies, stated once on the page ground. ──────────────── */}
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

          {/* ── warg-native conditions (reference, de-boxed) ─────────────────── */}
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

          {/* ── Agents — flowing rows on the page ground (the thing that varies) ── */}
          <div className="mt-9">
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
                    Open Connect
                  </Link>
                </div>
              ) : (
                agents.map((a) => (
                  <AgentTierRow key={a.agent_id} a={a} busy={busy === a.agent_id} onPost={post} />
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* Standing → the StatusGlyph state + its one-line gloss. The glyph is the
 * pre-attentive mark; the incident count is the single loud (red) signal. */
function standingOf(a: AgentTrust): { glyph: GlyphState; text: string; tone: string; title?: string } {
  if (a.suspended) {
    return { glyph: "tampered", text: "Suspended", tone: "font-medium text-tampered" };
  }
  if (a.breaker) {
    return {
      glyph: "blocked",
      text:
        a.breaker.action === "suspend"
          ? `Suspend suggested · ${a.breaker.reason}`
          : `Demote to ${a.breaker.to} · ${a.breaker.reason}`,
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

function AgentTierRow({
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
    <div className="group flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-[13px] transition-colors duration-100 ease-out hover:bg-foreground/[0.04]">
      <StatusGlyph state={standing.glyph} dense tooltip={false} className="shrink-0" />

      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center gap-1.5">
          <Link
            href={`/console/monitor/agents/${encodeURIComponent(a.agent_id)}`}
            className="truncate font-mono text-[12.5px] text-foreground outline-none hover:text-accent hover:underline"
          >
            {a.agent_id}
          </Link>
          {!a.assigned && <span className="shrink-0 text-[10px] text-faint">default</span>}
        </span>
        <span className={cn("truncate text-[12px]", standing.tone)} title={standing.title}>
          {standing.text}
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-x-3 gap-y-1.5">
        <span className="hidden tabular-nums text-[12px] text-faint lg:inline">
          {a.total} events
        </span>
        <PillLabel label={tierDef(a.tier).label} dotClassName={TIER_DOT[a.tier]} />
        <span className="hidden w-7 text-right font-mono text-[12px] tabular-nums text-muted md:inline">
          {a.time_in_tier_days === null ? "·" : `${a.time_in_tier_days}d`}
        </span>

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
            "h-7 rounded-md border bg-card px-1.5 text-[11.5px] outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50",
            a.fail_mode === "closed" ? "border-blocked/40 text-blocked" : "border-border text-muted",
          )}
        >
          <option value="open">Fail open</option>
          <option value="closed">Fail closed</option>
        </select>

        <div className="flex items-center gap-1">
          {a.suspended ? (
            <RowBtn label="Reinstate" onClick={() => onPost({ agent_id: a.agent_id, action: "reinstate" })} disabled={busy} />
          ) : (
            <>
              {a.breaker && (
                <RowBtn
                  label={a.breaker.action === "suspend" ? "Suspend" : "Demote"}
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
          : "border-border bg-card text-foreground hover:border-border-strong hover:bg-foreground/[0.04]",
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
      className="grid h-7 w-7 place-items-center rounded-md text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.06] hover:text-foreground disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-accent/50"
    >
      {children}
    </button>
  );
}

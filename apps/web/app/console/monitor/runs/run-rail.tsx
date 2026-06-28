"use client";

/*
 * RUNS ▸ rail — the run detail as a PEEK (LAYOUT.md §6; the Approvals rail pattern).
 *
 * Selecting a run opens its detail here in the frame's locked 280px ConsoleRail.
 * The detail IS the trace: header (integrity glyph + agent + goal), a plain
 * integrity line, then the EVENT TIMELINE — the hash chain made visible as a
 * vertical sequence of compact steps, with the broken step marked in the danger
 * token at exactly the break point. Quiet supporting facts below.
 *
 * This is a PEEK, not the deep dive. The heavy forensic tools (causal Graph,
 * Replay, Reverse-run, the Evidence panel) need width + modals and already live
 * on the full /console/monitor/runs/[id] page — the rail offers one clean
 * "Open run →" affordance to get there. Don't shrink those into 280px.
 *
 * Idle (nothing selected): a quiet run-set summary (N runs · N tampered · agents)
 * + "Select a run to inspect its chain." — the Approvals Queue-summary pattern.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, CircleNotch, ShieldWarning } from "@phosphor-icons/react";
import { StatusGlyph, type GlyphState } from "@/components/console/status-glyph";
import { InfoHint } from "@/components/console/info-hint";
import { Button } from "@/components/ui/button";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { fmtDuration, summarize } from "@/lib/event-format";
import { fmtUsd } from "@/lib/cost";
import { cn } from "@/lib/utils";
import type { AgentEvent } from "../../types";
import type { RunIntegrity, RunSummary } from "@/lib/run";

/** integrity state → the pre-attentive glyph that carries it (DESIGN §2). */
export function integrityGlyph(integrity: RunIntegrity): GlyphState {
  if (integrity.state === "tampered") return "tampered";
  if (integrity.state === "intact") return "verified";
  return "pending";
}

interface RunDetail {
  run: RunSummary;
  events: AgentEvent[];
  verify: {
    valid: boolean;
    brokenAt: number | null;
    count: number;
    byId: Record<string, { valid: boolean; reason?: string }>;
  };
}

/* ── The selected-run detail ─────────────────────────────────────────────── */

export function RunRail({ runId }: { runId: string }) {
  const [detail, setDetail] = useState<RunDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(false);
    setDetail(null);
    fetch(
      `/api/runs/${encodeURIComponent(runId)}?account_id=${encodeURIComponent(ACCOUNT)}`,
      { cache: "no-store" },
    )
      .then((r) => (r.ok ? (r.json() as Promise<RunDetail>) : Promise.reject()))
      .then((d) => alive && setDetail(d))
      .catch(() => alive && setError(true))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [runId]);

  if (loading) {
    return (
      <RailFrame title="Run">
        <div className="flex flex-1 items-center justify-center gap-2 p-4 text-[12.5px] text-muted">
          <CircleNotch size={14} className="animate-spin" /> Loading chain…
        </div>
      </RailFrame>
    );
  }

  if (error || !detail) {
    return (
      <RailFrame title="Run">
        <p className="p-4 text-[12.5px] text-muted">This run could not be loaded.</p>
      </RailFrame>
    );
  }

  const { run, events, verify } = detail;
  const integrity = run.integrity;

  return (
    <RailFrame title="Run">
      {/* Header: who + what + the integrity verdict, the loudest thing in the rail. */}
      <div className="flex flex-col gap-2 px-4 py-3.5">
        <div className="flex items-center gap-2">
          <StatusGlyph state={integrityGlyph(run.integrity)} />
          <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground">
            {run.agent_id}
          </span>
        </div>
        {run.intent && (
          <p className="text-[12.5px] leading-relaxed text-muted">{run.intent}</p>
        )}
        {integrity.state === "tampered" ? (
          <p className="flex items-center gap-1.5 text-[12.5px] font-medium text-tampered">
            <ShieldWarning size={14} weight="fill" />
            Chain broke at step {integrity.step}
            <InfoHint term="tampered" className="text-tampered/70" />
          </p>
        ) : integrity.state === "intact" ? (
          <p className="flex items-center gap-1.5 text-[12.5px] text-secondary">
            Chain intact · {integrity.total} step{integrity.total === 1 ? "" : "s"} verified
            <InfoHint term="hash chain" />
          </p>
        ) : (
          <p className="text-[12.5px] text-muted">Verifying chain…</p>
        )}
      </div>

      {/* The event timeline — the hash chain made visible. One red node in a column
          of calm grey is the whole point: the break reads pre-attentively. */}
      <div className="border-t border-border px-4 py-3">
        <h3 className="mb-2 text-[12px] text-muted">Timeline</h3>
        <ol className="flex flex-col">
          {events.map((e, i) => {
            const last = i === events.length - 1;
            const valid = verify.byId[e.id]?.valid;
            const broken = valid === false;
            const reason = verify.byId[e.id]?.reason;
            return (
              <li key={e.id} className="flex gap-2.5">
                {/* Connector spine + node; only the broken node carries the danger token. */}
                <div className="flex flex-col items-center pt-1">
                  <span
                    className={cn(
                      "h-1.5 w-1.5 shrink-0 rounded-full",
                      broken ? "bg-tampered" : valid ? "bg-verified" : "bg-border-strong",
                    )}
                  />
                  {!last && <span className="w-px flex-1 bg-border" />}
                </div>
                <div className={cn("min-w-0 flex-1", last ? "pb-0" : "pb-3")}>
                  <div className="flex items-baseline gap-2">
                    <span className="shrink-0 text-[11px] tabular-nums text-faint">{i + 1}</span>
                    <span
                      className={cn(
                        "min-w-0 flex-1 truncate text-[12.5px]",
                        broken ? "font-medium text-tampered" : "text-secondary",
                      )}
                    >
                      {summarize(e)}
                    </span>
                  </div>
                  {broken && (
                    <p className="mt-0.5 text-[11px] text-tampered/80 [overflow-wrap:anywhere]">
                      chain broke here{reason ? ` · ${reason}` : ""}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </div>

      {/* Quiet supporting facts — present but suppressed (DESIGN §3). */}
      <dl className="flex flex-col gap-2.5 border-t border-border px-4 py-3.5">
        <Fact label="Steps" value={`${run.action_count}`} />
        <Fact label="Duration" value={fmtDuration(run.started_at, run.ended_at)} />
        <Fact label="Cost" value={fmtUsd(run.cost_usd)} />
        <Fact label="Agent" value={run.agent_id} />
      </dl>

      {/* The one affordance into the deep dive (Graph / Replay / Reverse / Evidence
          live there, with the room they need). */}
      <div className="mt-auto border-t border-border p-4">
        <Button asChild variant="neutral" size="sm" className="w-full">
          <Link href={`/console/monitor/runs/${encodeURIComponent(run.id)}`}>
            Open run <ArrowRight size={14} weight="bold" />
          </Link>
        </Button>
      </div>
    </RailFrame>
  );
}

/* ── The idle run-set summary ────────────────────────────────────────────── */

export interface RunsSummary {
  count: number;
  tampered: number;
  agents: number;
  /** The agent_id when the set has exactly one (said once here, not on the rows). */
  agentName: string | null;
  oldestAge: string | null;
}

export function RunsIdleRail({ summary }: { summary: RunsSummary }) {
  const clean = summary.tampered === 0;
  return (
    <RailFrame title="Runs">
      <div className="flex flex-col gap-6 p-4">
        <dl className="flex flex-col gap-2.5">
          <Fact label="Runs" value={`${summary.count}`} />
          <Fact
            label={
              <span className="flex items-center gap-1">
                Tampered <InfoHint term="tampered" />
              </span>
            }
            value={`${summary.tampered}`}
            valueClassName={summary.tampered > 0 ? "font-medium text-tampered" : "text-faint"}
          />
          <Fact
            label={summary.agents === 1 ? "Agent" : "Agents"}
            value={summary.agentName ?? `${summary.agents}`}
          />
          {summary.oldestAge && <Fact label="Oldest" value={`${summary.oldestAge} ago`} />}
        </dl>

        <p className="text-[12.5px] leading-relaxed text-secondary">
          {clean
            ? "Every chain is intact."
            : `${summary.tampered} run${summary.tampered === 1 ? "" : "s"} broke its chain. Select it to see where.`}
        </p>

        <p className="text-[12px] leading-relaxed text-muted">
          Select a run to inspect its chain.
        </p>
      </div>
    </RailFrame>
  );
}

/* ── Shared rail chrome ──────────────────────────────────────────────────── */

/** A 12px-tall title strip matching the toolbar, so the rail aligns with the
 *  content canvas across the hairline (same as the Approvals rail). */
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

/** One label→value line — the rail's repeating summary grammar. */
function Fact({
  label,
  value,
  valueClassName,
}: {
  label: React.ReactNode;
  value: string;
  valueClassName?: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-[12.5px] text-muted">{label}</dt>
      <dd className={cn("min-w-0 truncate text-[13px] tabular-nums text-foreground", valueClassName)}>
        {value}
      </dd>
    </div>
  );
}

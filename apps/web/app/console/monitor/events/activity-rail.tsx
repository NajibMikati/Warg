"use client";

/*
 * ACTIVITY ▸ rail — the event detail as a PEEK (mirrors the Runs rail).
 *
 * Selecting an event opens it here in the frame's locked 280px ConsoleRail. The
 * rail states what happened in plain English, who/what did it (System for the
 * __governance__ actor), when, its status, and the key machine facts (hash chain
 * in mono). Heavy/width-hungry forensics (reverse/undo, full evidence, open the
 * governing rule) are NOT duplicated here — they live on the run's deep-dive page,
 * reached via one quiet "Open run →" affordance.
 *
 * Idle (nothing selected): a quiet activity summary (events on page · tampered ·
 * agents · range) + "Select an event to inspect it." — the Runs idle pattern.
 */

import Link from "next/link";
import { toast } from "sonner";
import { ArrowRight, Copy, ShieldWarning } from "@phosphor-icons/react";
import { StatusGlyph, type GlyphState } from "@/components/console/status-glyph";
import { InfoHint } from "@/components/console/info-hint";
import { Button } from "@/components/ui/button";
import { GOV_AGENT } from "@/lib/trust";
import { fmtTime, describeEvent } from "@/lib/event-format";
import { eventCost, fmtUsd, fmtTokens } from "@/lib/cost";
import { cn } from "@/lib/utils";
import type { AgentEvent } from "../../types";

/** The __governance__ pseudo-agent is a non-human actor — never show it raw. */
export function actorLabel(agentId: string): string {
  return agentId === GOV_AGENT ? "System" : agentId;
}

/** integrity verdict → the pre-attentive glyph (DESIGN §2). Red is rationed to
 *  the integrity break; status (blocked/failed) rides as a quiet prop, not color. */
export function eventGlyph(valid: boolean | null): GlyphState {
  if (valid === false) return "tampered";
  if (valid === true) return "verified";
  return "pending";
}

/* ── The selected-event detail ───────────────────────────────────────────── */

export function ActivityRail({
  event,
  valid,
  reason,
}: {
  event: AgentEvent;
  valid: boolean | null;
  reason?: string;
}) {
  const cost = eventCost(event);
  const tampered = valid === false;
  // Deep-link to THIS event inside its run's deep-dive (lands on the step, not the
  // run's top). Activity must not duplicate runs, so this single bridge is the one
  // allowed run reference — the forensics (reverse/undo/evidence) live there.
  const runHref = event.session_id
    ? `/console/monitor/runs/${encodeURIComponent(event.session_id)}?event=${encodeURIComponent(event.id)}`
    : null;

  return (
    <RailFrame title="Event">
      {/* Header: the integrity verdict (loudest) + the plain-English narrative. */}
      <div className="flex flex-col gap-2 px-4 py-3.5">
        <div className="flex items-center gap-2">
          <StatusGlyph state={eventGlyph(valid)} />
          <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground">
            {actorLabel(event.agent_id)}
          </span>
        </div>
        <p className="text-[12.5px] leading-relaxed text-muted">{describeEvent(event)}</p>
        {tampered && (
          <p className="flex items-center gap-1.5 text-[12.5px] font-medium text-tampered">
            <ShieldWarning size={14} weight="fill" />
            Integrity failed
            <InfoHint term="tampered" className="text-tampered/70" />
          </p>
        )}
        {tampered && reason && (
          <p className="text-[11px] text-tampered/80 [overflow-wrap:anywhere]">{reason}</p>
        )}
      </div>

      {/* Quiet supporting facts — present but suppressed (DESIGN §3). */}
      <dl className="flex flex-col gap-2.5 border-t border-border px-4 py-3.5">
        <Fact label="When" value={fmtTime(event.timestamp)} mono />
        <Fact label="Actor" value={actorLabel(event.agent_id)} />
        <Fact label="Action" value={event.action_type} mono />
        {event.tool_name && <Fact label="Tool" value={event.tool_name} mono />}
        <Fact label="Status" value={event.status} />
        {cost && <Fact label="Cost" value={`${fmtUsd(cost.costUsd)} · ${fmtTokens(cost.totalTokens)} tok`} />}
      </dl>

      {/* The hash chain made visible — machine values, so mono. The raw receipt
          is one click away (developer-first: no digging through API calls). */}
      <dl className="flex flex-col gap-2 border-t border-border px-4 py-3.5">
        <HashFact label="hash" value={event.hash} />
        <HashFact label="prev_hash" value={event.prev_hash} />
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard.writeText(JSON.stringify(event, null, 2)).then(() => {
              toast("Copied", { description: "The full event record, as JSON." });
            });
          }}
          className="ui-tap mt-1 inline-flex w-fit items-center gap-1.5 rounded-control text-[12px] text-muted outline-none [@media(hover:hover)and(pointer:fine)]:hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          <Copy size={12} /> Copy event JSON
        </button>
      </dl>

      {event.reasoning?.trim() && (
        <div className="border-t border-border px-4 py-3.5">
          <h3 className="mb-1.5 text-[12px] text-muted">Reasoning</h3>
          <p className="text-[12.5px] leading-relaxed text-secondary">{event.reasoning.trim()}</p>
        </div>
      )}

      {/* The one bridge into the deep dive — lands on THIS step in its full run,
          where Reverse / Evidence / Graph have the room they need. */}
      {runHref && (
        <div className="mt-auto flex flex-col gap-1.5 border-t border-border p-4">
          <Button asChild variant="neutral" size="sm" className="w-full">
            <Link href={runHref}>
              Open in run <ArrowRight size={14} weight="bold" />
            </Link>
          </Button>
          <p className="text-[11px] leading-relaxed text-faint">
            See this step in its full chain, with replay, evidence, and reverse.
          </p>
        </div>
      )}
    </RailFrame>
  );
}

/* ── The idle activity summary ───────────────────────────────────────────── */

export interface ActivitySummary {
  /** Events visible on the current page. */
  shown: number;
  /** Grand total across the account scope (null while loading). */
  total: number | null;
  /** Integrity recompute over the page. */
  checked: number;
  tampered: number;
  agents: number;
  rangeLabel: string;
}

export function ActivityIdleRail({ summary }: { summary: ActivitySummary }) {
  return (
    <RailFrame title="Activity">
      <div className="flex flex-col gap-6 p-4">
        {/* Integrity health — the core warg signal, the one rationed-red figure. */}
        <div>
          {summary.checked === 0 ? (
            <p className="text-[12.5px] text-muted">Verifying the chain…</p>
          ) : summary.tampered > 0 ? (
            <p className="flex items-center gap-1.5 text-[13px] font-medium text-tampered">
              <ShieldWarning size={14} weight="fill" />
              {summary.tampered} of {summary.checked} failed verification
              <InfoHint term="tampered" className="text-tampered/70" />
            </p>
          ) : (
            <p className="flex items-center gap-1.5 text-[13px] text-secondary">
              All {summary.checked} checked event{summary.checked === 1 ? "" : "s"} verified
              <InfoHint term="hash chain" />
            </p>
          )}
        </div>

        {/* The shape of the EVENT stream (never runs). */}
        <dl className="flex flex-col gap-2.5">
          <Fact
            label="Events"
            value={
              summary.total != null && summary.total !== summary.shown
                ? `${summary.shown} of ${summary.total}`
                : `${summary.shown}`
            }
          />
          <Fact label={summary.agents === 1 ? "Agent" : "Agents"} value={`${summary.agents}`} />
          <Fact label="Span" value={summary.rangeLabel} />
        </dl>

        <p className="text-[12px] leading-relaxed text-muted">Select an event to inspect it.</p>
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
          mono ? "font-mono tabular-nums text-[12px]" : "tabular-nums",
          valueClassName,
        )}
      >
        {value}
      </dd>
    </div>
  );
}

/** A full-width hash line: tiny mono label over the value, wraps (never scrolls). */
function HashFact({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="font-mono text-[11px] text-faint">{label}</span>
      <span className="font-mono text-[11.5px] text-secondary [overflow-wrap:anywhere]">
        {value ?? "—"}
      </span>
    </div>
  );
}

"use client";

/*
 * RUNS ▸ [id] ▸ run detail — page thesis (the deep-dive of ONE run's chain).
 *   JOB:      inspect one run's hash chain end-to-end.
 *   ANSWER:   is it intact + the full step sequence (and WHERE it broke if it did).
 *   NEXT:     graph (causal) / replay / reverse the run; open a step for its evidence.
 *   SUPPRESS: raw machine detail (hashes, JSON, decision trace) until a step is opened.
 *
 * Integrity is the primary, stated as plain text on the page ground — NO boxed
 * banner. Intact reads calm (green glyph + "Chain intact · N steps verified");
 * tampered reads loud ("Chain broke at step N", the one red thing). The body is the
 * FLOWING step timeline — not boxed cards, not a "Completed/Verified" pill on every
 * row (the StatusGlyph already carries verified; a per-row pill is say-globals-once
 * slop). Each step's full evidence opens in the EvidencePanel sheet (where the
 * width/modal undo actions have room). Composed from the primitives; the heavy
 * actions (Graph / Replay / Reverse) reuse the real machinery from app/console/runs.
 */

import { useEffect, useMemo, useState } from "react";
import { ArrowUUpLeft, Graph as GraphIcon, Play } from "@phosphor-icons/react";
import { StatusGlyph, type GlyphState } from "@/components/console/status-glyph";
import { Button } from "@/components/ui/button";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { describeEvent, fmtClock, fmtDuration } from "@/lib/event-format";
import { runIntegrity, type IntegrityOf, type Run } from "@/lib/run";
import { cn } from "@/lib/utils";
import { CausalGraphView } from "../../../causal-graph";
import { ReplayStepper, ReverseRunDrawer, type RunPlan, type RunPlanStep } from "../../../runs";
import type { AgentEvent } from "../../../types";

/** Per-event verdict → the glyph that carries it. */
function eventGlyph(valid: boolean | null): GlyphState {
  return valid === true ? "verified" : valid === false ? "tampered" : "pending";
}

/** describeEvent narrates "<agent> did X…" — but in a single-run timeline the agent
 *  is constant, so its prefix would be stamped on every row. Strip it (and uppercase
 *  the now-leading verb) so each step says what it DID, not whose it was. */
function stepSummary(e: AgentEvent): string {
  const full = describeEvent(e);
  const prefix = `${e.agent_id} `;
  const body = full.startsWith(prefix) ? full.slice(prefix.length) : full;
  return body.charAt(0).toUpperCase() + body.slice(1);
}

/** Outcome worth naming on a row — completed is the norm, so it's left silent
 *  (no "completed" stamp on every line); only the exceptions speak. */
function notableStatus(status: string): string | null {
  return status === "completed" ? null : status;
}

export function RunDetail({
  run,
  integrityOf,
  intent,
  selectedId,
  onSelectEvent,
  onReversed,
}: {
  run: Run;
  integrityOf: IntegrityOf;
  intent?: string | null;
  selectedId: string | null;
  onSelectEvent: (id: string) => void;
  onReversed?: () => void;
}) {
  const integ = useMemo(() => runIntegrity(run.events, integrityOf), [run, integrityOf]);
  const [reversing, setReversing] = useState(false);
  const [replaying, setReplaying] = useState(false);
  const [showGraph, setShowGraph] = useState(false);

  // Per-step reversibility (for the Replay stepper's badges) from the same run-plan
  // the Reverse drawer uses. Read-only; no new data/semantics.
  const sessionId = run.events[0]?.session_id ?? "";
  const [stepByEvent, setStepByEvent] = useState<Record<string, RunPlanStep>>({});
  useEffect(() => {
    if (!sessionId) return;
    let alive = true;
    fetch(
      `/api/reversibility/run-plan?account_id=${encodeURIComponent(ACCOUNT)}&session_id=${encodeURIComponent(sessionId)}`,
      { cache: "no-store" },
    )
      .then((r) => r.json())
      .then((d: RunPlan) => {
        if (!alive || !Array.isArray(d?.steps)) return;
        const map: Record<string, RunPlanStep> = {};
        for (const s of d.steps) map[s.event_id] = s;
        setStepByEvent(map);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [sessionId, run.events.length]);

  const tampered = integ.state === "tampered";

  return (
    <div className="min-h-0 flex-1 overflow-auto">
      {/* Fills the canvas, content-driven width, left-docked — no narrow column. */}
      <div className="w-full max-w-[1100px] px-8 py-6">
        {/* INTEGRITY HEADER (primary) — plain text on the page ground, no banner box.
            Actions are proper Buttons with room: Graph/Replay neutral, Reverse danger. */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <StatusGlyph
              state={tampered ? "tampered" : integ.state === "intact" ? "verified" : "pending"}
              size={20}
              tooltip={false}
            />
            <div className="min-w-0">
              <h1
                className={cn(
                  "text-[15px] font-semibold",
                  tampered ? "text-tampered" : "text-foreground",
                )}
              >
                {integ.state === "intact" && "Chain intact"}
                {tampered && `Chain broke at step ${integ.step}`}
                {integ.state === "verifying" && "Verifying chain…"}
              </h1>
              <p className="mt-0.5 text-[12.5px] tabular-nums text-muted">
                {integ.state === "intact" &&
                  `${integ.total} step${integ.total === 1 ? "" : "s"} verified · `}
                {run.agent_id} · {fmtDuration(run.started_at, run.ended_at)} · {run.events.length}{" "}
                event{run.events.length === 1 ? "" : "s"}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              variant="neutral"
              size="sm"
              onClick={() => setShowGraph((v) => !v)}
              aria-pressed={showGraph}
              className={cn(showGraph && "border-accent/40 bg-accent/[0.06]")}
            >
              <GraphIcon size={14} weight="bold" /> Graph
            </Button>
            <Button variant="neutral" size="sm" onClick={() => setReplaying(true)}>
              <Play size={14} weight="fill" /> Replay
            </Button>
            <Button variant="danger" size="sm" onClick={() => setReversing(true)}>
              <ArrowUUpLeft size={14} weight="bold" /> Reverse run
            </Button>
          </div>
        </div>

        {intent && (
          <p className="mt-3 max-w-prose text-[13px] leading-relaxed text-secondary">
            <span className="text-faint">Goal:</span> {intent}
          </p>
        )}

        {/* The causal graph is a genuine contained canvas — a hairline border is honest
            here (true container), unlike a card around prose. */}
        {showGraph && sessionId && (
          <section className="mt-5 overflow-hidden rounded-surface border border-border">
            <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
              <span className="text-[12px] font-medium text-foreground">Causal graph</span>
              <span className="text-[11px] text-faint">edges = dependencies</span>
            </div>
            <div className="px-5 py-4">
              <CausalGraphView sessionId={sessionId} />
            </div>
          </section>
        )}

        {/* THE TIMELINE (body) — flowing steps on a connector spine; the StatusGlyph
            node carries each step's integrity (the broken one red at the break point).
            No card per step; the whole-row wash is the affordance; select → Evidence. */}
        <ol className="mt-6">
          {run.events.map((e, i) => {
            const last = i === run.events.length - 1;
            const valid = integrityOf(e);
            const broken = tampered && integ.step === i + 1;
            const active = e.id === selectedId;
            const status = notableStatus(e.status);
            return (
              <li key={e.id} className="flex gap-3">
                <div className="flex flex-col items-center pt-2">
                  <StatusGlyph state={eventGlyph(valid)} dense tooltip={false} />
                  {!last && <span className="my-1 w-px flex-1 bg-border" />}
                </div>
                <button
                  type="button"
                  onClick={() => onSelectEvent(e.id)}
                  aria-current={active}
                  className={cn(
                    "mb-1 flex min-w-0 flex-1 items-center gap-3 rounded-md px-3 py-2 text-left outline-none transition-colors duration-100 ease-out",
                    active
                      ? "bg-accent/[0.08]"
                      : "hover:bg-foreground/[0.04] focus-visible:bg-foreground/[0.04]",
                  )}
                >
                  <span className="w-5 shrink-0 text-[11px] tabular-nums text-faint">{i + 1}</span>
                  <span className="hidden w-[68px] shrink-0 text-[12px] tabular-nums text-faint sm:block">
                    {fmtClock(e.timestamp)}
                  </span>
                  {/* The literal tool token is the one code element → mono. */}
                  <span className="hidden shrink-0 font-mono text-[12px] text-muted md:block">
                    {e.tool_name ?? e.action_type}
                  </span>
                  {/* The human summary → Inter, the flex column that takes the slack. */}
                  <span
                    className={cn(
                      "min-w-0 flex-1 truncate text-[13px]",
                      broken ? "font-medium text-tampered" : "text-secondary",
                    )}
                  >
                    {stepSummary(e)}
                  </span>
                  {broken ? (
                    <span className="shrink-0 text-[11.5px] font-medium text-tampered">
                      chain broke here
                    </span>
                  ) : (
                    status && (
                      <span className="shrink-0 text-[11.5px] text-muted">{status}</span>
                    )
                  )}
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      {reversing && (
        <ReverseRunDrawer run={run} onClose={() => setReversing(false)} onDone={() => onReversed?.()} />
      )}
      {replaying && (
        <ReplayStepper
          run={run}
          integrityOf={integrityOf}
          stepByEvent={stepByEvent}
          onClose={() => setReplaying(false)}
        />
      )}
    </div>
  );
}

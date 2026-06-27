"use client";

/*
 * RUNS ▸ [id] ▸ run detail — page thesis (the deep-dive of ONE run's chain).
 *   JOB:      inspect one run's hash chain end-to-end.
 *   ANSWER:   is it intact + the full step sequence (and WHERE it broke if it did).
 *   NEXT:     graph (causal) / replay / reverse the run; open a step for its evidence.
 *   SUPPRESS: raw machine detail (inputs/outcome/hashes) until a step is opened.
 *
 * Maximize page usage (LAYOUT §6): ONE full-width timeline fills its natural column,
 * left-docked; leftover width is calm space OUTSIDE the column, never a void mid-row.
 * Integrity is the primary, plain text on the page ground — intact reads calm, a
 * tampered run reads loud ("Chain broke at step N", the one red thing). Detail lives
 * IN the canvas: selecting a step EXPANDS its inputs/outcome/causal-link inline (no
 * drawer that strands white); Replay animates the same detail IN PLACE via a floating
 * control bar; the width-hungry Graph and the destructive Reverse open as CENTERED
 * overlays. Composed from the primitives — StatusGlyph, ListRow, PillLabel, Button,
 * Dialog — reusing the real Reverse/Replay/Step machinery from app/console/runs.
 */

import { useEffect, useMemo, useState } from "react";
import {
  ArrowUUpLeft,
  CaretLeft,
  CaretRight,
  Graph as GraphIcon,
  Pause,
  Play,
  X,
} from "@phosphor-icons/react";
import { StatusGlyph, type GlyphState } from "@/components/console/status-glyph";
import { ListRow, ListView } from "@/components/console/list";
import { PillLabel } from "@/components/console/pill";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import type { Reversibility } from "@/components/badges";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { describeEvent, fmtClock, fmtDuration } from "@/lib/event-format";
import { runIntegrity, type IntegrityOf, type Run } from "@/lib/run";
import { cn } from "@/lib/utils";
import { CausalGraphView } from "../../../causal-graph";
import {
  ReverseRunBody,
  StepDetail,
  type RunPlan,
  type RunPlanStep,
} from "../../../runs";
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

/** The reversibility class as a quiet display chip (dot + neutral text) following
 *  the description — Irreversible reads neutral-grey, Compensable quiet, etc. */
const CLASS_LABEL: Record<Reversibility, string> = {
  idempotent: "Idempotent",
  reversible: "Reversible",
  compensable: "Compensable",
  pivot: "Pivot",
  irreversible: "Irreversible",
};
const CLASS_DOT: Record<Reversibility, string> = {
  idempotent: "bg-border-strong",
  reversible: "bg-verified",
  compensable: "bg-accent",
  pivot: "bg-pending",
  irreversible: "bg-muted",
};

export function RunDetail({
  run,
  integrityOf,
  intent,
  selectedId,
  onSelectEvent,
  reasonOf,
  onReversed,
}: {
  run: Run;
  integrityOf: IntegrityOf;
  intent?: string | null;
  selectedId: string | null;
  onSelectEvent: (id: string | null) => void;
  /** Plain-English integrity reason for an event (the break point's "why"). */
  reasonOf?: (e: AgentEvent) => string | undefined;
  onReversed?: () => void;
}) {
  const integ = useMemo(() => runIntegrity(run.events, integrityOf), [run, integrityOf]);
  const [reversing, setReversing] = useState(false);
  const [showGraph, setShowGraph] = useState(false);
  const [replaying, setReplaying] = useState(false);
  const [playing, setPlaying] = useState(false);

  // Per-step reversibility (the trailing class pill) from the run-plan the Reverse
  // overlay uses. Read-only; no new data/semantics.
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
  const events = run.events;
  const total = events.length;
  const currentIndex = Math.max(
    0,
    events.findIndex((e) => e.id === selectedId),
  );
  const atEnd = currentIndex >= total - 1;

  // ── Replay (in place) ─────────────────────────────────────────────────────
  const enterReplay = () => {
    setReplaying(true);
    onSelectEvent(events[0]?.id ?? null);
    setPlaying(true);
  };
  const exitReplay = () => {
    setPlaying(false);
    setReplaying(false);
    onSelectEvent(null);
  };
  const step = (delta: number) => {
    setPlaying(false);
    const next = Math.min(total - 1, Math.max(0, currentIndex + delta));
    onSelectEvent(events[next]?.id ?? null);
  };

  // Auto-advance while playing; stop cleanly at the last step.
  useEffect(() => {
    if (!replaying || !playing) return;
    if (currentIndex >= total - 1) {
      setPlaying(false);
      return;
    }
    const t = setTimeout(() => onSelectEvent(events[currentIndex + 1].id), 1500);
    return () => clearTimeout(t);
  }, [replaying, playing, currentIndex, total, events, onSelectEvent]);

  // Keep the active/selected step in view (replay scroll + return-to-row).
  useEffect(() => {
    if (!selectedId) return;
    document
      .getElementById(`step-${selectedId}`)
      ?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [selectedId]);

  return (
    <div className="min-h-0 flex-1 overflow-auto">
      {/* Fills the canvas, content-driven width, left-docked — leftover whitespace
          sits OUTSIDE this column, never trapped mid-row. */}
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
            <Button variant="neutral" size="sm" onClick={() => setShowGraph(true)}>
              <GraphIcon size={14} weight="bold" /> Graph
            </Button>
            <Button variant="neutral" size="sm" onClick={enterReplay} aria-pressed={replaying}>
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

        {/* THE TIMELINE (body) — ONE full-width list, the console row grammar. Each
            row is LEFT-PACKED: the StatusGlyph (integrity), the step number, the
            plain-English description (the lead), then the quiet trailing cluster
            FOLLOWING it with normal spacing — reversibility class · time · tool token
            (mono) · "chain broke here" on the broken step only. Selecting a row
            EXPANDS its detail inline (full column width); the connector spine behind
            the glyph column continues through the open detail. */}
        <div className="relative mt-6">
          <span
            aria-hidden
            className="pointer-events-none absolute left-4 top-5 bottom-5 w-px bg-border"
          />
          <ListView className="relative">
            {events.map((e, i) => {
              const valid = integrityOf(e);
              const broken = tampered && integ.step === i + 1;
              const active = e.id === selectedId;
              const planStep = stepByEvent[e.id];
              return (
                <div key={e.id}>
                  <ListRow
                    id={`step-${e.id}`}
                    onClick={() => {
                      setPlaying(false);
                      onSelectEvent(active ? null : e.id);
                    }}
                    selected={active}
                    ariaCurrent={active}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <span className="grid w-4 shrink-0 place-items-center">
                        <StatusGlyph state={eventGlyph(valid)} dense tooltip={false} />
                      </span>
                      <span className="w-5 shrink-0 text-[11px] tabular-nums text-faint">
                        {i + 1}
                      </span>
                      {/* The human summary → Inter, the lead. Shrinks/truncates only
                          when the row is genuinely tight; otherwise the cluster sits
                          right after it. */}
                      <span
                        className={cn(
                          "min-w-0 truncate text-[13px]",
                          broken ? "font-medium text-tampered" : "text-secondary",
                        )}
                      >
                        {stepSummary(e)}
                      </span>
                      {planStep && (
                        <PillLabel
                          label={CLASS_LABEL[planStep.classification]}
                          dotClassName={CLASS_DOT[planStep.classification]}
                          className="shrink-0"
                        />
                      )}
                      <span className="shrink-0 font-mono text-[11.5px] tabular-nums text-faint">
                        {fmtClock(e.timestamp)}
                      </span>
                      <span className="shrink-0 font-mono text-[11.5px] text-muted">
                        {e.tool_name ?? e.action_type}
                      </span>
                      {broken && (
                        <span className="shrink-0 text-[12px] font-medium text-tampered">
                          chain broke here
                        </span>
                      )}
                    </div>
                  </ListRow>

                  {/* Inline detail — the dead right space becomes the detail's home.
                      Indented past the glyph column so the spine reads through it. */}
                  {active && (
                    <div className="animate-fade-up py-3 pl-14 pr-2">
                      <StepDetail
                        event={e}
                        valid={valid}
                        step={planStep}
                        prevHash={i > 0 ? events[i - 1].hash : null}
                        broken={broken}
                        reason={reasonOf?.(e)}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </ListView>
        </div>
      </div>

      {/* REPLAY — a quiet floating control bar pinned bottom-center; it drives the
          SAME inline detail (the active step is selected → expanded → scrolled in). */}
      {replaying && (
        <div className="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-control border border-border bg-card px-1.5 py-1.5 shadow-[0_18px_50px_-12px_rgba(0,0,0,0.3)]">
          <button
            type="button"
            onClick={() => step(-1)}
            disabled={currentIndex === 0}
            aria-label="Previous step"
            className="grid h-8 w-8 place-items-center rounded-control text-muted outline-none transition-colors duration-150 hover:bg-foreground/5 hover:text-foreground disabled:opacity-40"
          >
            <CaretLeft size={15} weight="bold" />
          </button>
          <button
            type="button"
            onClick={() => (atEnd ? enterReplay() : setPlaying((p) => !p))}
            aria-label={playing ? "Pause" : "Play"}
            className="inline-flex h-8 w-[88px] items-center justify-center gap-1.5 rounded-control bg-accent text-[12.5px] font-medium text-white outline-none transition-colors duration-150 hover:bg-accent-hover focus-visible:ring-2 focus-visible:ring-accent/50"
          >
            {playing ? (
              <>
                <Pause size={14} weight="fill" /> Pause
              </>
            ) : atEnd ? (
              <>
                <Play size={14} weight="fill" /> Restart
              </>
            ) : (
              <>
                <Play size={14} weight="fill" /> Play
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => step(1)}
            disabled={atEnd}
            aria-label="Next step"
            className="grid h-8 w-8 place-items-center rounded-control text-muted outline-none transition-colors duration-150 hover:bg-foreground/5 hover:text-foreground disabled:opacity-40"
          >
            <CaretRight size={15} weight="bold" />
          </button>
          <span className="px-2 font-mono text-[12px] tabular-nums text-muted">
            step {currentIndex + 1} / {total}
          </span>
          <button
            type="button"
            onClick={exitReplay}
            aria-label="Exit replay"
            className="grid h-8 w-8 place-items-center rounded-control text-muted outline-none transition-colors duration-150 hover:bg-foreground/5 hover:text-foreground"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* GRAPH — the visual dependency graph (nodes + edges), centered overlay at
          canvas width (not a right drawer, not a text imitation in the body). */}
      <Dialog open={showGraph} onOpenChange={setShowGraph}>
        <DialogContent className="flex max-h-[85vh] w-[min(920px,92vw)] max-w-none flex-col overflow-hidden rounded-surface p-0">
          <DialogTitle className="flex shrink-0 items-baseline gap-2 border-b border-border px-5 py-3.5 text-[14px] font-semibold text-foreground">
            Causal graph
            <span className="text-[11px] font-normal text-faint">edges = dependencies</span>
          </DialogTitle>
          <div className="overflow-auto px-5 py-4">
            {sessionId && <CausalGraphView sessionId={sessionId} />}
          </div>
        </DialogContent>
      </Dialog>

      {/* REVERSE — destructive confirm, a CENTERED modal over the canvas (symmetric,
          no stranded edge). Reuses the real reverse machinery, dual-register kept. */}
      <Dialog open={reversing} onOpenChange={(o) => !o && setReversing(false)}>
        <DialogContent
          showClose={false}
          className="flex max-h-[85vh] w-[480px] max-w-[92vw] flex-col overflow-hidden rounded-surface p-0"
        >
          <DialogTitle className="sr-only">Reverse run</DialogTitle>
          <ReverseRunBody
            run={run}
            onClose={() => setReversing(false)}
            onDone={() => onReversed?.()}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}

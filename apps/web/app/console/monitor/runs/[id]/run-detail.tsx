"use client";

/*
 * RUNS ▸ [id] ▸ run detail — the deep-dive of ONE run's chain (Linear issue-view model).
 *   JOB:      understand what the agent actually did, step by step, and whether the
 *             chain is intact.
 *   ANSWER:   a plain-English step timeline (left) + a persistent detail panel (right)
 *             that reads like sentences, not JSON.
 *   NEXT:     replay the run as a narrated playback; open the causal map; reverse it.
 *   SUPPRESS: raw machine detail (hashes, full JSON) behind a quiet toggle.
 *
 * Layout (maximize page usage, LAYOUT §6): the canvas is a TWO-COLUMN surface —
 * a flowing step timeline that fills the left, and a fixed detail column that fills
 * the right (Linear's body + properties panel). Selecting a step fills the right
 * panel; nothing selected → it shows the run overview. No stranded white, no narrow
 * column. Detail leads with describeEvent()/impactLine() (the plain-English layer)
 * so a non-engineer can read it; inputs/outcome are readable facts with raw JSON
 * behind a toggle. Replay drives the SAME right panel as a narrated, sentence-by-
 * sentence playback. Graph + Reverse are centered overlays. Composed from primitives.
 */

import { useEffect, useMemo, useState } from "react";
import {
  ArrowUUpLeft,
  CaretDown,
  CaretLeft,
  CaretRight,
  Check,
  Graph as GraphIcon,
  Pause,
  Play,
  ShieldWarning,
  X,
} from "@phosphor-icons/react";
import { StatusGlyph, type GlyphState } from "@/components/console/status-glyph";
import { ListRow, ListView } from "@/components/console/list";
import { PillLabel } from "@/components/console/pill";
import { DefinedTerm, InfoHint } from "@/components/console/info-hint";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import type { Reversibility } from "@/components/badges";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { describeEvent, fmtClock, fmtDuration, impactLine } from "@/lib/event-format";
import { eventCost, fmtTokens, fmtUsd } from "@/lib/cost";
import { runIntegrity, type IntegrityOf, type Run } from "@/lib/run";
import { cn } from "@/lib/utils";
import { CausalDiagram } from "./causal-diagram";
import { ReverseRunBody, type RunPlan, type RunPlanStep } from "../../../runs";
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
  // The timeline row wants a short lead, not the whole sentence — cut at the first
  // sentence boundary so the trailing cluster sits right after it.
  const firstStop = body.indexOf(". ");
  const lead = firstStop > 0 ? body.slice(0, firstStop) : body;
  return lead.charAt(0).toUpperCase() + lead.slice(1);
}

/** Compact gap between two steps — the trace-latency read ("+45s", "+2m").
 *  Sub-second gaps return null: at that scale the gap is noise, not signal. */
function stepGap(prevIso: string, iso: string): string | null {
  const ms = new Date(iso).getTime() - new Date(prevIso).getTime();
  if (!Number.isFinite(ms) || ms < 1000) return null;
  const s = Math.round(ms / 1000);
  if (s < 60) return `+${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `+${m}m${s % 60 ? ` ${s % 60}s` : ""}`;
  const h = Math.floor(m / 60);
  return `+${h}h${m % 60 ? ` ${m % 60}m` : ""}`;
}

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

  // Per-step reversibility (the trailing class pill + the overview mix) from the
  // run-plan the Reverse overlay uses. Read-only; no new data/semantics.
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
  const selectedEvent = events.find((e) => e.id === selectedId) ?? null;
  const atEnd = currentIndex >= total - 1;

  // ── Replay (in place, narrated in the right panel) ────────────────────────
  const enterReplay = () => {
    setReplaying(true);
    onSelectEvent(events[0]?.id ?? null);
    setPlaying(true);
  };
  const exitReplay = () => {
    setPlaying(false);
    setReplaying(false);
  };
  const step = (delta: number) => {
    setPlaying(false);
    const next = Math.min(total - 1, Math.max(0, currentIndex + delta));
    onSelectEvent(events[next]?.id ?? null);
  };

  // Auto-advance while playing; ~2.2s a step so the narration is readable.
  useEffect(() => {
    if (!replaying || !playing) return;
    if (currentIndex >= total - 1) {
      setPlaying(false);
      return;
    }
    const t = setTimeout(() => onSelectEvent(events[currentIndex + 1].id), 2200);
    return () => clearTimeout(t);
  }, [replaying, playing, currentIndex, total, events, onSelectEvent]);

  // Keep the active/selected step in view in the timeline (replay scroll + return).
  useEffect(() => {
    if (!selectedId) return;
    document
      .getElementById(`step-${selectedId}`)
      ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selectedId]);

  // Keyboard stepping (the Linear issue-nav gesture): ↓/j next, ↑/k previous,
  // Esc clears. Skipped while typing in an input or when a dialog is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (reversing || showGraph) return;
      if (e.key === "ArrowDown" || e.key === "j") {
        e.preventDefault();
        setPlaying(false);
        const next = selectedId ? Math.min(total - 1, currentIndex + 1) : 0;
        onSelectEvent(events[next]?.id ?? null);
      } else if (e.key === "ArrowUp" || e.key === "k") {
        e.preventDefault();
        setPlaying(false);
        const prev = selectedId ? Math.max(0, currentIndex - 1) : total - 1;
        onSelectEvent(events[prev]?.id ?? null);
      } else if (e.key === "Escape" && selectedId && !replaying) {
        onSelectEvent(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId, currentIndex, total, events, onSelectEvent, reversing, showGraph, replaying]);

  return (
    <div className="flex min-h-0 flex-1 min-w-0 overflow-hidden">
      {/* ── LEFT: integrity header + the step timeline (fills, scrolls) ────── */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* INTEGRITY HEADER (primary): plain text on the page ground, no banner. */}
        <div className="shrink-0 px-6 pb-4 pt-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex min-w-0 items-start gap-3">
              <StatusGlyph
                state={tampered ? "tampered" : integ.state === "intact" ? "verified" : "pending"}
                size={20}
                tooltip={false}
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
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
                  <InfoHint term={tampered ? "tampered" : "hash chain"} />
                </div>
                <p className="mt-0.5 text-[12.5px] tabular-nums text-muted">
                  {integ.state === "intact" &&
                    `${integ.total} step${integ.total === 1 ? "" : "s"} verified · `}
                  {run.agent_id} · {fmtDuration(run.started_at, run.ended_at)} · {total} step
                  {total === 1 ? "" : "s"}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Button variant="neutral" size="sm" onClick={() => setShowGraph(true)}>
                <GraphIcon size={14} weight="bold" /> Graph
              </Button>
              <Button
                variant={replaying ? "primary" : "neutral"}
                size="sm"
                onClick={() => (replaying ? exitReplay() : enterReplay())}
                aria-pressed={replaying}
              >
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
        </div>

        {/* THE TIMELINE: ONE flowing list on a connector spine. The row fills the
            width: glyph · step n · plain-English lead (flex) · right metadata cluster. */}
        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-6 pb-8">
          <div className="relative">
            <span
              aria-hidden
              className="pointer-events-none absolute bottom-5 left-4 top-5 w-px bg-border"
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
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <span className="grid w-4 shrink-0 place-items-center">
                          <StatusGlyph state={eventGlyph(valid)} dense tooltip={false} />
                        </span>
                        <span className="w-5 shrink-0 text-[11px] tabular-nums text-faint">
                          {i + 1}
                        </span>
                        <span
                          className={cn(
                            "min-w-0 flex-1 truncate text-[13px]",
                            broken ? "font-medium text-tampered" : "text-secondary",
                          )}
                        >
                          {stepSummary(e)}
                        </span>
                        {/* Right metadata cluster: fills the row to the edge (Linear). */}
                        <div className="flex shrink-0 items-center gap-3 pl-2">
                          {broken && (
                            <span className="text-[12px] font-medium text-tampered">
                              chain broke here
                            </span>
                          )}
                          {planStep && (
                            <PillLabel
                              label={CLASS_LABEL[planStep.classification]}
                              dotClassName={CLASS_DOT[planStep.classification]}
                            />
                          )}
                          <span className="max-w-[160px] truncate font-mono text-[11.5px] text-muted">
                            {e.tool_name ?? e.action_type}
                          </span>
                          {eventCost(e) && (
                            <span className="w-14 text-right font-mono text-[11.5px] tabular-nums text-faint">
                              {fmtUsd(eventCost(e)!.costUsd)}
                            </span>
                          )}
                          {/* The trace read: the GAP since the previous step (where
                              the run actually spent its time), then the clock. */}
                          <span className="w-12 text-right font-mono text-[11px] tabular-nums text-faint">
                            {i > 0 ? stepGap(events[i - 1].timestamp, e.timestamp) : null}
                          </span>
                          <span className="w-16 text-right font-mono text-[11.5px] tabular-nums text-faint">
                            {fmtClock(e.timestamp)}
                          </span>
                        </div>
                      </div>
                    </ListRow>

                    {/* Below the lg breakpoint there is no right panel, so the
                        detail expands inline under the active row instead. */}
                    {active && (
                      <div className="animate-fade-up py-3 pl-14 pr-2 lg:hidden">
                        <StepPanel
                          event={e}
                          index={i}
                          total={total}
                          valid={valid}
                          step={planStep}
                          prevHash={i > 0 ? events[i - 1].hash : null}
                          broken={broken}
                          reason={reasonOf?.(e)}
                          onClose={() => onSelectEvent(null)}
                          embedded
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </ListView>
          </div>
        </div>
      </div>

      {/* ── RIGHT: the persistent detail column (lg+). NOT a bolted-on tier: no
            hard divider, just a soft zone wash so it reads as part of ONE page. ── */}
      <aside className="hidden w-[400px] shrink-0 flex-col bg-surface lg:flex">
        {replaying && (
          <div className="h-0.5 shrink-0 bg-border">
            <div
              className="h-full bg-accent transition-[width] duration-300 ease-out"
              style={{ width: `${total > 1 ? (currentIndex / (total - 1)) * 100 : 100}%` }}
            />
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-auto">
          {selectedEvent ? (
            <StepPanel
              event={selectedEvent}
              index={currentIndex}
              total={total}
              valid={integrityOf(selectedEvent)}
              step={stepByEvent[selectedEvent.id]}
              prevHash={currentIndex > 0 ? events[currentIndex - 1].hash : null}
              broken={tampered && integ.step === currentIndex + 1}
              reason={reasonOf?.(selectedEvent)}
              onClose={() => onSelectEvent(null)}
            />
          ) : (
            <RunOverview
              run={run}
              integ={integ}
              intent={intent}
              steps={stepByEvent}
              onReplay={enterReplay}
            />
          )}
        </div>
      </aside>

      {/* REPLAY — a quiet floating control bar; it drives the SAME right panel
          (the active step is selected → narrated → scrolled into view). */}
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
            className="inline-flex h-8 w-[92px] items-center justify-center gap-1.5 rounded-control bg-accent text-[12.5px] font-medium text-white outline-none transition-colors duration-150 hover:bg-accent-hover focus-visible:ring-2 focus-visible:ring-accent/50"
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

      {/* GRAPH — the legible causal map, centered overlay at canvas width. */}
      <Dialog open={showGraph} onOpenChange={setShowGraph}>
        <DialogContent className="flex max-h-[85vh] w-[min(720px,92vw)] max-w-none flex-col overflow-hidden rounded-surface p-0">
          <DialogTitle className="flex shrink-0 items-baseline gap-2 border-b border-border px-5 py-3.5 text-[14px] font-semibold text-foreground">
            How this run fits together
            <span className="text-[11px] font-normal text-faint">causal map</span>
          </DialogTitle>
          <div className="overflow-auto px-5 py-5">
            {sessionId && <CausalDiagram sessionId={sessionId} />}
          </div>
        </DialogContent>
      </Dialog>

      {/* REVERSE — destructive confirm, centered modal. Reuses the real machinery. */}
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

/* ── The step detail panel — reads like sentences, not JSON ──────────────────
 * Leads with the plain-English narration (describeEvent) + the business impact
 * (impactLine), then the verdict, reasoning, the quiet facts, and the data the
 * step received / returned as readable rows (raw JSON behind a toggle). Used as
 * the persistent right column (lg+) and inline under a row (<lg, `embedded`). */
function StepPanel({
  event,
  index,
  total,
  valid,
  step,
  prevHash,
  broken,
  reason,
  onClose,
  embedded,
}: {
  event: AgentEvent;
  index: number;
  total: number;
  valid: boolean | null;
  step?: RunPlanStep;
  prevHash?: string | null;
  broken?: boolean;
  reason?: string;
  onClose: () => void;
  embedded?: boolean;
}) {
  const cost = eventCost(event);
  const impact = impactLine(event);
  const verdictText = valid === null ? "Verifying…" : valid ? "Verified" : "Tampered";

  return (
    <div className={cn(embedded && "rounded-surface border border-border bg-card")}>
      {/* Panel header — which step, and a way to clear it. */}
      <div
        className={cn(
          "flex items-center gap-2 border-b border-border px-4 py-3",
          !embedded && "sticky top-0 z-10 bg-surface",
        )}
      >
        <span className="text-[12px] font-medium tabular-nums text-muted">
          Step {index + 1} <span className="text-faint">/ {total}</span>
        </span>
        <code className="rounded-control bg-foreground/[0.06] px-1.5 py-0.5 font-mono text-[11.5px] font-medium text-foreground">
          {event.tool_name ?? event.action_type}
        </code>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close step"
          className="ml-auto grid h-6 w-6 place-items-center rounded-control text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          <X size={14} />
        </button>
      </div>

      <div className="flex flex-col gap-4 px-4 py-4">
        {/* The story — what the agent did, in plain English. */}
        <p className="text-[13px] leading-relaxed text-secondary">{describeEvent(event)}</p>

        {/* Business impact — the salient quantity, surfaced loud. */}
        {impact && (
          <p className="font-mono text-[13.5px] tabular-nums text-foreground">{impact}</p>
        )}

        {/* Verdict — a slim integrity line, not a hero chip. */}
        <div
          className={cn(
            "flex items-start gap-2 rounded-control border px-2.5 py-2 text-[12.5px]",
            valid === null && "border-border bg-foreground/[0.03] text-muted",
            valid === true && "border-verified/30 bg-verified/[0.07] text-verified",
            valid === false && "border-tampered/40 bg-tampered/[0.07] text-tampered",
          )}
        >
          <span className="mt-px grid h-4 w-4 shrink-0 place-items-center">
            {valid === false ? (
              <ShieldWarning size={14} weight="fill" />
            ) : valid ? (
              <Check size={14} weight="bold" />
            ) : (
              "…"
            )}
          </span>
          <span className="shrink-0 font-medium">{verdictText}</span>
          {broken && (
            <span className="min-w-0 text-tampered/90 [overflow-wrap:anywhere]">
              · {reason ?? "the hash chain breaks at this step"}
            </span>
          )}
        </div>

        {/* Model / tool reasoning — given room when present. */}
        {event.reasoning && event.reasoning.trim() && (
          <Section title={event.action_type === "llm_completion" ? "Model reasoning" : "Reasoning"}>
            <p className="text-[12.5px] leading-relaxed text-secondary [overflow-wrap:anywhere]">
              {event.reasoning.trim()}
            </p>
          </Section>
        )}

        {/* Quiet facts. */}
        <div className="grid grid-cols-2 gap-x-4 gap-y-2">
          <Fact label="Status" value={event.status} />
          {step && (
            <Fact
              label="Reversibility"
              value={
                <DefinedTerm term={step.classification}>
                  {CLASS_LABEL[step.classification]}
                </DefinedTerm>
              }
            />
          )}
          <Fact label="Time" value={fmtClock(event.timestamp)} mono />
          {cost && (
            <Fact label="Cost" value={`${fmtUsd(cost.costUsd)} · ${fmtTokens(cost.totalTokens)} tok`} mono />
          )}
        </div>

        {/* What the step received / returned — readable rows, raw JSON on demand. */}
        <DataBlock title="Received" value={event.inputs} />
        <DataBlock title="Returned" value={event.outcome} />

        {/* Causal link — the hash chain, quiet at the foot. */}
        <Section title="Causal link">
          <div
            className={cn(
              "flex items-center gap-2 font-mono text-[11.5px]",
              broken ? "text-tampered" : "text-muted",
            )}
          >
            <span className="truncate">{prevHash ? prevHash.slice(0, 12) : "genesis"}</span>
            <CaretRight size={12} weight="bold" className="shrink-0 text-faint" />
            <span className={cn("truncate", broken ? "text-tampered" : "text-foreground")}>
              {(event.hash ?? "pending").slice(0, 12)}
            </span>
          </div>
        </Section>
      </div>
    </div>
  );
}

/* ── The idle right panel — a run overview when nothing is selected ────────── */
function RunOverview({
  run,
  integ,
  intent,
  steps,
  onReplay,
}: {
  run: Run;
  integ: ReturnType<typeof runIntegrity>;
  intent?: string | null;
  steps: Record<string, RunPlanStep>;
  onReplay: () => void;
}) {
  const total = run.events.length;
  const tampered = integ.state === "tampered";
  const cost = run.events.reduce((sum, e) => sum + (eventCost(e)?.costUsd ?? 0), 0);

  // Where the run spent its time: the largest inter-step gap. A run that took
  // 8 minutes because of ONE long wait reads differently from a steady grind.
  const slowest = useMemo(() => {
    let best: { index: number; label: string; ms: number } | null = null;
    for (let i = 1; i < run.events.length; i++) {
      const ms =
        new Date(run.events[i].timestamp).getTime() -
        new Date(run.events[i - 1].timestamp).getTime();
      if (ms >= 5000 && (!best || ms > best.ms)) {
        const label = stepGap(run.events[i - 1].timestamp, run.events[i].timestamp);
        if (label) best = { index: i + 1, label: label.slice(1), ms };
      }
    }
    return best;
  }, [run.events]);

  // Reversibility mix over the loaded plan (quiet, only what's present).
  const mix = useMemo(() => {
    const counts = new Map<Reversibility, number>();
    for (const e of run.events) {
      const c = steps[e.id]?.classification;
      if (c) counts.set(c, (counts.get(c) ?? 0) + 1);
    }
    return [...counts.entries()];
  }, [run.events, steps]);

  return (
    <div className="flex flex-col gap-5 px-4 py-5">
      <div>
        <h2 className="text-[13px] font-semibold text-foreground">Run overview</h2>
        {intent && (
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-secondary">
            <span className="text-faint">Goal:</span> {intent}
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
        <Fact label="Steps" value={String(total)} />
        <Fact label="Duration" value={fmtDuration(run.started_at, run.ended_at)} />
        <Fact label="Cost" value={fmtUsd(cost)} mono />
        <Fact label="Agent" value={run.agent_id} />
        {slowest && (
          <div className="col-span-2">
            <Fact
              label="Longest wait"
              value={`${slowest.label} · before step ${slowest.index}`}
              mono
            />
          </div>
        )}
      </div>

      {mix.length > 0 && (
        <Section title="Reversibility">
          <div className="flex flex-col gap-1.5">
            {mix.map(([c, n]) => (
              <div key={c} className="flex items-center gap-2 text-[12.5px]">
                <span className={cn("h-2 w-2 shrink-0 rounded-full", CLASS_DOT[c])} />
                <DefinedTerm term={c} className="text-secondary">
                  {CLASS_LABEL[c]}
                </DefinedTerm>
                <span className="ml-auto tabular-nums text-muted">{n}</span>
              </div>
            ))}
          </div>
        </Section>
      )}

      <p className="text-[12.5px] leading-relaxed text-muted">
        {tampered
          ? `This run's chain broke at step ${integ.step}. Select that step to see how.`
          : "Select a step to inspect what the agent did, or play the run back from the top."}
      </p>

      <Button variant="neutral" size="sm" onClick={onReplay} className="self-start">
        <Play size={14} weight="fill" /> Replay run
      </Button>
    </div>
  );
}

/* ── small building blocks ──────────────────────────────────────────────── */

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h4 className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-faint">{title}</h4>
      {children}
    </div>
  );
}

function Fact({
  label,
  value,
  mono,
}: {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="min-w-0">
      <div className="text-[11px] text-faint">{label}</div>
      <div className={cn("truncate text-[12.5px] text-secondary", mono && "font-mono tabular-nums")}>
        {value}
      </div>
    </div>
  );
}

const SKIP_KEYS = new Set(["account_id", "session_id", "agent_id", "idempotency_key"]);

/** Render a step's inputs/outcome as readable key→value rows; complex values fall
 *  back to a compact marker, and the full object is available behind "Show raw". */
function DataBlock({ title, value }: { title: string; value: unknown }) {
  const [raw, setRaw] = useState(false);
  const entries = useMemo(() => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return [];
    return Object.entries(value as Record<string, unknown>).filter(([k]) => !SKIP_KEYS.has(k));
  }, [value]);

  const isEmpty =
    value === null ||
    value === undefined ||
    (typeof value === "object" && !Array.isArray(value) && entries.length === 0);
  if (isEmpty) return null;

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <h4 className="text-[11px] font-medium uppercase tracking-wide text-faint">{title}</h4>
        <button
          type="button"
          onClick={() => setRaw((v) => !v)}
          className="flex items-center gap-1 rounded-control px-1 text-[10.5px] text-muted outline-none transition-colors duration-150 hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          {raw ? "Hide raw" : "Show raw"}
          <CaretDown size={10} weight="bold" className={cn("transition-transform", raw && "rotate-180")} />
        </button>
      </div>
      {raw || entries.length === 0 ? (
        <pre className="overflow-x-auto rounded-control border border-border bg-background p-2.5 font-mono text-[11px] leading-relaxed text-foreground">
          {JSON.stringify(value ?? null, null, 2)}
        </pre>
      ) : (
        <dl className="flex flex-col gap-1">
          {entries.map(([k, v]) => (
            <div key={k} className="flex items-baseline gap-2 text-[12px]">
              <dt className="shrink-0 text-muted">{k.replace(/[_-]+/g, " ")}</dt>
              <dd className="min-w-0 flex-1 truncate text-right font-mono tabular-nums text-secondary">
                {fmtValue(v)}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

function fmtValue(v: unknown): string {
  if (v === null || v === undefined) return "n/a";
  if (typeof v === "object") return Array.isArray(v) ? `[${v.length} items]` : "{ … }";
  if (typeof v === "boolean") return v ? "yes" : "no";
  return String(v);
}

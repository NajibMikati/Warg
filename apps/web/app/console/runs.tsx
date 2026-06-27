"use client";

/*
 * SESSION / RUN TIMELINE
 *
 * Groups the flat event feed into "runs" — the connected story of one agent
 * execution. Primary grouping is by session_id; if an event is missing a
 * session_id (older data), we fall back to bucketing by agent_id + a time
 * window so nothing breaks.
 *
 * Integrity is NEVER trusted from a flag: it is derived from the per-event
 * verdicts that /api/verify recomputes over the stored hash chain. The run
 * header rolls those verdicts up into "Chain intact — all N verified" or
 * "Tampered at step X".
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CaretLeft,
  CaretRight,
  ShieldCheck,
  ShieldWarning,
  ArrowUUpLeft,
  ArrowSquareOut,
  CircleNotch,
  Warning,
  Play,
  Pause,
  ArrowCounterClockwise,
  Graph as GraphIcon,
  X,
} from "@phosphor-icons/react";
import { StatusBadge, IntegrityBadge, ReversibilityBadge, type Status, type Reversibility } from "@/components/badges";
import { Sheet, SheetContent, SheetClose, SheetTitle } from "@/components/ui/sheet";
import { CONSOLE_ACCOUNT } from "@/lib/account";
import { fmtTime, fmtClock, fmtDuration, summarize, describeEvent } from "@/lib/event-format";
import { eventCost, fmtUsd, fmtTokens } from "@/lib/cost";
import {
  deriveRuns,
  runIntegrity,
  type Run,
  type RunIntegrity,
  type IntegrityOf,
} from "@/lib/run";
import { cn } from "@/lib/utils";
import { CausalGraphView } from "./causal-graph";
import type { AgentEvent } from "./types";

/** Group a flat event feed into runs. Canonical definition lives in lib/run. */
export const buildRuns = deriveRuns;
export type { Run };

export interface RunPlanStep {
  event_id: string;
  action_type: string;
  classification: Reversibility;
  status: string;
  undoable: boolean;
  skip_reason?: string;
  inverse_action: string | null;
  inverse_preview?: string;
  already_reversed: boolean;
}
export interface RunPlan {
  session_id: string;
  pivot_index: number;
  steps: RunPlanStep[];
}

/* ── Runs list ───────────────────────────────────────────────────── */

const RUNS_GRID =
  "grid grid-cols-[48px_minmax(150px,1fr)_180px_90px_110px_minmax(230px,1.4fr)]";
const RUNS_COLS = ["agent_id", "started", "events", "duration", "verified"];

export function RunsList({
  runs,
  integrityOf,
  loading,
  onOpen,
  hrefFor,
}: {
  runs: Run[];
  integrityOf: IntegrityOf;
  loading: boolean;
  onOpen: (run: Run) => void;
  /** When set, each row gets a deep link to the run's own page (its URL). */
  hrefFor?: (run: Run) => string;
}) {
  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <div className="min-w-[900px]">
        <div className={cn(RUNS_GRID, "h-9 bg-surface")}>
          <div className="border-b border-r border-border" />
          {RUNS_COLS.map((c) => (
            <div
              key={c}
              className="flex items-center border-b border-r border-border px-3 last:border-r-0"
            >
              <span className="truncate font-mono text-[12px] font-medium text-foreground">
                {c}
              </span>
            </div>
          ))}
        </div>

        {loading && runs.length === 0 ? (
          <div className="px-4 py-10 text-center text-[13px] text-muted">Loading…</div>
        ) : runs.length === 0 ? (
          <div className="px-4 py-16 text-center text-[13px] text-muted">No runs yet.</div>
        ) : (
          runs.map((run, i) => {
            const integ = runIntegrity(run.events, integrityOf);
            return (
              <div
                key={run.key}
                onClick={() => onOpen(run)}
                className={cn(
                  RUNS_GRID,
                  "h-10 cursor-pointer transition-colors duration-100",
                  "[@media(hover:hover)and(pointer:fine)]:hover:bg-foreground/[0.03]",
                )}
              >
                <div className="flex items-center justify-center border-b border-r border-border text-[11px] tabular-nums text-muted">
                  {i + 1}
                </div>
                <div className="flex items-center gap-2 overflow-hidden border-b border-r border-border px-3">
                  <span className="truncate font-mono text-[12.5px]">{run.agent_id}</span>
                  {!run.by_session && (
                    <span className="shrink-0 rounded bg-foreground/[0.06] px-1 py-px text-[9px] uppercase text-muted">
                      grouped
                    </span>
                  )}
                </div>
                <div className="flex items-center overflow-hidden border-b border-r border-border px-3">
                  <span className="truncate font-mono text-[12px] text-muted">
                    {fmtTime(run.started_at)}
                  </span>
                </div>
                <div className="flex items-center border-b border-r border-border px-3 text-[12.5px] tabular-nums">
                  {run.events.length}
                </div>
                <div className="flex items-center border-b border-r border-border px-3 font-mono text-[12px] text-muted">
                  {fmtDuration(run.started_at, run.ended_at)}
                </div>
                <div className="flex items-center gap-2 overflow-hidden border-b border-border px-3">
                  <RunRollup run={run} integ={integ} />
                  {hrefFor ? (
                    <Link
                      href={hrefFor(run)}
                      onClick={(e) => e.stopPropagation()}
                      aria-label="Open run page"
                      className="ml-auto grid h-6 w-6 shrink-0 place-items-center rounded-md text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
                    >
                      <ArrowSquareOut size={14} />
                    </Link>
                  ) : (
                    <CaretRight size={16} className="ml-auto shrink-0 text-muted" />
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

function RunRollup({ run, integ }: { run: Run; integ: RunIntegrity }) {
  const parts: string[] = [`${run.events.length} event${run.events.length === 1 ? "" : "s"}`];
  if (run.blocked) parts.push(`${run.blocked} blocked`);
  if (run.failed) parts.push(`${run.failed} failed`);
  return (
    <span className="flex items-center gap-2 truncate text-[12px] text-muted">
      <span className="truncate">{parts.join(" · ")}</span>
      {integ.state === "intact" && (
        <span className="inline-flex shrink-0 items-center gap-1 font-medium text-verified">
          <ShieldCheck size={14} weight="fill" /> verified
        </span>
      )}
      {integ.state === "tampered" && (
        <span className="inline-flex shrink-0 items-center gap-1 font-medium text-tampered">
          <ShieldWarning size={14} weight="fill" /> tampered
        </span>
      )}
    </span>
  );
}

/* ── Run timeline ────────────────────────────────────────────────── */

export function RunTimeline({
  run,
  integrityOf,
  selectedId,
  onSelectEvent,
  onReversed,
  intent,
}: {
  run: Run;
  integrityOf: IntegrityOf;
  selectedId: string | null;
  onSelectEvent: (id: string) => void;
  /** Called after a run reversal completes, so the parent can reload. */
  onReversed?: () => void;
  /** The session's declared goal; renders a Goal line under the verdict when set. */
  intent?: string | null;
}) {
  const integ = useMemo(() => runIntegrity(run.events, integrityOf), [run, integrityOf]);
  const [reversing, setReversing] = useState(false);
  const [replaying, setReplaying] = useState(false);
  const [showGraph, setShowGraph] = useState(false);

  // Per-step reversibility (classification + whether an Undo can fire) comes
  // from the same run-plan the Reverse-run drawer uses — so the timeline can
  // badge each step and offer an inline Undo for the undoable ones.
  const sessionId = run.events[0]?.session_id ?? "";
  const [stepByEvent, setStepByEvent] = useState<Record<string, RunPlanStep>>({});
  useEffect(() => {
    if (!sessionId) return;
    let alive = true;
    fetch(
      `/api/reversibility/run-plan?account_id=${encodeURIComponent(CONSOLE_ACCOUNT)}&session_id=${encodeURIComponent(sessionId)}`,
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

  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <div className="mx-auto max-w-3xl px-6 py-6">
        {/* Run-level integrity — the "see the forest" verdict */}
        <div
          className={cn(
            "flex items-center gap-3 rounded-lg border p-4",
            integ.state === "intact" && "border-verified/30 bg-verified/[0.08] text-verified",
            integ.state === "tampered" && "border-tampered/40 bg-tampered/10 text-tampered",
            integ.state === "verifying" && "border-border bg-foreground/[0.03] text-muted",
          )}
        >
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-foreground/[0.06]">
            {integ.state === "tampered" ? (
              <ShieldWarning size={20} weight="fill" />
            ) : (
              <ShieldCheck size={20} weight="fill" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-semibold">
              {integ.state === "intact" && `Chain intact. All ${integ.total} events verified`}
              {integ.state === "tampered" && `Tampered at step ${integ.step}`}
              {integ.state === "verifying" && "Verifying chain…"}
            </div>
            <div className="truncate text-[12px] opacity-80">
              <span className="font-mono">{run.agent_id}</span> · {fmtTime(run.started_at)} ·{" "}
              {fmtDuration(run.started_at, run.ended_at)}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setShowGraph((v) => !v)}
              aria-pressed={showGraph}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-[12.5px] font-medium outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-accent/50",
                showGraph
                  ? "border-accent/40 bg-accent/[0.06] text-foreground"
                  : "border-border-strong bg-card text-foreground hover:bg-foreground/[0.04]",
              )}
            >
              <GraphIcon size={14} weight="bold" />
              Graph
            </button>
            <button
              type="button"
              onClick={() => setReplaying(true)}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border-strong bg-card px-3 text-[12.5px] font-medium text-foreground outline-none transition-colors duration-150 hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-accent/50"
            >
              <Play size={14} weight="fill" />
              Replay
            </button>
            <button
              type="button"
              onClick={() => setReversing(true)}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border-strong bg-card px-3 text-[12.5px] font-medium text-foreground outline-none transition-colors duration-150 hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-accent/50"
            >
              <ArrowUUpLeft size={14} weight="bold" />
              Reverse run
            </button>
          </div>
        </div>

        {intent && (
          <div className="mt-3 flex items-start gap-2 rounded-lg border border-border bg-card px-3.5 py-2.5">
            <span className="mt-px shrink-0 text-[11px] font-semibold uppercase tracking-wider text-faint">
              Goal
            </span>
            <span className="text-[12.5px] leading-relaxed text-secondary">{intent}</span>
          </div>
        )}

        {showGraph && sessionId && (
          <section className="mt-4 overflow-hidden rounded-lg border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border bg-surface px-4 py-2.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-faint">
                Causal graph
              </span>
              <span className="text-[11px] text-muted">edges = dependencies</span>
            </div>
            <div className="px-5 py-4">
              <CausalGraphView sessionId={sessionId} />
            </div>
          </section>
        )}

        {reversing && (
          <ReverseRunDrawer
            run={run}
            onClose={() => setReversing(false)}
            onDone={() => onReversed?.()}
          />
        )}

        {replaying && (
          <ReplayStepper
            run={run}
            integrityOf={integrityOf}
            stepByEvent={stepByEvent}
            onClose={() => setReplaying(false)}
          />
        )}

        {/* Stepped timeline */}
        <div className="mt-5">
          {run.events.map((e, i) => {
            const last = i === run.events.length - 1;
            const valid = integrityOf(e);
            const isTamperStep = integ.state === "tampered" && integ.step === i + 1;
            const active = e.id === selectedId;
            return (
              <div key={e.id} className="flex gap-3">
                {/* Node + connector */}
                <div className="flex flex-col items-center">
                  <span
                    className={cn(
                      "z-10 grid h-7 w-7 shrink-0 place-items-center rounded-full border text-[11px] font-medium tabular-nums",
                      isTamperStep
                        ? "border-tampered/50 bg-tampered/10 text-tampered"
                        : "border-border bg-card text-muted",
                    )}
                  >
                    {i + 1}
                  </span>
                  {!last && <span className="my-1 w-px flex-1 bg-border" />}
                </div>

                {/* Step card */}
                {(() => {
                  const step = stepByEvent[e.id];
                  return (
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => onSelectEvent(e.id)}
                      onKeyDown={(ev) => {
                        if (ev.key === "Enter" || ev.key === " ") {
                          ev.preventDefault();
                          onSelectEvent(e.id);
                        }
                      }}
                      className={cn(
                        "mb-3 flex flex-1 cursor-pointer items-center gap-3 rounded-lg border px-3.5 py-2.5 text-left outline-none transition-[background-color,border-color] duration-150 ease-out focus-visible:ring-2 focus-visible:ring-accent/50",
                        active
                          ? "border-accent/40 bg-accent/[0.06]"
                          : "border-border bg-card [@media(hover:hover)and(pointer:fine)]:hover:border-border-strong [@media(hover:hover)and(pointer:fine)]:hover:bg-foreground/[0.02]",
                      )}
                    >
                      <span className="w-16 shrink-0 font-mono text-[11.5px] text-muted">
                        {fmtClock(e.timestamp)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[12.5px]">{e.action_type}</span>
                          {step && <ReversibilityBadge kind={step.classification} />}
                        </div>
                        <div className="truncate text-[12px] text-muted">{summarize(e)}</div>
                      </div>
                      {step?.undoable && (
                        <button
                          type="button"
                          onClick={(ev) => {
                            ev.stopPropagation();
                            onSelectEvent(e.id);
                          }}
                          className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-border-strong bg-card px-2 text-[11.5px] font-medium text-foreground outline-none transition-colors duration-150 hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-accent/50"
                        >
                          <ArrowUUpLeft size={12} weight="bold" />
                          {step.classification === "compensable" ? "Compensate" : "Undo"}
                        </button>
                      )}
                      <StatusBadge status={e.status as Status} />
                      <IntegrityBadge valid={valid} />
                    </div>
                  );
                })()}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ── Reverse-run drawer ──────────────────────────────────────────────────── */

/** Reverse-run content (header · plan · footer), presentation-agnostic so it can
 *  sit inside the legacy Sheet OR the deep-dive's centered modal. */
export function ReverseRunBody({
  run,
  onClose,
  onDone,
}: {
  run: Run;
  onClose: () => void;
  onDone: () => void;
}) {
  const [plan, setPlan] = useState<RunPlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [result, setResult] = useState<{ done: number; blocked: number; skipped: number } | null>(
    null,
  );

  const sessionId = run.events[0]?.session_id ?? "";

  useEffect(() => {
    let alive = true;
    setLoading(true);
    fetch(
      `/api/reversibility/run-plan?account_id=${encodeURIComponent(CONSOLE_ACCOUNT)}&session_id=${encodeURIComponent(sessionId)}`,
      { cache: "no-store" },
    )
      .then((r) => r.json())
      .then((d) => {
        if (alive && d && Array.isArray(d.steps)) setPlan(d as RunPlan);
      })
      .catch(() => {})
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [sessionId]);

  const undoableCount = plan?.steps.filter((s) => s.undoable).length ?? 0;

  const execute = useCallback(async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch("/api/reversibility/reverse-run", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ account_id: CONSOLE_ACCOUNT, session_id: sessionId }),
      });
      const d = await r.json();
      if (!r.ok) {
        setErr(d.message ?? "Run reversal failed.");
      } else {
        const comps: { status: string }[] = d.compensated ?? [];
        setResult({
          done: comps.filter((c) => c.status === "completed" || c.status === "already_compensated")
            .length,
          blocked: comps.filter((c) => c.status === "blocked" || c.status === "pending").length,
          skipped: comps.filter((c) => c.status === "not_compensable").length,
        });
        onDone();
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Run reversal failed.");
    } finally {
      setBusy(false);
    }
  }, [sessionId, onDone]);

  return (
    <>
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-5 py-4">
        <div className="flex items-center gap-2">
          <ArrowUUpLeft size={16} weight="bold" className="text-accent" />
          <h2 className="text-[14px] font-semibold text-foreground">Reverse run</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="grid h-7 w-7 place-items-center rounded-control text-muted outline-none transition-colors duration-150 hover:bg-foreground/5 hover:text-foreground"
        >
          <X size={16} />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto px-5 py-4">
          <p className="text-[12.5px] leading-relaxed text-muted">
            Compensations run in <span className="font-medium text-foreground">reverse causal order</span>,
            stopping at the pivot. Past the pivot, steps are not undoable.
          </p>

          {result ? (
            <div className="mt-4 rounded-lg border border-verified/30 bg-verified/[0.06] p-3.5 text-[12.5px]">
              <div className="font-medium text-verified">Reversal complete</div>
              <div className="mt-1 text-muted">
                {result.done} compensated
                {result.blocked > 0 && ` · ${result.blocked} blocked / pending`}
                {result.skipped > 0 && ` · ${result.skipped} skipped`}
              </div>
            </div>
          ) : loading ? (
            <div className="mt-6 flex items-center gap-2 text-[12.5px] text-muted">
              <CircleNotch size={14} className="animate-spin" /> Building plan…
            </div>
          ) : (
            <>
              <div className="mt-3 text-[12px] text-faint">
                {undoableCount} step{undoableCount === 1 ? "" : "s"} will be reversed
                {plan && plan.pivot_index >= 0 && " · pivot detected"}.
              </div>
              <ol className="mt-3 flex flex-col">
                {plan?.steps.map((s, i) => (
                  <li key={s.event_id}>
                    {plan.pivot_index === i && (
                      <div className="my-1 flex items-center gap-2">
                        <span className="h-px flex-1 bg-pending/40" />
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-pending">
                          point of no return
                        </span>
                        <span className="h-px flex-1 bg-pending/40" />
                      </div>
                    )}
                    <div
                      className={cn(
                        "flex items-start gap-2.5 rounded-md border px-3 py-2",
                        s.undoable
                          ? "border-border bg-card"
                          : "border-border/60 bg-background opacity-60",
                      )}
                    >
                      <span className="mt-px w-4 shrink-0 text-right font-mono text-[11px] tabular-nums text-faint">
                        {i + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <code className="font-mono text-[12px] text-foreground">{s.action_type}</code>
                          <ReversibilityBadge kind={s.classification} />
                        </div>
                        {s.undoable ? (
                          <div className="mt-1 break-all font-mono text-[11.5px] text-verified">
                            → {s.inverse_preview}
                          </div>
                        ) : (
                          <div className="mt-1 text-[11.5px] text-faint">
                            not undoable{s.skip_reason ? ` (${s.skip_reason})` : ""}
                          </div>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            </>
          )}

          {err && (
            <p className="mt-3 flex items-start gap-1.5 text-[12px] text-tampered">
              <Warning size={13} weight="fill" className="mt-px shrink-0" /> {err}
            </p>
          )}
        </div>

        <footer className="flex shrink-0 items-center justify-end gap-2 border-t border-border px-5 py-3.5">
          {result ? (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-8 items-center rounded-md border border-border bg-card px-3.5 text-[12.5px] text-foreground outline-none transition-colors duration-150 hover:border-border-strong"
            >
              Done
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                disabled={busy}
                className="inline-flex h-8 items-center rounded-md border border-border bg-card px-3.5 text-[12.5px] text-muted outline-none transition-colors duration-150 hover:border-border-strong hover:text-foreground disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void execute()}
                disabled={busy || loading || undoableCount === 0}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-accent px-3.5 text-[12.5px] font-medium text-white outline-none transition-colors duration-150 hover:bg-accent-hover focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-60"
              >
                {busy ? (
                  <>
                    <CircleNotch size={14} weight="bold" className="animate-spin" /> Reversing…
                  </>
                ) : (
                  `Reverse ${undoableCount} step${undoableCount === 1 ? "" : "s"}`
                )}
              </button>
            </>
          )}
        </footer>
    </>
  );
}

/** Legacy Sheet wrapper (the older inline run-timeline view still uses this). */
export function ReverseRunDrawer(props: { run: Run; onClose: () => void; onDone: () => void }) {
  return (
    <Sheet open onOpenChange={(o) => !o && props.onClose()}>
      <SheetContent className="max-w-[480px]">
        <SheetTitle className="sr-only">Reverse run</SheetTitle>
        <ReverseRunBody {...props} />
      </SheetContent>
    </Sheet>
  );
}

/* ── Replay stepper ──────────────────────────────────────────────────────────
 *
 * Walks the run's events in true causal order, one step at a time, so a
 * developer can watch the agent's reasoning unfold: inputs → outcome, the
 * verdict, the step's cost, and how it links to the prior step. Play auto-
 * advances; arrow keys or Prev/Next step manually. Read-only — replaying never
 * re-executes anything.
 */
const REPLAY_INTERVAL_MS = 1500;

export function ReplayStepper({
  run,
  integrityOf,
  stepByEvent,
  onClose,
}: {
  run: Run;
  integrityOf: IntegrityOf;
  stepByEvent: Record<string, RunPlanStep>;
  onClose: () => void;
}) {
  const total = run.events.length;
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);

  const at = Math.min(i, total - 1);
  const e = run.events[at];
  const atEnd = at >= total - 1;

  // Auto-advance while playing; stop cleanly at the last step.
  useEffect(() => {
    if (!playing) return;
    if (atEnd) {
      setPlaying(false);
      return;
    }
    const id = setTimeout(() => setI((x) => Math.min(total - 1, x + 1)), REPLAY_INTERVAL_MS);
    return () => clearTimeout(id);
  }, [playing, at, atEnd, total]);

  // Arrow keys step through.
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "ArrowRight") {
        setPlaying(false);
        setI((x) => Math.min(total - 1, x + 1));
      } else if (ev.key === "ArrowLeft") {
        setPlaying(false);
        setI((x) => Math.max(0, x - 1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [total]);

  const valid = integrityOf(e);
  const step = stepByEvent[e.id];
  const cost = eventCost(e);

  const restart = () => {
    setI(0);
    setPlaying(true);
  };
  const togglePlay = () => {
    if (atEnd) restart();
    else setPlaying((p) => !p);
  };

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="max-w-[480px]">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div className="flex items-center gap-2">
            <Play size={16} weight="fill" className="text-accent" />
            <SheetTitle asChild>
              <h2 className="text-[14px] font-semibold text-foreground">Replay</h2>
            </SheetTitle>
            <span className="font-mono text-[12px] tabular-nums text-muted">
              step {at + 1} / {total}
            </span>
          </div>
          <SheetClose
            aria-label="Close"
            className="grid h-7 w-7 place-items-center rounded-md text-muted outline-none transition-colors duration-150 hover:bg-foreground/5 hover:text-foreground"
          >
            <CaretLeft size={16} className="rotate-180" />
          </SheetClose>
        </header>

        {/* Progress segments — one per step, the played ones filled. */}
        <div className="flex shrink-0 items-center gap-1 border-b border-border px-5 py-2.5">
          {run.events.map((ev, idx) => (
            <button
              key={ev.id}
              type="button"
              aria-label={`Go to step ${idx + 1}`}
              onClick={() => {
                setPlaying(false);
                setI(idx);
              }}
              className={cn(
                "h-1 flex-1 rounded-full transition-colors duration-150",
                idx < at ? "bg-accent/40" : idx === at ? "bg-accent" : "bg-border",
              )}
            />
          ))}
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {/* Step identity */}
          <div className="flex flex-wrap items-center gap-2">
            <code className="rounded-md bg-foreground/[0.06] px-1.5 py-0.5 font-mono text-[13px] font-medium text-foreground">
              {e.action_type}
            </code>
            <StatusBadge status={e.status as Status} />
            {step && <ReversibilityBadge kind={step.classification} />}
            <IntegrityBadge valid={valid} />
          </div>
          <div className="mt-1.5 flex items-center gap-1.5 font-mono text-[12px] tabular-nums text-muted">
            {fmtClock(e.timestamp)}
            {cost && (
              <>
                <span className="text-border-strong">·</span>
                <span>{fmtUsd(cost.costUsd)}</span>
                <span className="text-faint">{fmtTokens(cost.totalTokens)} tok</span>
              </>
            )}
          </div>

          <p className="mt-3 text-[12.5px] leading-relaxed text-secondary">{describeEvent(e)}</p>

          {e.reasoning && e.action_type !== "llm_completion" && (
            <p className="mt-2 text-[12.5px] leading-relaxed text-muted">{e.reasoning}</p>
          )}

          <StepJson title="Inputs" value={e.inputs} />
          <StepJson title="Outcome" value={e.outcome} />

          {/* Causal link to the prior step */}
          <div className="mt-5">
            <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-faint">
              Causal link
            </h3>
            <div className="flex items-center gap-2 font-mono text-[11.5px] text-muted">
              <span className="truncate">
                {at === 0 ? "genesis" : (run.events[at - 1].hash ?? "pending").slice(0, 12)}
              </span>
              <CaretRight size={12} weight="bold" className="shrink-0 text-faint" />
              <span className="truncate text-foreground">{(e.hash ?? "pending").slice(0, 12)}</span>
            </div>
          </div>
        </div>

        {/* Transport controls */}
        <footer className="flex shrink-0 items-center justify-between gap-2 border-t border-border px-5 py-3.5">
          <button
            type="button"
            onClick={restart}
            aria-label="Restart"
            className="grid h-8 w-8 place-items-center rounded-md border border-border bg-card text-muted outline-none transition-colors duration-150 hover:border-border-strong hover:text-foreground"
          >
            <ArrowCounterClockwise size={15} />
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setPlaying(false);
                setI((x) => Math.max(0, x - 1));
              }}
              disabled={at === 0}
              className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-card px-3 text-[12.5px] text-foreground outline-none transition-colors duration-150 hover:border-border-strong disabled:opacity-40"
            >
              <CaretLeft size={14} weight="bold" /> Prev
            </button>
            <button
              type="button"
              onClick={togglePlay}
              className="inline-flex h-8 w-[92px] items-center justify-center gap-1.5 rounded-md bg-accent px-3 text-[12.5px] font-medium text-white outline-none transition-colors duration-150 hover:bg-accent-hover focus-visible:ring-2 focus-visible:ring-accent/50"
            >
              {playing ? (
                <>
                  <Pause size={14} weight="fill" /> Pause
                </>
              ) : atEnd ? (
                <>
                  <ArrowCounterClockwise size={14} weight="bold" /> Replay
                </>
              ) : (
                <>
                  <Play size={14} weight="fill" /> Play
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setPlaying(false);
                setI((x) => Math.min(total - 1, x + 1));
              }}
              disabled={atEnd}
              className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-card px-3 text-[12.5px] text-foreground outline-none transition-colors duration-150 hover:border-border-strong disabled:opacity-40"
            >
              Next <CaretRight size={14} weight="bold" />
            </button>
          </div>
        </footer>
      </SheetContent>
    </Sheet>
  );
}

function StepJson({ title, value }: { title: string; value: unknown }) {
  return (
    <div className="mt-5">
      <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-faint">{title}</h3>
      <pre className="overflow-x-auto rounded-md border border-border bg-background p-3 font-mono text-[11.5px] leading-relaxed text-foreground">
        {JSON.stringify(value ?? null, null, 2)}
      </pre>
    </div>
  );
}

/* ── Step detail ──────────────────────────────────────────────────────────────
 *
 * The per-step forensic body — inputs / outcome / causal link — composed from the
 * same parts as the Replay stepper. ONE detail, two drivers: the deep-dive's
 * inline expand renders it under the selected row, and in-place replay renders it
 * for the active step. Labels are sentence-case Inter (no uppercase tracking);
 * JSON sits in mono code blocks at radius-surface; red appears only at the break.
 */
export function StepDetail({
  event,
  valid,
  step,
  prevHash,
  broken,
  reason,
}: {
  event: AgentEvent;
  valid: boolean | null;
  step?: RunPlanStep;
  prevHash?: string | null;
  broken?: boolean;
  reason?: string;
}) {
  const cost = eventCost(event);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <code className="rounded-control bg-foreground/[0.06] px-1.5 py-0.5 font-mono text-[12.5px] font-medium text-foreground">
          {event.action_type}
        </code>
        <StatusBadge status={event.status as Status} />
        {step && <ReversibilityBadge kind={step.classification} />}
        <IntegrityBadge valid={valid} />
        <span className="ml-auto flex items-center gap-2 font-mono text-[11.5px] tabular-nums text-faint">
          <span className="text-muted">{fmtClock(event.timestamp)}</span>
          {cost && (
            <span>
              {fmtUsd(cost.costUsd)} · {fmtTokens(cost.totalTokens)} tok
            </span>
          )}
        </span>
      </div>

      {event.reasoning && event.action_type !== "llm_completion" && (
        <p className="text-[12.5px] leading-relaxed text-muted">{event.reasoning}</p>
      )}

      {broken && (
        <p className="flex items-start gap-1.5 text-[12.5px] leading-relaxed text-tampered">
          <ShieldWarning size={14} weight="fill" className="mt-px shrink-0" />
          {reason ?? "The hash chain breaks at this step."}
        </p>
      )}

      <DetailJson title="Inputs" value={event.inputs} />
      <DetailJson title="Outcome" value={event.outcome} />

      <div>
        <h4 className="mb-1.5 text-[11px] font-medium text-faint">Causal link</h4>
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
      </div>
    </div>
  );
}

function DetailJson({ title, value }: { title: string; value: unknown }) {
  return (
    <div>
      <h4 className="mb-1.5 text-[11px] font-medium text-faint">{title}</h4>
      <pre className="overflow-x-auto rounded-surface border border-border bg-background p-3 font-mono text-[11.5px] leading-relaxed text-foreground">
        {JSON.stringify(value ?? null, null, 2)}
      </pre>
    </div>
  );
}

/* Back control used in the toolbar when a run timeline is open. */
export function RunBackButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-[26px] items-center gap-1 rounded-md border border-border bg-card pl-1.5 pr-2.5 text-[12px] text-muted outline-none transition-colors duration-150 hover:border-border-strong hover:text-foreground focus-visible:border-accent"
    >
      <CaretLeft size={14} weight="bold" />
      {label}
    </button>
  );
}

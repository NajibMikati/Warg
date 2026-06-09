"use client";

/*
 * EVIDENCE PANEL — the record detail for one event. Designed to read like a
 * real forensic record (Stripe event / Datadog span), not a generated card stack:
 *
 *   • A real header: the action is the title, agent + time the subtitle, status
 *     the badge — identity first.
 *   • A slim verdict line, not a hero chip.
 *   • The signature element is the HASH CHAIN VISUALIZATION: prev → this rendered
 *     as connected nodes, the current node colored by the verdict. On a tampered
 *     event it expands to STORED vs RECOMPUTED.
 *   • Dense definition rows with hairline dividers; JSON with copy.
 *
 * One calm fade on open (no per-field stagger — that reads "AI demo").
 */

import { useCallback, useEffect, useState } from "react";
import {
  Check,
  ShieldWarning,
  X,
  Copy,
  Robot,
  ArrowUUpLeft,
  ArrowBendUpLeft,
  Warning,
  CircleNotch,
} from "@phosphor-icons/react";
import {
  Sheet,
  SheetContent,
  SheetClose,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge, ReversibilityBadge, type Status, type Reversibility } from "@/components/badges";
import { describeEvent, captureDoor } from "@/lib/event-format";
import { explainIntegrity } from "@/lib/integrity-explain";
import { CONSOLE_ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";
import type { AgentEvent } from "./types";

type ExecutionMode = "sdk" | "webhook" | "mcp" | "stripe" | "recorded";

/** Honest per-mode labels; metadata.execution.mode is the source of truth. */
const MODE_LABEL: Record<ExecutionMode, string> = {
  stripe: "via Stripe",
  webhook: "via webhook",
  mcp: "via MCP",
  sdk: "via your runtime",
  recorded: "recorded only",
};

interface EventReversibility {
  classification: Reversibility;
  inverse_action: string | null;
  note: string | null;
  can_undo: boolean;
  reverses: string | null;
  reversed_by: string | null;
  inverse_preview?: string;
  execution_mode?: ExecutionMode;
  waiting?: boolean;
  last_failure?: { id: string; error: string | null; timestamp: string } | null;
}

interface ConeStep {
  event_id: string;
  action_type: string;
  classification: Reversibility;
  status: string;
  undoable: boolean;
  skip_reason?: string;
  inverse_preview?: string;
  depends_on: string[];
  is_root: boolean;
  execution_mode?: ExecutionMode;
}
interface UndoCone {
  root_event_id: string;
  session_id: string;
  steps: ConeStep[];
  fully_reversible: boolean;
  blocker?: string;
  pivot_index: number;
}

export function EvidencePanel({
  event,
  valid,
  reason,
  onClose,
  computeHash,
  onReversed,
  onSelectEvent,
}: {
  event: AgentEvent | null;
  valid: boolean | null;
  reason?: string;
  onClose: () => void;
  computeHash: (event: AgentEvent, prevHash: string | null) => Promise<string>;
  /** Called after a compensation is recorded, so the parent can reload. */
  onReversed?: () => void;
  /** Navigate to a linked event (the reversal or the original). */
  onSelectEvent?: (id: string) => void;
}) {
  // Retain the last opened event so the exit animation has content to show.
  const [last, setLast] = useState<AgentEvent | null>(event);
  useEffect(() => {
    if (event) setLast(event);
  }, [event]);

  // ── Reversibility state ──────────────────────────────────────────────────
  const [rev, setRev] = useState<EventReversibility | null>(null);
  const [mode, setMode] = useState<"record" | "confirm">("record");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [noteText, setNoteText] = useState("");
  const [cone, setCone] = useState<UndoCone | null>(null);
  // SDK executor path: the cone paused while a runtime job is in flight.
  const [waiting, setWaiting] = useState(false);

  const loadRev = useCallback(async (id: string) => {
    setRev(null);
    try {
      const r = await fetch(
        `/api/reversibility/status?account_id=${encodeURIComponent(CONSOLE_ACCOUNT)}&event_id=${encodeURIComponent(id)}`,
        { cache: "no-store" },
      );
      if (r.ok) setRev((await r.json()) as EventReversibility);
    } catch {
      /* leave null — badge simply hides */
    }
  }, []);

  // Key resets/fetches on the event ID only — the live feed replaces the event
  // object on every poll, and we must not reset the confirm view underneath the user.
  const eventId = event?.id ?? null;
  useEffect(() => {
    setMode("record");
    setErr(null);
    setNoteText("");
    setCone(null);
    setWaiting(false);
    if (eventId) void loadRev(eventId);
  }, [eventId, loadRev]);

  // While waiting on the runtime, poll the status until the compensation lands
  // (reversed_by) or a failure is recorded (compensation_failed / expiry).
  useEffect(() => {
    if (!waiting || !eventId) return;
    const startedAt = Date.now();
    const timer = setInterval(async () => {
      try {
        const r = await fetch(
          `/api/reversibility/status?account_id=${encodeURIComponent(CONSOLE_ACCOUNT)}&event_id=${encodeURIComponent(eventId)}`,
          { cache: "no-store" },
        );
        if (!r.ok) return;
        const d = (await r.json()) as EventReversibility;
        if (d.reversed_by) {
          setWaiting(false);
          setMode("record");
          setRev(d);
          onReversed?.();
          return;
        }
        const failedAt = d.last_failure ? new Date(d.last_failure.timestamp).getTime() : 0;
        if (!d.waiting && failedAt >= startedAt - 5_000) {
          setWaiting(false);
          setMode("record");
          setRev(d);
          setErr(d.last_failure?.error ?? "Your runtime reported a failure.");
        }
      } catch {
        /* keep polling */
      }
    }, 3_000);
    return () => clearInterval(timer);
  }, [waiting, eventId, onReversed]);

  // Fetch the causal cone for the preview, then switch to the confirm view.
  const startUndo = useCallback(async (id: string) => {
    setErr(null);
    setCone(null);
    setMode("confirm");
    try {
      const r = await fetch(
        `/api/reversibility/cone?account_id=${encodeURIComponent(CONSOLE_ACCOUNT)}&event_id=${encodeURIComponent(id)}`,
        { cache: "no-store" },
      );
      if (r.ok) setCone((await r.json()) as UndoCone);
    } catch {
      /* preview is best-effort; confirm still works as a single undo */
    }
  }, []);

  // Execute the causal-consistent rollback of the cone (dependents first).
  const runConeReversal = useCallback(
    async (id: string) => {
      setBusy(true);
      setErr(null);
      try {
        const r = await fetch("/api/reversibility/reverse-cone", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ account_id: CONSOLE_ACCOUNT, event_id: id }),
        });
        const d = await r.json();
        if (!r.ok) {
          setErr(d.message ?? "Reversal failed.");
        } else if (d.waiting) {
          // SDK path: the job is queued for the agent's runtime. Stay on the
          // confirm view in a waiting state; the poll above resolves it.
          setWaiting(true);
          onReversed?.();
        } else if (d.stopped) {
          setErr(d.stop_reason ?? "Rollback stopped before completing.");
          onReversed?.();
          await loadRev(id);
        } else {
          setMode("record");
          onReversed?.();
          await loadRev(id);
        }
      } catch (e) {
        setErr(e instanceof Error ? e.message : "Reversal failed.");
      } finally {
        setBusy(false);
      }
    },
    [loadRev, onReversed],
  );

  const runCompensation = useCallback(
    async (id: string, note?: string) => {
      setBusy(true);
      setErr(null);
      try {
        const r = await fetch("/api/reversibility/compensate", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ account_id: CONSOLE_ACCOUNT, event_id: id, note }),
        });
        const d = await r.json();
        if (!r.ok || d.ok === false) {
          setErr(d.reason ?? d.message ?? "Compensation failed.");
        } else {
          setMode("record");
          onReversed?.();
          await loadRev(id);
        }
      } catch (e) {
        setErr(e instanceof Error ? e.message : "Compensation failed.");
      } finally {
        setBusy(false);
      }
    },
    [loadRev, onReversed],
  );

  const [recomputed, setRecomputed] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    setRecomputed(null);
    if (event && valid === false) {
      computeHash(event, event.prev_hash)
        .then((h) => alive && setRecomputed(h))
        .catch(() => {});
    }
    return () => {
      alive = false;
    };
  }, [event, valid, computeHash]);

  if (!last) return null;
  const e = last;
  const policy = (e.outcome as { policy?: Record<string, unknown> })?.policy;
  const integrity = explainIntegrity(reason, valid);

  return (
    <Sheet open={!!event} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="max-w-[480px]">
        {/* Header — identity first */}
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <SheetTitle asChild>
                <code className="rounded-md bg-foreground/[0.06] px-1.5 py-0.5 font-mono text-[13px] font-medium text-foreground">
                  {e.action_type}
                </code>
              </SheetTitle>
              {e.tool_name && (
                <span className="truncate font-mono text-[12px] text-muted">{e.tool_name}</span>
              )}
              <StatusBadge status={e.status as Status} />
              {rev && <ReversibilityBadge kind={rev.classification} />}
            </div>
            <div className="mt-1.5 flex items-center gap-1.5 text-[12px] text-muted">
              <Robot size={13} weight="regular" className="shrink-0" />
              <span className="font-mono">{e.agent_id}</span>
              <span className="text-border-strong">·</span>
              <span className="font-mono tabular-nums">{fmtTime(e.timestamp)}</span>
            </div>
          </div>
          <SheetClose
            aria-label="Close"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted outline-none transition-colors duration-150 hover:bg-foreground/5 hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
          >
            <X size={16} />
          </SheetClose>
        </header>

        {mode === "confirm" && rev ? (
          <ConfirmReverse
            event={e}
            rev={rev}
            cone={cone}
            busy={busy}
            waiting={waiting}
            err={err}
            onCancel={() => {
              setErr(null);
              setMode("record");
            }}
            onConfirm={() => void runConeReversal(e.id)}
          />
        ) : (
        <div className="flex-1 animate-fade-up overflow-y-auto px-5 py-4">
          {/* Verdict — a slim line, not a hero chip */}
          <div
            className={cn(
              "flex items-start gap-2.5 rounded-lg border px-3 py-2.5",
              valid === null && "border-border bg-foreground/[0.03] text-muted",
              valid === true && "border-verified/30 bg-verified/[0.08] text-verified",
              valid === false && "border-tampered/40 bg-tampered/[0.08] text-tampered",
            )}
          >
            <span className="grid h-4 w-4 shrink-0 place-items-center pt-px text-current">
              {valid === null ? (
                "…"
              ) : valid ? (
                <Check size={16} weight="bold" />
              ) : (
                <ShieldWarning size={16} weight="fill" />
              )}
            </span>
            <span className="shrink-0 text-[13px] font-semibold">
              {valid === null ? "Verifying…" : valid ? "Verified" : "Tampered"}
            </span>
            <span className="min-w-0 flex-1 pt-px text-[12px] opacity-80 [overflow-wrap:anywhere]">
              {integrity.headline}
            </span>
          </div>

          {/* Tampered — explain HOW, in plain English, before showing hashes. */}
          {valid === false && (
            <p className="mt-3 rounded-lg border border-tampered/25 bg-tampered/[0.05] px-3 py-2.5 text-[12.5px] leading-relaxed text-secondary">
              {integrity.body}
            </p>
          )}

          {/* What happened — a plain-English sentence describing the action */}
          <p className="mt-3 text-[13px] leading-relaxed text-secondary">
            {describeEvent(e)}
          </p>

          {/* Reversibility — saga classification + undo / link affordances */}
          {rev && (
            <Block title="Reversibility">
              <div className="rounded-lg border border-border bg-card p-3.5">
                <RevBody
                  rev={rev}
                  event={e}
                  busy={busy}
                  err={err}
                  noteText={noteText}
                  onNote={setNoteText}
                  onUndo={() => void startUndo(e.id)}
                  onLogNote={() => void runCompensation(e.id, noteText)}
                  onOpenLink={(id) => onSelectEvent?.(id)}
                />
              </div>
            </Block>
          )}

          {/* Hash chain — the signature visualization */}
          <Block title="Hash chain">
            <div className="rounded-lg border border-border bg-background p-3.5">
              <ChainRow tag="previous" value={e.prev_hash ?? "genesis"} kind="prev" />
              <ChainRow
                tag="this event"
                value={e.hash ?? "pending"}
                kind={valid === false ? "bad" : "good"}
                last
              />
              {valid === false && integrity.kind === "linkage" && integrity.linkage && (
                <div className="mt-2 flex flex-col gap-2 border-t border-border pt-3">
                  <HashCompare tag="recorded previous" value={integrity.linkage.recorded} tone="bad" />
                  <HashCompare tag="expected previous" value={integrity.linkage.expected} tone="ok" />
                </div>
              )}
              {valid === false && integrity.kind !== "linkage" && (
                <div className="mt-2 flex flex-col gap-2 border-t border-border pt-3">
                  <HashCompare tag="stored" value={e.hash} tone="bad" />
                  <HashCompare tag="recomputed" value={recomputed ?? "…"} tone="ok" />
                </div>
              )}
            </div>
          </Block>

          {/* Details — dense definition rows */}
          <Block title="Details">
            <Dl>
              <DlRow k="Authority">
                <span className="font-mono text-[12px]">{e.authority}</span>
              </DlRow>
              {policy ? (
                <DlRow k="Policy">
                  <span className="inline-flex flex-wrap items-center justify-end gap-1.5">
                    <code className="font-mono text-[12px] text-foreground">
                      {String(policy.field)} {String(policy.operator)} {String(policy.threshold)}
                    </code>
                    <span className="rounded-full bg-blocked/15 px-2 py-0.5 text-[11px] font-medium capitalize text-blocked">
                      {String(policy.decision)}
                    </span>
                    {policy.observed !== undefined && (
                      <span className="text-[12px] text-muted">obs {String(policy.observed)}</span>
                    )}
                  </span>
                </DlRow>
              ) : null}
              <DlRow k="Reasoning">
                {e.reasoning ? (
                  <span className="text-[12.5px] leading-relaxed">{e.reasoning}</span>
                ) : (
                  <span className="text-[12px] text-faint">None captured</span>
                )}
              </DlRow>
            </Dl>
          </Block>

          {/* Payloads */}
          <JsonBlock title="Inputs" value={e.inputs} />
          <JsonBlock title="Outcome" value={e.outcome} />

          {/* Identifiers */}
          <Block title="Identifiers">
            <Dl>
              <DlRow k="Event" mono copy={e.id}>
                {e.id}
              </DlRow>
              <DlRow k="Session" mono copy={e.session_id}>
                {e.session_id}
              </DlRow>
              <DlRow
                k="Account"
                mono
              >
                {String((e.metadata as { account_id?: string })?.account_id ?? "default")}
              </DlRow>
              <DlRow k="Captured via" mono>
                {captureDoor(e)}
                {(e.metadata as { mcp_server?: string })?.mcp_server
                  ? ` · ${(e.metadata as { mcp_server?: string }).mcp_server}`
                  : ""}
              </DlRow>
              <DlRow k="Timestamp" mono>
                {e.timestamp}
              </DlRow>
            </Dl>
          </Block>
        </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

/* ── Reversibility body (record view) ────────────────────────────────────── */

function RevBody({
  rev,
  event,
  busy,
  err,
  noteText,
  onNote,
  onUndo,
  onLogNote,
  onOpenLink,
}: {
  rev: EventReversibility;
  event: AgentEvent;
  busy: boolean;
  err: string | null;
  noteText: string;
  onNote: (v: string) => void;
  onUndo: () => void;
  onLogNote: () => void;
  onOpenLink: (id: string) => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      {/* Linked events */}
      {rev.reverses && (
        <LinkLine label="Reverses" id={rev.reverses} icon={<ArrowBendUpLeft size={13} />} onOpen={onOpenLink} />
      )}
      {rev.reversed_by && (
        <LinkLine label="Reversed by" id={rev.reversed_by} icon={<ArrowUUpLeft size={13} />} onOpen={onOpenLink} />
      )}

      {/* Note / rationale for the classification */}
      {rev.note && <p className="text-[12.5px] leading-relaxed text-muted">{rev.note}</p>}

      {err && (
        <p className="flex items-start gap-1.5 text-[12px] text-tampered">
          <Warning size={13} weight="fill" className="mt-px shrink-0" /> {err}
        </p>
      )}

      {/* Action area by classification — Undo for the undoable classes
          (compensable + reversible), both surfaced by `can_undo`. */}
      {rev.can_undo && rev.waiting && (
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-pending/10 px-2 py-0.5 text-[11px] font-medium text-pending">
          <span className="h-1 w-1 rounded-full bg-current" />
          waiting for your runtime
        </span>
      )}
      {rev.can_undo && !rev.waiting && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onUndo}
            disabled={busy}
            className="inline-flex h-8 w-fit items-center gap-1.5 rounded-md border border-border-strong bg-card px-3 text-[12.5px] font-medium text-foreground outline-none transition-colors duration-150 hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50"
          >
            <ArrowUUpLeft size={14} weight="bold" />
            {rev.classification === "compensable" ? "Compensate this action" : "Undo this action"}
          </button>
          {rev.execution_mode && (
            <span className="font-mono text-[11px] text-muted">
              {MODE_LABEL[rev.execution_mode]}
            </span>
          )}
        </div>
      )}

      {(rev.classification === "compensable" || rev.classification === "reversible") &&
        !rev.can_undo &&
        !rev.reverses && (
          <p className="text-[12px] text-faint">
            {rev.reversed_by ? "Already reversed." : "No automatic inverse available."}
          </p>
        )}

      {rev.classification === "idempotent" && !rev.reverses && (
        <p className="text-[12px] text-faint">
          Read-only. Nothing to undo.
        </p>
      )}

      {rev.classification === "pivot" && (
        <p className="text-[12px] text-pending">
          Point of no return. This step is already committed and cannot be undone.
        </p>
      )}

      {rev.classification === "irreversible" && !rev.reverses && (
        <div className="flex flex-col gap-2">
          <p className="text-[12px] text-faint">
            {rev.note ?? "This action cannot be undone."}
          </p>
          <div className="flex items-center gap-2">
            <input
              value={noteText}
              onChange={(ev) => onNote(ev.target.value)}
              placeholder="Log a manual compensation note…"
              className="h-8 flex-1 rounded-md border border-border bg-background px-2.5 font-mono text-[12px] text-foreground outline-none placeholder:text-faint focus-visible:border-accent"
            />
            <button
              type="button"
              onClick={onLogNote}
              disabled={busy || !noteText.trim()}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border-strong bg-card px-3 text-[12px] font-medium text-foreground outline-none transition-colors duration-150 hover:bg-foreground/[0.04] disabled:opacity-50"
            >
              Log
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function LinkLine({
  label,
  id,
  icon,
  onOpen,
}: {
  label: string;
  id: string;
  icon: React.ReactNode;
  onOpen: (id: string) => void;
}) {
  return (
    <div className="flex items-center gap-1.5 text-[12px]">
      <span className="shrink-0 text-muted">{icon}</span>
      <span className="text-muted">{label}</span>
      <button
        type="button"
        onClick={() => onOpen(id)}
        className="truncate font-mono text-[11.5px] text-accent underline-offset-2 outline-none hover:underline focus-visible:underline"
      >
        {id}
      </button>
    </div>
  );
}

/* ── Confirmation step ───────────────────────────────────────────────────── */

function ConfirmReverse({
  event,
  rev,
  cone,
  busy,
  waiting,
  err,
  onCancel,
  onConfirm,
}: {
  event: AgentEvent;
  rev: EventReversibility;
  cone: UndoCone | null;
  busy: boolean;
  waiting: boolean;
  err: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const key = event.tool_name && event.tool_name.length > 0 ? event.tool_name : event.action_type;
  const originalPreview = callPreview(key, event.inputs as Record<string, unknown>);
  const dependents = cone ? cone.steps.filter((s) => !s.is_root).length : 0;
  // The root step's executor decides the confirm copy; per-step labels carry
  // the detail for mixed cones. metadata.execution.mode is the source of truth
  // once recorded; this is the matching preview of it.
  const rootMode: ExecutionMode =
    cone?.steps.find((s) => s.is_root)?.execution_mode ?? rev.execution_mode ?? "recorded";
  return (
    <div className="flex min-h-0 flex-1 flex-col bg-card">
      <div className="flex-1 animate-fade-up overflow-y-auto px-5 py-4">
        <div className="mb-3 flex items-center gap-2">
          <ArrowUUpLeft size={16} weight="bold" className="text-accent" />
          <h2 className="text-[14px] font-semibold text-foreground">Reverse this action</h2>
        </div>
        <p className="text-[12.5px] leading-relaxed text-muted">
          {dependents > 0 ? (
            <>
              Undoing <code className="font-mono text-foreground">{key}</code> will also reverse{" "}
              <span className="font-medium text-foreground">{dependents}</span> dependent action
              {dependents === 1 ? "" : "s"} that used its result, in reverse causal order.
            </>
          ) : (
            <>
              Undo runs a <span className="font-medium text-foreground">compensating action</span>. It
              is recorded as a new, linked, accountable event. This is not a database rollback.
            </>
          )}
        </p>

        {/* Causal cone in the exact order it will be undone (dependents first). */}
        {cone && cone.steps.length > 0 && (
          <div className="mt-4">
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-faint">
              Undo order
            </div>
            <ol className="overflow-hidden rounded-lg border border-border">
              {cone.steps.map((s, i) => (
                <li
                  key={s.event_id}
                  className={cn(
                    "flex items-center gap-2.5 border-b border-border px-3 py-2 last:border-b-0",
                    s.is_root && "bg-accent/[0.05]",
                  )}
                >
                  <span className="w-4 shrink-0 text-center font-mono text-[11px] tabular-nums text-faint">
                    {i + 1}
                  </span>
                  <ReversibilityBadge kind={s.classification} />
                  <code className="min-w-0 flex-1 truncate font-mono text-[12px] text-foreground">
                    {s.inverse_preview ?? s.action_type}
                  </code>
                  {s.execution_mode && (
                    <span className="shrink-0 font-mono text-[11px] text-muted">
                      {MODE_LABEL[s.execution_mode]}
                    </span>
                  )}
                  {s.is_root && (
                    <span className="shrink-0 text-[10px] font-medium uppercase tracking-wide text-accent">
                      target
                    </span>
                  )}
                  {!s.undoable && (
                    <span className="shrink-0 text-[10px] font-medium uppercase tracking-wide text-pending">
                      {s.skip_reason?.split(" ")[0] ?? "skip"}
                    </span>
                  )}
                </li>
              ))}
            </ol>
            {!cone.fully_reversible && cone.blocker && (
              <p className="mt-2 flex items-start gap-1.5 text-[11.5px] text-pending">
                <Warning size={13} weight="fill" className="mt-px shrink-0" />
                {cone.blocker}. The rollback stops there rather than leave the cone half-undone.
              </p>
            )}
          </div>
        )}

        {/* The single-step diff (root inverse). */}
        <div className="mt-4 overflow-hidden rounded-lg border border-border bg-background font-mono text-[12px]">
          <div className="flex items-start gap-2 border-b border-border px-3 py-2 text-tampered">
            <span className="select-none">−</span>
            <span className="min-w-0 break-all">{originalPreview}</span>
          </div>
          <div className="flex items-start gap-2 px-3 py-2 text-verified">
            <span className="select-none">+</span>
            <span className="min-w-0 break-all">{rev.inverse_preview ?? "compensation"}</span>
          </div>
        </div>

        <p className="mt-3 text-[11.5px] leading-relaxed text-faint">
          {rootMode === "stripe" && "This will execute the inverse through Stripe. "}
          {rootMode === "webhook" && "This will execute the inverse through your webhook endpoint. "}
          {rootMode === "mcp" && "This will execute the inverse tool through your MCP server. "}
          {rootMode === "sdk" && "This will execute the inverse through your runtime. "}
          {rootMode === "recorded" &&
            "This records a compensating event against warg's derived world state. "}
          Each reversal runs through the policy engine and is recorded as new hash-chained
          evidence. Firing twice will not double-apply. A reversal can itself be blocked or held
          for approval.
        </p>

        {waiting && (
          <div className="mt-4 flex flex-col gap-2">
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-pending/10 px-2 py-0.5 text-[11px] font-medium text-pending">
              <span className="h-1 w-1 rounded-full bg-current" />
              waiting for your runtime
            </span>
            <Skeleton className="h-5 w-full" />
            <Skeleton className="h-5 w-2/3" />
          </div>
        )}

        {err && (
          <p className="mt-3 flex items-start gap-1.5 text-[12px] text-tampered">
            <Warning size={13} weight="fill" className="mt-px shrink-0" /> {err}
          </p>
        )}
      </div>

      <footer className="flex shrink-0 items-center justify-end gap-2 border-t border-border px-5 py-3.5">
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="inline-flex h-8 items-center rounded-md border border-border bg-card px-3.5 text-[12.5px] text-muted outline-none transition-colors duration-150 hover:border-border-strong hover:text-foreground disabled:opacity-50"
        >
          {waiting ? "Close" : "Cancel"}
        </button>
        {!waiting && (
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-accent px-3.5 text-[12.5px] font-medium text-white outline-none transition-colors duration-150 hover:bg-accent-hover focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-60"
          >
            {busy ? (
              <>
                <CircleNotch size={14} weight="bold" className="animate-spin" /> Reversing…
              </>
            ) : (
              <>Confirm reversal</>
            )}
          </button>
        )}
      </footer>
    </div>
  );
}

/** Client-side one-line call preview (mirrors lib/reversibility previewCall). */
function callPreview(name: string, inputs: Record<string, unknown> | undefined): string {
  const args = Object.entries(inputs ?? {})
    .filter(([, v]) => v !== undefined && v !== null)
    .slice(0, 4)
    .map(([k, v]) => `${k}=${fmtArg(v)}`)
    .join(", ");
  return `${name}(${args})`;
}

function fmtArg(v: unknown): string {
  if (typeof v === "string") return v.length > 24 ? `"${v.slice(0, 23)}…"` : `"${v}"`;
  if (typeof v === "object") return Array.isArray(v) ? "[…]" : "{…}";
  return String(v);
}

/* ── Pieces ──────────────────────────────────────────────────────── */

function Block({
  title,
  children,
  action,
}: {
  title: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <section className="mt-5">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-faint">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

/* One node in the chain: a connector line + a verdict-colored dot. */
function ChainRow({
  tag,
  value,
  kind,
  last,
}: {
  tag: string;
  value: string;
  kind: "prev" | "good" | "bad";
  last?: boolean;
}) {
  const dot =
    kind === "prev"
      ? "border-border-strong bg-card"
      : kind === "bad"
        ? "border-tampered bg-tampered"
        : "border-verified bg-verified";
  return (
    <div className="flex gap-3">
      <div className="flex flex-col items-center">
        <span className={cn("mt-1 h-3 w-3 shrink-0 rounded-full border-2", dot)} />
        {!last && <span className="w-px flex-1 bg-border-strong" />}
      </div>
      <div className={cn("min-w-0", last ? "pb-0" : "pb-4")}>
        <div className="text-[10px] font-medium uppercase tracking-wider text-faint">{tag}</div>
        <div className="mt-0.5 flex items-center gap-1.5">
          <span className="break-all font-mono text-[11.5px] text-foreground">{value}</span>
          {kind !== "prev" || value !== "genesis" ? <CopyBtn text={value} /> : null}
        </div>
      </div>
    </div>
  );
}

function HashCompare({
  tag,
  value,
  tone,
}: {
  tag: string;
  value: string | null;
  tone: "ok" | "bad";
}) {
  return (
    <div className="flex flex-col gap-1 rounded-md border border-border bg-card p-2">
      <span className="text-[10px] uppercase tracking-wider text-muted">{tag}</span>
      <span
        className={cn(
          "break-all font-mono text-[11px]",
          tone === "bad" ? "text-tampered" : "text-verified",
        )}
      >
        {value}
      </span>
    </div>
  );
}

function Dl({ children }: { children: React.ReactNode }) {
  return (
    <div className="divide-y divide-border overflow-hidden rounded-md border border-border">
      {children}
    </div>
  );
}

function DlRow({
  k,
  children,
  mono,
  copy,
}: {
  k: string;
  children: React.ReactNode;
  mono?: boolean;
  copy?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-4 bg-card px-3 py-2">
      <span className="shrink-0 pt-px text-[12px] text-muted">{k}</span>
      <span
        className={cn(
          "flex items-center gap-1.5 text-right text-[12.5px] text-foreground",
          mono && "break-all font-mono text-[12px]",
        )}
      >
        {children}
        {copy && <CopyBtn text={copy} />}
      </span>
    </div>
  );
}

function JsonBlock({ title, value }: { title: string; value: unknown }) {
  const text = JSON.stringify(value ?? null, null, 2);
  return (
    <Block title={title} action={<CopyBtn text={text} />}>
      <pre className="overflow-x-auto rounded-md border border-border bg-background p-3 font-mono text-[11.5px] leading-relaxed text-foreground">
        {text}
      </pre>
    </Block>
  );
}

function CopyBtn({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      aria-label="Copy"
      onClick={() => {
        navigator.clipboard?.writeText(text).then(
          () => {
            setDone(true);
            setTimeout(() => setDone(false), 1200);
          },
          () => {},
        );
      }}
      className="grid h-5 w-5 shrink-0 place-items-center rounded text-faint outline-none transition-colors duration-150 hover:bg-foreground/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
    >
      {done ? <Check size={12} weight="bold" className="text-verified" /> : <Copy size={12} />}
    </button>
  );
}

function fmtTime(ts: string): string {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return ts;
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

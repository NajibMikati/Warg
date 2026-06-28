"use client";

/*
 * REVERSALS ▸ rail — the reversal detail panel (mirrors the Runs/Activity rails).
 *
 * Selecting a reversal opens it here in the frame's locked 280px ConsoleRail: the
 * fuller picture behind the log row — what was reversed → the compensating action,
 * how it executed, whether it applied, who, when, and the run it belonged to, with
 * deep-links to the original event, the compensating event, and the run.
 *
 * Idle (nothing selected): a quiet reversals summary (count · executed vs
 * recorded-only · span) + "Select a reversal to inspect it."
 */

import Link from "next/link";
import { ArrowArcLeft, ArrowSquareOut } from "@phosphor-icons/react";
import { StatusGlyph, type GlyphState } from "@/components/console/status-glyph";
import { cn } from "@/lib/utils";
import { MODE_LABEL, type Reversal } from "./rev-bits";

/** A reversal as the console loads it — the compensation AgentEvent carries these
 *  extra fields (session, reasoning) that the marketing `Reversal` subset omits. */
export interface LoggedReversal extends Reversal {
  session_id?: string;
  reasoning?: string | null;
}

export function statusGlyph(status: string): GlyphState {
  if (status === "completed") return "reversed"; // the undo settled — past-tense mark
  if (status === "blocked") return "blocked";
  if (status === "pending") return "pending";
  if (status === "failed" || status === "error") return "tampered";
  return "neutral";
}

function actorLabel(agentId: string): string {
  return agentId === "__governance__" ? "System" : agentId;
}

function previewArgs(inputs: Record<string, unknown> | undefined): string {
  if (!inputs) return "";
  return Object.entries(inputs)
    .filter(([k, v]) => v !== undefined && v !== null && k !== "note")
    .slice(0, 3)
    .map(([k, v]) => `${k}=${fmtArg(v)}`)
    .join(", ");
}
function fmtArg(v: unknown): string {
  if (typeof v === "string") return v.length > 22 ? `${v.slice(0, 21)}…` : v;
  if (typeof v === "object") return "…";
  return String(v);
}
function fmtFull(ts: string): string {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return ts;
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

/* ── The selected-reversal detail panel ───────────────────────────────────── */

export function ReversalRail({ rv }: { rv: LoggedReversal }) {
  const isNote = rv.metadata?.manual_note || rv.tool_name === "manual_compensation_note";
  const original = rv.outcome?.reverses_action ?? "action";
  const compensating = isNote ? "manual note" : rv.tool_name ?? "compensation";
  const args = previewArgs(rv.inputs);
  const exec = rv.metadata?.execution;
  const modeLabel = exec
    ? exec.mode === "executed" && exec.executor
      ? MODE_LABEL[exec.executor]
      : MODE_LABEL.recorded
    : null;
  const applied = rv.outcome?.applied;

  return (
    <RailFrame title="Reversal">
      {/* Header: the verdict + what was reversed. */}
      <div className="flex flex-col gap-2 px-4 py-3.5">
        <div className="flex items-center gap-2">
          <StatusGlyph state={statusGlyph(rv.status)} />
          <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground">
            Reversed {original}
          </span>
        </div>
        {/* original → compensating, the evidence trail. */}
        <div className="flex flex-wrap items-center gap-1.5 text-[12.5px]">
          {rv.outcome?.reverses ? (
            <Link
              href={`/console/monitor/events?event=${encodeURIComponent(rv.outcome.reverses)}`}
              className="font-mono text-muted underline-offset-2 hover:text-accent hover:underline"
            >
              {original}
            </Link>
          ) : (
            <span className="font-mono text-muted">{original}</span>
          )}
          <ArrowArcLeft size={13} className="text-accent" />
          <Link
            href={`/console/monitor/events?event=${encodeURIComponent(rv.id)}`}
            className="font-mono text-foreground underline-offset-2 hover:text-accent hover:underline [overflow-wrap:anywhere]"
          >
            {compensating}
            {args ? <span className="text-muted">({args})</span> : null}
          </Link>
        </div>
      </div>

      {/* Quiet facts. */}
      <dl className="flex flex-col gap-2.5 border-t border-border px-4 py-3.5">
        <Fact label="When" value={fmtFull(rv.timestamp)} />
        <Fact label="Actor" value={actorLabel(rv.agent_id)} />
        {modeLabel && <Fact label="Execution" value={modeLabel} />}
        {applied !== undefined && (
          <Fact
            label="Applied"
            value={applied ? "yes" : "recorded only"}
            valueClassName={applied ? "text-secondary" : "text-faint"}
          />
        )}
        <Fact label="Status" value={rv.status} />
      </dl>

      {rv.reasoning && (
        <div className="border-t border-border px-4 py-3.5">
          <div className="mb-1 text-[12px] text-muted">Reasoning</div>
          <p className="text-[12.5px] leading-relaxed text-secondary">{rv.reasoning}</p>
        </div>
      )}

      {/* Co-located navigation — the deep-links to the full record. */}
      <div className="mt-auto flex flex-col gap-1.5 border-t border-border px-4 py-3.5">
        {rv.session_id && (
          <RailLink href={`/console/monitor/runs/${encodeURIComponent(rv.session_id)}`}>
            Open run
          </RailLink>
        )}
        {rv.outcome?.reverses && (
          <RailLink href={`/console/monitor/events?event=${encodeURIComponent(rv.outcome.reverses)}`}>
            Open original event
          </RailLink>
        )}
        <RailLink href={`/console/monitor/events?event=${encodeURIComponent(rv.id)}`}>
          Open compensating event
        </RailLink>
      </div>
    </RailFrame>
  );
}

/* ── The idle reversals summary ───────────────────────────────────────────── */

export interface ReversalSummary {
  count: number;
  executed: number;
  recorded: number;
  span: string;
}

export function ReversalsIdleRail({ summary }: { summary: ReversalSummary }) {
  return (
    <RailFrame title="Reversals">
      <div className="flex flex-col gap-6 p-4">
        <div>
          {summary.count === 0 ? (
            <p className="text-[12.5px] text-muted">No reversals recorded yet.</p>
          ) : (
            <p className="text-[13px] text-secondary">
              {summary.count} reversal{summary.count === 1 ? "" : "s"} recorded
            </p>
          )}
        </div>

        <dl className="flex flex-col gap-2.5">
          <Fact label="Reversals" value={`${summary.count}`} />
          <Fact label="Executed" value={`${summary.executed}`} />
          <Fact label="Recorded only" value={`${summary.recorded}`} valueClassName="text-faint" />
          <Fact label="Span" value={summary.span} />
        </dl>

        <p className="text-[12px] leading-relaxed text-muted">Select a reversal to inspect it.</p>
      </div>
    </RailFrame>
  );
}

/* ── Shared rail chrome ───────────────────────────────────────────────────── */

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

function RailLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex w-fit items-center gap-1 text-[12.5px] text-accent underline-offset-2 hover:underline"
    >
      {children} <ArrowSquareOut size={12} />
    </Link>
  );
}

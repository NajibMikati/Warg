"use client";

/*
 * Reversibility presentational pieces — the action-space class card, the
 * execution-coverage panel, and the recent-reversal row. Extracted so the
 * console Reversibility page and the marketing product page render the SAME
 * pieces. The console links rows to events; the marketing surface renders the
 * same cells inside a non-interactive frame.
 */

import Link from "next/link";
import { ArrowBendUpLeft, ArrowArcLeft } from "@phosphor-icons/react";
import { ReversibilityBadge, StatusBadge, type Reversibility, type Status } from "@/components/badges";
import { cn } from "@/lib/utils";

export type ExecutionMode =
  | "sdk"
  | "webhook"
  | "mcp"
  | "stripe"
  | "github"
  | "shopify"
  | "postgres"
  | "recorded";

/** Honest mode labels; metadata.execution.mode is the source of truth. */
export const MODE_LABEL: Record<ExecutionMode, string> = {
  stripe: "via Stripe",
  github: "via GitHub",
  shopify: "via Shopify",
  postgres: "via Postgres",
  webhook: "via webhook",
  mcp: "via MCP",
  sdk: "via your runtime",
  recorded: "recorded only",
};

export interface Rule {
  action_type: string;
  classification: Reversibility;
  inverse_action: string | null;
  note: string | null;
  execution_mode?: ExecutionMode | null;
}

export interface Reversal {
  id: string;
  timestamp: string;
  tool_name: string | null;
  status: string;
  agent_id: string;
  inputs?: Record<string, unknown>;
  outcome?: { reverses?: string; reverses_action?: string; applied?: boolean };
  metadata?: {
    manual_note?: boolean;
    execution?: { mode?: "executed" | "recorded"; executor?: ExecutionMode };
  };
}

export const ORDER: Reversibility[] = ["idempotent", "reversible", "compensable", "pivot", "irreversible"];
export const COPY: Record<Reversibility, string> = {
  idempotent: "Read-only. Nothing to undo.",
  reversible: "Has an exact inverse (create ↔ delete).",
  compensable: "Undo runs a forward compensating action.",
  pivot: "Point of no return. Already committed.",
  irreversible: "Cannot be undone. No automatic inverse.",
};
export const FREE: Reversibility[] = ["idempotent", "reversible"];

export function ClassCard({ c, count, rules, loading = false }: { c: Reversibility; count: number; rules: Rule[]; loading?: boolean }) {
  return (
    <div className="rounded-lg border border-border bg-card p-3.5">
      <div className="flex items-center justify-between">
        <ReversibilityBadge kind={c} />
        <span className="font-mono text-[15px] tabular-nums text-foreground">{loading ? "…" : count}</span>
      </div>
      <p className="mt-2 text-[12px] leading-snug text-muted">{COPY[c]}</p>
      {rules.length > 0 && (
        <div className="mt-2.5 flex flex-col gap-1 border-t border-border pt-2.5">
          {rules.slice(0, 6).map((r) => (
            <div key={r.action_type} className="flex items-center gap-1.5 text-[11.5px]">
              <code className="font-mono text-foreground">{r.action_type}</code>
              {r.inverse_action && (
                <>
                  <ArrowBendUpLeft size={11} className="text-faint" />
                  <code className="font-mono text-muted">{r.inverse_action}</code>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ReversalRow({ rv }: { rv: Reversal }) {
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
  return (
    <div className="grid grid-cols-[130px_minmax(0,1fr)_110px] transition-colors hover:bg-foreground/[0.03]">
      <div className="border-b border-r border-border px-3 py-2.5 font-mono text-[11.5px] tabular-nums text-muted">
        {fmtRev(rv.timestamp)}
      </div>
      <div className="flex min-w-0 items-center gap-2 overflow-hidden border-b border-r border-border px-3 py-2.5">
        {rv.outcome?.reverses ? (
          <Link
            href={`/console/monitor/events?event=${encodeURIComponent(rv.outcome.reverses)}`}
            className="shrink-0 font-mono text-[12px] text-muted underline-offset-2 hover:text-foreground hover:underline"
          >
            {original}
          </Link>
        ) : (
          <span className="shrink-0 font-mono text-[12px] text-muted">{original}</span>
        )}
        <ArrowArcLeft size={13} className="shrink-0 text-accent" />
        <Link
          href={`/console/monitor/events?event=${encodeURIComponent(rv.id)}`}
          className="truncate font-mono text-[12px] text-foreground underline-offset-2 hover:text-accent hover:underline"
        >
          {compensating}
          {args ? <span className="text-muted">({args})</span> : null}
        </Link>
        {modeLabel && (
          <span className="ml-auto shrink-0 pl-2 font-mono text-[11px] text-muted">{modeLabel}</span>
        )}
      </div>
      <div className="border-b border-border px-3 py-2.5">
        <StatusBadge status={rv.status as Status} />
      </div>
    </div>
  );
}

/*
 * Execution coverage — the share of the undoable action space (by class) whose
 * inverse has a matching executor. Proportion-bar grammar from the Overview.
 */
export function ExecutionCoverage({ rules }: { rules: Rule[] }) {
  const classes: Reversibility[] = ["reversible", "compensable"];
  const rows = classes.map((c) => {
    const inClass = rules.filter((r) => r.classification === c);
    const covered = inClass.filter((r) => r.execution_mode && r.execution_mode !== null).length;
    return { label: c, covered, total: inClass.length };
  });
  const total = rows.reduce((n, r) => n + r.total, 0);
  const covered = rows.reduce((n, r) => n + r.covered, 0);
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="flex items-baseline justify-between">
        <span className="text-[12.5px] font-medium text-foreground">Execution coverage</span>
        <span className="font-mono text-[13px] tabular-nums text-foreground">
          {total === 0 ? "0%" : `${Math.round((covered / total) * 100)}%`}
        </span>
      </div>
      <p className="mt-0.5 text-[12px] leading-snug text-muted">
        Undoable action types whose inverse a connector, webhook, or runtime can execute.
      </p>
      <div className="mt-3 flex flex-col gap-2">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center gap-3">
            <span className="w-[92px] shrink-0 truncate font-mono text-[12px] text-secondary">{r.label}</span>
            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-foreground/[0.06]">
              <span
                className="block h-full rounded-full bg-foreground/35 transition-[width] duration-500"
                style={{ width: r.total === 0 ? "0%" : `${(r.covered / r.total) * 100}%` }}
              />
            </span>
            <span className="w-12 shrink-0 text-right font-mono text-[12px] tabular-nums text-foreground">
              {r.covered}/{r.total}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ReversibilityRatioCard({ rho }: { rho: number | null }) {
  return (
    <div className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4 sm:flex-row sm:items-center">
      <div className="flex items-baseline gap-1.5">
        <span className="font-mono text-[32px] font-semibold leading-none tabular-nums text-foreground">
          {rho === null ? "0%" : `${Math.round(rho * 100)}%`}
        </span>
        <span className="text-[13px] text-muted">reversible</span>
      </div>
      <div className="min-w-0 sm:border-l sm:border-border sm:pl-4">
        <div className="text-[12.5px] font-medium text-foreground">Reversibility ratio</div>
        <p className="mt-0.5 max-w-xl text-[12px] leading-snug text-muted">
          Share of action types that can be undone automatically.
        </p>
      </div>
    </div>
  );
}

function previewArgs(inputs: Record<string, unknown> | undefined): string {
  if (!inputs) return "";
  return Object.entries(inputs)
    .filter(([k, v]) => v !== undefined && v !== null && k !== "note")
    .slice(0, 2)
    .map(([k, v]) => `${k}=${fmtArg(v)}`)
    .join(", ");
}
function fmtArg(v: unknown): string {
  if (typeof v === "string") return v.length > 16 ? `${v.slice(0, 15)}…` : v;
  if (typeof v === "object") return "…";
  return String(v);
}
function fmtRev(ts: string): string {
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

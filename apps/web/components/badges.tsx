"use client";

import { Check, ShieldWarning } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

export type Status = "completed" | "failed" | "pending" | "blocked";

const DOT: Record<Status, string> = {
  completed: "bg-verified",
  failed: "bg-failed",
  blocked: "bg-blocked",
  pending: "bg-pending",
};

/**
 * Status badge — Supabase-style: a neutral, bordered chip whose only color is a
 * small leading dot. Keeps the table calm and monochrome.
 */
export function StatusBadge({ status }: { status: Status }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-1.5 py-0.5 text-[11px] font-medium capitalize text-muted">
      <span className={cn("h-1.5 w-1.5 rounded-full", DOT[status])} />
      {status}
    </span>
  );
}

export type Reversibility =
  | "idempotent"
  | "reversible"
  | "compensable"
  | "pivot"
  | "irreversible";

const REV_META: Record<Reversibility, { dot: string; label: string }> = {
  idempotent: { dot: "bg-verified", label: "Idempotent" },
  reversible: { dot: "bg-verified", label: "Reversible" },
  compensable: { dot: "bg-accent", label: "Compensable" },
  pivot: { dot: "bg-pending", label: "Pivot" },
  irreversible: { dot: "bg-muted", label: "Irreversible" },
};

/**
 * Reversibility badge — the I/R/K/X classification of an action. Same calm chip
 * as StatusBadge: a neutral bordered pill whose only color is the leading dot.
 * Idempotent/Reversible = green (free to undo), Compensable = indigo (undo runs
 * a forward inverse), Pivot = amber, Irreversible = grey.
 */
export function ReversibilityBadge({ kind }: { kind: Reversibility | null }) {
  if (!kind) return null;
  const m = REV_META[kind];
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-1.5 py-0.5 text-[11px] font-medium text-muted">
      <span className={cn("h-1.5 w-1.5 rounded-full", m.dot)} />
      {m.label}
    </span>
  );
}

/**
 * Verified / Tampered badge — the product's signature element, recomputed from
 * the hash chain (never trusted from a flag). It must always read crisp and at
 * full contrast: colors transition on a flip, but the text is never blurred or
 * dropped below full opacity.
 */
export function IntegrityBadge({ valid }: { valid: boolean | null }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-semibold transition-colors duration-200 ease-out",
        valid === null && "border-border bg-surface font-medium text-muted",
        valid === true && "border-verified/30 bg-verified/10 text-verified",
        valid === false && "border-tampered/40 bg-tampered/10 text-tampered",
      )}
    >
      {valid === null ? (
        <>
          <span className="h-1.5 w-1.5 rounded-full bg-pending" />
          checking…
        </>
      ) : valid ? (
        <>
          <Check size={14} weight="bold" /> Verified
        </>
      ) : (
        <>
          <ShieldWarning size={14} weight="fill" /> Tampered
        </>
      )}
    </span>
  );
}

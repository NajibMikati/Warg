"use client";

import { useEffect, useState } from "react";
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
 * Integrity badge — the product's signature element. When it flips between
 * Verified and Tampered we crossfade with a subtle blur so it reads as one
 * smooth change, not two states swapping.
 */
export function IntegrityBadge({ valid }: { valid: boolean | null }) {
  const [display, setDisplay] = useState<boolean | null>(valid);
  const [blur, setBlur] = useState(false);

  useEffect(() => {
    if (valid === display) return;
    setBlur(true);
    const swap = setTimeout(() => setDisplay(valid), 110);
    const clear = setTimeout(() => setBlur(false), 230);
    return () => {
      clearTimeout(swap);
      clearTimeout(clear);
    };
  }, [valid, display]);

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-semibold transition-[filter,opacity] duration-200 ease-out",
        blur ? "opacity-70 blur-[2px]" : "opacity-100 blur-0",
        display === null && "border-border bg-surface font-medium text-muted",
        // Integrity is the hero — Verified reads clearly green, not faded.
        display === true && "border-verified/30 bg-verified/10 text-verified",
        display === false && "border-tampered/40 bg-tampered/10 text-tampered",
      )}
    >
      {display === null ? (
        <>
          <span className="h-1.5 w-1.5 rounded-full bg-pending" />
          checking…
        </>
      ) : display ? (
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

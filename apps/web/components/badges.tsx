"use client";

import { useEffect, useState } from "react";
import { Check, ShieldAlert } from "lucide-react";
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
        "inline-flex items-center gap-1.5 rounded-md border px-1.5 py-0.5 text-[11px] font-medium transition-[filter,opacity] duration-200 ease-out",
        blur ? "opacity-70 blur-[2px]" : "opacity-100 blur-0",
        display === null && "border-border bg-surface text-muted",
        display === true && "border-border bg-surface text-muted",
        // Tampered is the one place we let color shout.
        display === false && "border-tampered/30 bg-tampered/10 text-tampered",
      )}
    >
      {display === null ? (
        <>
          <span className="h-1.5 w-1.5 rounded-full bg-pending" />
          checking…
        </>
      ) : display ? (
        <>
          <Check className="h-3 w-3 text-verified" strokeWidth={2.5} /> Verified
        </>
      ) : (
        <>
          <ShieldAlert className="h-3 w-3" strokeWidth={2.5} /> Tampered
        </>
      )}
    </span>
  );
}

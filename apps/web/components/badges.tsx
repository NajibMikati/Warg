"use client";

import { useEffect, useState } from "react";
import { Check, ShieldAlert } from "lucide-react";
import { cn } from "@/lib/utils";

export type Status = "completed" | "failed" | "pending" | "blocked";

const STATUS_STYLES: Record<Status, string> = {
  completed: "text-verified bg-verified/10",
  failed: "text-failed bg-failed/10",
  blocked: "text-blocked bg-blocked/10",
  pending: "text-pending bg-pending/10",
};

/** Status pill — pill-shaped is fine for badges; vivid semantic color + dot. */
export function StatusBadge({ status }: { status: Status }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium capitalize",
        STATUS_STYLES[status],
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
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
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium transition-[filter,opacity] duration-200 ease-out",
        blur ? "opacity-70 blur-[2px]" : "opacity-100 blur-0",
        display === null && "text-muted bg-foreground/5",
        display === true && "text-verified bg-verified/10",
        display === false &&
          "text-tampered bg-tampered/10 ring-1 ring-tampered/40 font-semibold",
      )}
    >
      {display === null ? (
        "checking…"
      ) : display ? (
        <>
          <Check className="h-3 w-3" strokeWidth={2.5} /> Verified
        </>
      ) : (
        <>
          <ShieldAlert className="h-3 w-3" strokeWidth={2.5} /> Tampered
        </>
      )}
    </span>
  );
}

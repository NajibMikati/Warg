"use client";

/*
 * Segmented — a small set of mutually-exclusive options on one hairline track
 * (DESIGN.md §4/§8, PRIMITIVES.md). The active segment is the inset highlight WASH
 * (the same token used by Menu rows), floating inside the track. Used by the
 * time-range control (24h / 7d / 30d) and any other small either/or choice.
 */

import { cn } from "@/lib/utils";
import { SELECTED_WASH } from "./wash";

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
  className,
}: {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: React.ReactNode }[];
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn(
        "inline-flex items-center gap-px rounded-[8px] border border-border bg-surface p-0.5",
        className,
      )}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "h-7 rounded-[6px] px-2.5 text-[12.5px] outline-none",
              "transition-transform duration-[120ms] motion-safe:active:scale-[0.98]",
              "focus-visible:ring-2 focus-visible:ring-accent/50",
              active ? cn(SELECTED_WASH, "text-foreground") : "text-muted hover:text-foreground",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

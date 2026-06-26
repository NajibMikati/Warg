"use client";

/*
 * Toggle — boolean switch (DESIGN.md §4, PRIMITIVES.md, LINEAR-FORENSICS.md §4).
 * on = accent fill, knob right; off = grey track, knob left. Same indigo = "active".
 * Motion collapses under prefers-reduced-motion.
 */

import { cn } from "@/lib/utils";

export function Toggle({
  checked,
  onChange,
  disabled,
  ariaLabel,
  className,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-[18px] w-[30px] shrink-0 items-center rounded-full outline-none",
        "transition-colors duration-200 motion-reduce:transition-none",
        "focus-visible:ring-2 focus-visible:ring-accent/50",
        checked ? "bg-accent" : "bg-foreground/20",
        disabled && "cursor-default opacity-50",
        className,
      )}
    >
      <span
        className={cn(
          "inline-block h-[14px] w-[14px] rounded-full bg-white",
          "shadow-[0_1px_2px_rgb(16_18_29_/_0.25)]",
          "transition-transform duration-200 motion-reduce:transition-none",
          checked ? "translate-x-[14px]" : "translate-x-[2px]",
        )}
      />
    </button>
  );
}

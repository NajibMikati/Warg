"use client";

/*
 * Pill — the closed-state trigger and display chip for the selector family
 * (DESIGN.md §4, PRIMITIVES.md, LINEAR-FORENSICS.md §4). rounded-full, hairline.
 *
 *   trigger : glyph/label + caret; the closed form of a Menu — opens MenuPopover.
 *   label   : a colored DOT + neutral text (color redundant with the text, never sole).
 *             This REPLACES filled-background status pills — status is a dot + text.
 *   toggle  : multi-select property chip; filled = on, outlined = off.
 *
 * `trigger` and `toggle` forward their ref so Radix Popover/Trigger `asChild` works.
 */

import { forwardRef, type ReactNode } from "react";
import { CaretDown } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

const PRESS = "transition-transform duration-[120ms] motion-safe:active:scale-[0.98]";

/** trigger — opens a Menu. Hairline, neutral until set. */
export const PillTrigger = forwardRef<
  HTMLButtonElement,
  {
    label: ReactNode;
    leading?: ReactNode;
    /** Hide the trailing caret (e.g. icon-only). */
    noCaret?: boolean;
    className?: string;
  } & React.ButtonHTMLAttributes<HTMLButtonElement>
>(function PillTrigger({ label, leading, noCaret, className, ...rest }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      className={cn(
        "inline-flex h-7 items-center gap-1.5 rounded-full border border-border bg-transparent pl-2.5 pr-2 text-[12.5px] text-secondary outline-none",
        "hover:border-border-strong hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50",
        PRESS,
        className,
      )}
      {...rest}
    >
      {leading != null && <span className="flex items-center">{leading}</span>}
      <span className="truncate">{label}</span>
      {!noCaret && <CaretDown size={12} className="text-faint" />}
    </button>
  );
});

/** label — a display chip: colored dot + neutral text. */
export function PillLabel({
  label,
  dotClassName,
  className,
}: {
  label: ReactNode;
  /** A status text/bg color class, e.g. "bg-verified". */
  dotClassName?: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1.5 rounded-full border border-border px-2 text-[12px] text-secondary",
        className,
      )}
    >
      {dotClassName && <span className={cn("h-1.5 w-1.5 rounded-full", dotClassName)} />}
      <span className="truncate">{label}</span>
    </span>
  );
}

/** toggle — multi-select property chip. filled = on, outlined = off. */
export const PillToggle = forwardRef<
  HTMLButtonElement,
  {
    label: ReactNode;
    leading?: ReactNode;
    on?: boolean;
    className?: string;
  } & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "aria-pressed">
>(function PillToggle({ label, leading, on, className, ...rest }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      aria-pressed={on}
      className={cn(
        "inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[12.5px] outline-none",
        "focus-visible:ring-2 focus-visible:ring-accent/50",
        PRESS,
        on
          ? "border border-transparent bg-foreground/[0.08] text-foreground"
          : "border border-border text-muted hover:text-foreground",
        className,
      )}
      {...rest}
    >
      {leading != null && <span className="flex items-center">{leading}</span>}
      <span className="truncate">{label}</span>
    </button>
  );
});

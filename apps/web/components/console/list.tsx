/*
 * LIST & ROW GRAMMAR — the one way lists/tables are composed in the console.
 *
 * A row is NOT a column grid. It is one flex container with two zones:
 *   • Identity  — left, flex-grow + min-w-0, truncates when space is tight.
 *   • Props     — right, flex-shrink-0 + flex-wrap, self-contained chips that
 *                 hold firm and never squeeze.
 * The identity gives way; the metadata stays put. No border-r cell dividers, no
 * fixed grid-cols box-per-cell, no dead index column, no chevron. The single
 * affordance is a whisper wash on the whole-row target. Rows reflow themselves:
 * horizontal on lg+, stacked vertical below. See DESIGN.md "List & row grammar".
 *
 * Density rhythm (pick once, everywhere): min-h-11 (44px), py-3, px-4, text-13,
 * identity↔props gap-3, within-props gap-x-3 gap-y-1.5.
 * Wash: hover ~4% (foreground/0.04), selected ~6% accent (accent/0.06 + left edge).
 */

import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** The list container: a flat card with hairline separators between rows. The
 *  ONLY row separator is this single bottom hairline (divide-y) — never per-cell. */
export function ListView({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "divide-y divide-border overflow-hidden rounded-lg border border-border bg-card",
        className,
      )}
    >
      {children}
    </div>
  );
}

const ROW_BASE =
  "flex min-h-11 border-l-2 px-4 py-3 text-[13px] outline-none transition-colors duration-100 ease-out";

/** One row. Polymorphic by intent: `href` navigates (anchor), `onClick` selects
 *  (button), neither is a static row. Wash is the only affordance — no chevron. */
export function ListRow({
  href,
  onClick,
  selected,
  ariaCurrent,
  stack,
  className,
  children,
}: {
  href?: string;
  onClick?: () => void;
  /** Persistent selection (list-beside-pane pages). Adds accent wash + left edge. */
  selected?: boolean;
  ariaCurrent?: boolean;
  /** Force the stacked (vertical) layout at every width — for fixed-narrow rails
   *  (e.g. the Approvals triage column) that never get the horizontal treatment. */
  stack?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const interactive = Boolean(href || onClick);
  const cls = cn(
    ROW_BASE,
    stack ? "flex-col gap-2" : "flex-col gap-2 lg:flex-row lg:items-center lg:gap-3",
    selected
      ? "border-l-accent bg-accent/[0.06]"
      : cn(
          "border-l-transparent",
          interactive &&
            "cursor-pointer hover:bg-foreground/[0.04] focus-visible:bg-foreground/[0.06] active:bg-foreground/[0.06]",
        ),
    className,
  );
  if (href) {
    return (
      <Link href={href} aria-current={ariaCurrent} className={cls}>
        {children}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} aria-current={ariaCurrent} className={cn(cls, "text-left")}>
        {children}
      </button>
    );
  }
  return <div className={cls}>{children}</div>;
}

/** Left zone: the flexing identity. Grows, then truncates. */
export function ListIdentity({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("flex min-w-0 flex-1 items-center gap-2", className)}>{children}</div>;
}

/** Right zone: firm property chips. Shrink-0, wrap, constant gap. */
export function ListProps({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5", className)}>
      {children}
    </div>
  );
}

/** A self-contained, self-labelling property chip — flat (borderless), mono only
 *  for the machine value. `priority` controls what survives the narrow squeeze. */
export function Prop({
  children,
  priority = "always",
  mono,
  className,
}: {
  children: ReactNode;
  priority?: "always" | "md" | "lg";
  mono?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        priority === "lg"
          ? "hidden lg:inline-flex"
          : priority === "md"
            ? "hidden md:inline-flex"
            : "inline-flex",
        "items-center gap-1 text-[12px]",
        mono && "font-mono tabular-nums",
        className,
      )}
    >
      {children}
    </span>
  );
}

"use client";

/*
 * LIST & ROW GRAMMAR — the one way lists/tables are composed in the console
 * (DESIGN.md §4, PRIMITIVES.md step 3, LINEAR-FORENSICS.md §4).
 *
 * A row is NOT a column grid. It is one flex container with two zones:
 *   • Identity  — left, flex-grow + min-w-0, truncates when space is tight.
 *   • Props     — right, flex-shrink-0 + flex-wrap, self-contained chips that
 *                 hold firm and never squeeze.
 * The identity gives way; the metadata stays put. No card around the list, no
 * per-row divider lines, no border-r cells, no dead index column, no chevron —
 * rows sit on the page and are separated by RHYTHM, not rules (Linear). The single
 * affordance is an inset rounded wash on the whole-row target. Rows reflow:
 * horizontal on lg+, stacked below.
 *
 * Rhythm: default ~42px (py-2), `dense` ~34px (py-1.5) for grouped lists. text-13;
 * identity↔props gap-3, within-props gap-x-3 gap-y-1.5.
 * Wash (components/console/wash.ts): hover foreground/[0.04]; selected (persistent,
 * list-beside-pane) accent/[0.08]. Inset rounded-md — floats, no left edge.
 */

import Link from "next/link";
import type { ReactNode } from "react";
import { CaretRight } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

/** The list container: a plain vertical stack on the page ground — NO card, NO
 *  border, NO per-row dividers. Separation is rhythm + the row wash. */
export function ListView({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("flex flex-col", className)}>{children}</div>;
}

// w-full so a row ALWAYS spans its container — even when it is a <button> wrapped
// in a non-flex block (e.g. the deep-dive timeline wraps each row to host an
// inline-expand). Without it, a display:flex <button> sizes to its content and a
// row "fills only half" the column. Direct children of ListView already stretch;
// this just makes it robust everywhere.
const ROW_BASE =
  "flex w-full rounded-md px-2 text-[13px] outline-none transition-colors duration-100 ease-out";

/** One row. Polymorphic by intent: `href` navigates (anchor), `onClick` selects
 *  (button), neither is a static row. The wash is the only affordance — no chevron,
 *  no border, no left edge. */
export function ListRow({
  id,
  href,
  onClick,
  selected,
  ariaCurrent,
  dense,
  stack,
  className,
  children,
}: {
  /** Optional DOM id — lets a list scroll a selected row back into view. */
  id?: string;
  href?: string;
  onClick?: () => void;
  /** Persistent selection (list-beside-pane pages): accent wash, no left edge. */
  selected?: boolean;
  ariaCurrent?: boolean;
  /** ~34px denser rhythm for grouped instance rows (e.g. Approvals). */
  dense?: boolean;
  /** Force the stacked (vertical) layout at every width — for fixed-narrow rails
   *  (e.g. the Approvals triage column) that never get the horizontal treatment. */
  stack?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const interactive = Boolean(href || onClick);
  const cls = cn(
    ROW_BASE,
    dense ? "min-h-[34px] py-1.5" : "min-h-[42px] py-2",
    // lg:items-start (not center) so a row's primary line keeps a constant
    // baseline whether or not it carries a sub-line. Identity + props each define
    // a 24px first-line band (below) that their content centers in, so single and
    // two-line rows line up across the list instead of drifting.
    stack ? "flex-col gap-1.5" : "flex-col gap-1.5 lg:flex-row lg:items-start lg:gap-3",
    selected
      ? "bg-accent/[0.08] text-foreground"
      : interactive &&
          "cursor-pointer hover:bg-foreground/[0.04] focus-visible:bg-foreground/[0.04] active:bg-foreground/[0.04]",
    className,
  );
  if (href) {
    return (
      <Link id={id} href={href} aria-current={ariaCurrent} className={cls}>
        {children}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button id={id} type="button" onClick={onClick} aria-current={ariaCurrent} className={cn(cls, "text-left")}>
        {children}
      </button>
    );
  }
  return <div id={id} className={cls}>{children}</div>;
}

/** A quiet group header — say global facts once (DESIGN.md §4 grouping). A label +
 *  optional count + a disclosure triangle, sitting on the page (NO box). Pass
 *  `onToggle` to make it collapsible; omit it for a static (always-open) header.
 *  `support` adds a second, muted "global facts" line under the label (the
 *  two-register grouping form — e.g. "27 held · $45–$110 · caught by …").
 *  `children` is the right-aligned trailing slot (e.g. a trust chip, group action). */
export function ListGroupHeader({
  label,
  support,
  count,
  open = true,
  onToggle,
  prominent,
  children,
  className,
}: {
  label: ReactNode;
  support?: ReactNode;
  count?: number;
  open?: boolean;
  onToggle?: () => void;
  /** The group line is the PRIMARY element on the screen (e.g. Approvals triage):
   *  a larger/heavier lead that wins over the instance rows beneath it. */
  prominent?: boolean;
  children?: ReactNode;
  className?: string;
}) {
  const inner = (
    <>
      {onToggle && (
        <CaretRight
          size={prominent ? 13 : 12}
          weight="bold"
          className={cn(
            "shrink-0 text-faint transition-transform duration-150",
            support && "mt-1",
            open && "rotate-90",
          )}
        />
      )}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-center gap-2">
          <span
            className={cn(
              "truncate text-foreground",
              prominent ? "text-[15px] font-semibold" : "text-[13px] font-medium",
            )}
          >
            {label}
          </span>
          {count != null && (
            <span className="shrink-0 tabular-nums text-[12px] text-muted">{count}</span>
          )}
        </span>
        {support && (
          <span className={cn("truncate text-muted", prominent ? "mt-0.5 text-[12.5px]" : "text-[12px]")}>
            {support}
          </span>
        )}
      </span>
      {children && (
        <span className={cn("flex shrink-0 items-center gap-2", support && "mt-0.5")}>{children}</span>
      )}
    </>
  );
  const base = cn(
    "flex gap-2 rounded-md px-2 py-1.5 text-left",
    prominent ? "min-h-[40px]" : "min-h-[34px]",
    support ? "items-start" : "items-center",
  );
  if (onToggle) {
    return (
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={cn(base, "outline-none hover:bg-foreground/[0.04] focus-visible:bg-foreground/[0.04]", className)}
      >
        {inner}
      </button>
    );
  }
  return <div className={cn(base, className)}>{inner}</div>;
}

/** Left zone: the flexing identity. Grows, then truncates. Holds the 24px
 *  first-line band so a single-line identity centers on the same baseline the
 *  props sit on (the row is top-aligned, see ListRow). */
export function ListIdentity({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-1 items-center gap-2 lg:min-h-[24px]", className)}>
      {children}
    </div>
  );
}

/** Right zone: firm property chips. Shrink-0, wrap, constant gap. The 24px band
 *  keeps the chips centered on the primary line in a top-aligned row. */
export function ListProps({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 lg:min-h-[24px]",
        className,
      )}
    >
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

"use client";

/*
 * Select — field + label-left + chevron-right; hairline; opens the Menu primitive
 * (DESIGN.md §4, PRIMITIVES.md, LINEAR-FORENSICS.md §4). The field is an inset well;
 * the dropdown is a MenuPopover, so a Select is just "a Menu with a field trigger".
 */

import { useState, type ReactNode } from "react";
import { CaretDown } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { MenuPopover } from "./menu";

export function Select({
  label,
  value,
  placeholder = "Select…",
  children,
  searchable = true,
  align = "start",
  className,
}: {
  /** Quiet label rendered inside the field, left of the value. */
  label?: string;
  /** Current value display (Inter). */
  value?: ReactNode;
  placeholder?: string;
  /** MenuGroup / MenuItem children. */
  children: ReactNode;
  searchable?: boolean;
  align?: "start" | "center" | "end";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <MenuPopover
      open={open}
      onOpenChange={setOpen}
      align={align}
      searchable={searchable}
      trigger={
        <button
          type="button"
          className={cn(
            "flex h-9 items-center gap-2 rounded-[8px] border border-border bg-inset px-3 text-[13px] outline-none",
            "hover:border-border-strong focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30",
            "data-[state=open]:border-accent",
            className,
          )}
        >
          {label && <span className="shrink-0 text-muted">{label}</span>}
          <span className={cn("flex-1 truncate text-left", value != null ? "text-foreground" : "text-faint")}>
            {value ?? placeholder}
          </span>
          <CaretDown size={12} className="shrink-0 text-faint" />
        </button>
      }
    >
      {children}
    </MenuPopover>
  );
}

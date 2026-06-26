"use client";

/*
 * Menu — warg's ONE selector primitive (DESIGN.md §4, PRIMITIVES.md, LINEAR-FORENSICS.md §3).
 *
 * A single menu BODY (search-first input + hairline-separated semantic groups + rows with
 * the trailing-meta grammar + ✓ selected + ▸ submenu + destructive-isolated-last) is
 * rendered into two thin WRAPPERS:
 *   - MenuPopover     → anchored (selectors, context menus, workspace switcher) via Radix Popover
 *   - CommandPalette  → centered (⌘K) via Radix Dialog
 * The body is the SAME component in both — never forked into anchored-menu vs palette-menu.
 *
 * Built on cmdk (headless / unstyled) for type-to-filter + keyboard nav; every surface is
 * styled to warg tokens. The inset highlight wash (wash.ts) is the hover/active state, inset
 * from the container edge so it floats and never touches the border.
 */

import { useState, type ReactNode } from "react";
import { Command } from "cmdk";
import * as Popover from "@radix-ui/react-popover";
import * as Dialog from "@radix-ui/react-dialog";
import { CaretRight, Check } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { HOVER_WASH_ACTIVE } from "./wash";

/* One soft neutral shadow — allowed only because menus genuinely float (DESIGN.md §6). */
const FLOAT_SHADOW = "shadow-[0_10px_34px_-8px_rgb(16_18_29_/_0.22)]";

/* The ONE menu container chrome — shared by both wrappers so the Popover and the
   Dialog are visually identical (border / radius / surface / shadow). Only the
   positioning + size differ per wrapper. */
const MENU_CONTAINER = "overflow-hidden rounded-[10px] border border-border bg-card " + FLOAT_SHADOW;

/* Open/close animation; collapses under prefers-reduced-motion. */
const POP_ANIM =
  "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-[0.98] " +
  "data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-[0.98] " +
  "duration-150 motion-reduce:animate-none";

// ─────────────────────────────────────────────────────────────────────────────
// Trailing-meta grammar (LINEAR-FORENSICS §3): key-chip | numeric | chord | submenu
//                                              | inline value | ✓ selected
// ─────────────────────────────────────────────────────────────────────────────

export type Trailing =
  | { kind: "key"; keys: string } // single-key chip, e.g. "S"
  | { kind: "numeric"; value: string } // quick-key, e.g. "1"
  | { kind: "chord"; text: string } // chord as plain text, e.g. "P then S"
  | { kind: "submenu" } // ▸ opens right
  | { kind: "value"; value: string } // inline current value (muted)
  | { kind: "check"; selected: boolean }; // ✓ when chosen

function TrailingMeta({ meta }: { meta: Trailing }) {
  switch (meta.kind) {
    case "key":
      return (
        <kbd className="rounded border border-border bg-surface px-1 py-px font-sans text-[10px] font-medium text-faint">
          {meta.keys}
        </kbd>
      );
    case "numeric":
      return <span className="tabular-nums text-[11px] text-faint">{meta.value}</span>;
    case "chord":
      return <span className="text-[11px] text-faint">{meta.text}</span>;
    case "submenu":
      return <CaretRight size={12} weight="bold" className="text-faint" />;
    case "value":
      return <span className="text-[12px] text-muted">{meta.value}</span>;
    case "check":
      return meta.selected ? (
        <Check size={14} weight="bold" className="text-accent" />
      ) : (
        <span aria-hidden className="block h-[14px] w-[14px]" />
      );
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// The menu BODY — identical inside Popover and Dialog.
// ─────────────────────────────────────────────────────────────────────────────

export function Menu({
  searchable = true,
  placeholder = "Search…",
  shortcut,
  emptyText = "No results.",
  className,
  children,
}: {
  /** Show the search-first header input (off for tiny context menus). */
  searchable?: boolean;
  placeholder?: string;
  /** Right-aligned hint inside the input row (e.g. "⌘K"). */
  shortcut?: string;
  emptyText?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Command
      className={cn(
        "flex max-h-[min(420px,60vh)] w-full flex-col overflow-hidden font-sans text-[13px] text-secondary",
        className,
      )}
    >
      {searchable && (
        <div className="flex items-center gap-2 border-b border-border px-3">
          <Command.Input
            placeholder={placeholder}
            /* The container is the focus surface; the input stays quiet in BOTH
               wrappers. focus-visible:outline-none overrides the global accent
               ring (globals.css) that otherwise fires on the Dialog's
               programmatic focus and makes the palette look like a different
               component. */
            className="h-9 flex-1 bg-transparent text-[13px] text-foreground caret-accent outline-none focus:outline-none focus-visible:outline-none placeholder:text-faint"
          />
          {shortcut && (
            <kbd className="rounded border border-border bg-surface px-1 py-px text-[10px] font-medium text-faint">
              {shortcut}
            </kbd>
          )}
        </div>
      )}
      <Command.List className="overflow-y-auto overscroll-contain p-1">
        <Command.Empty className="px-2 py-6 text-center text-[12px] text-muted">
          {emptyText}
        </Command.Empty>
        {children}
      </Command.List>
    </Command>
  );
}

/** A semantic cluster with a quiet sentence-case heading (never all-caps/tracked). */
export function MenuGroup({
  heading,
  children,
  className,
}: {
  heading?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Command.Group
      heading={heading}
      className={cn(
        "[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-2",
        "[&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-normal [&_[cmdk-group-heading]]:text-muted",
        className,
      )}
    >
      {children}
    </Command.Group>
  );
}

/** Hairline divider between semantic groups (destructive isolated last). */
export function MenuSeparator() {
  return <Command.Separator className="my-1 h-px bg-border" />;
}

export function MenuItem({
  label,
  value,
  leading,
  trailing,
  destructive,
  disabled,
  onSelect,
  className,
}: {
  label: string;
  /** Filter/search token; defaults to the label. */
  value?: string;
  /** A StatusGlyph or 16px icon. */
  leading?: ReactNode;
  trailing?: Trailing;
  destructive?: boolean;
  disabled?: boolean;
  onSelect?: () => void;
  className?: string;
}) {
  return (
    <Command.Item
      value={value ?? label}
      disabled={disabled}
      onSelect={onSelect}
      className={cn(
        "flex h-9 cursor-pointer select-none items-center gap-3 rounded-md px-2 outline-none",
        HOVER_WASH_ACTIVE,
        "data-[disabled=true]:cursor-default data-[disabled=true]:opacity-40",
        destructive
          ? "text-tampered data-[selected=true]:text-tampered"
          : "text-secondary data-[selected=true]:text-foreground",
        className,
      )}
    >
      {leading != null && <span className="flex h-4 w-4 shrink-0 items-center justify-center">{leading}</span>}
      <span className="flex-1 truncate">{label}</span>
      {trailing && (
        <span className="flex shrink-0 items-center">
          <TrailingMeta meta={trailing} />
        </span>
      )}
    </Command.Item>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// WRAPPER 1 — anchored. Powers Pill triggers, Select, context menus, switcher.
// ─────────────────────────────────────────────────────────────────────────────

export function MenuPopover({
  trigger,
  children,
  open,
  onOpenChange,
  side = "bottom",
  align = "start",
  sideOffset = 6,
  searchable = true,
  placeholder,
  shortcut,
  className,
}: {
  trigger: ReactNode;
  children: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  side?: "top" | "right" | "bottom" | "left";
  align?: "start" | "center" | "end";
  sideOffset?: number;
  searchable?: boolean;
  placeholder?: string;
  shortcut?: string;
  className?: string;
}) {
  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Trigger asChild>{trigger}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side={side}
          align={align}
          sideOffset={sideOffset}
          className={cn("z-50", MENU_CONTAINER, POP_ANIM, className)}
          style={{ minWidth: "max(220px, var(--radix-popover-trigger-width))" }}
        >
          <Menu searchable={searchable} placeholder={placeholder} shortcut={shortcut}>
            {children}
          </Menu>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** A submenu row — opens the same Menu primitive to the right (recursive composition). */
export function SubMenu({
  label,
  leading,
  children,
}: {
  label: string;
  leading?: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <MenuPopover
      open={open}
      onOpenChange={setOpen}
      side="right"
      align="start"
      sideOffset={4}
      searchable={false}
      trigger={
        <MenuItem
          label={label}
          leading={leading}
          trailing={{ kind: "submenu" }}
          onSelect={() => setOpen(true)}
        />
      }
    >
      {children}
    </MenuPopover>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// WRAPPER 2 — centered. Powers the ⌘K command palette. Same Menu body.
// ─────────────────────────────────────────────────────────────────────────────

export function CommandPalette({
  open,
  onOpenChange,
  children,
  placeholder = "Search or run a command…",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
  placeholder?: string;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay
          className={cn(
            "fixed inset-0 z-50 bg-foreground/20",
            "data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none",
          )}
        />
        <Dialog.Content
          className={cn(
            "fixed left-1/2 top-[16%] z-50 w-[min(560px,calc(100vw-32px))] -translate-x-1/2",
            MENU_CONTAINER,
            POP_ANIM,
          )}
        >
          <Dialog.Title className="sr-only">Command palette</Dialog.Title>
          <Menu placeholder={placeholder}>{children}</Menu>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

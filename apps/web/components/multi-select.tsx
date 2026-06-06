"use client";

/*
 * MultiSelect — a bordered toolbar popover for OR-within-a-category filters
 * (Agent, Action type, Status). Mirrors the Studio toolbar look used elsewhere:
 * hairline border, indigo accent only when a selection is active, no shadow
 * beyond a soft drop on the menu. Selection is a string[]; toggling is additive
 * (each pick ORs into the category). Optional typeahead for long option sets.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { CaretUpDown, MagnifyingGlass, Check } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

export interface Option {
  value: string;
  label: string;
}

export function MultiSelect({
  label,
  icon,
  options,
  selected,
  onChange,
  searchable = false,
  mono = false,
  width = "w-56",
  emptyText = "No options",
}: {
  label: string;
  icon?: React.ReactNode;
  options: Option[];
  selected: string[];
  onChange: (next: string[]) => void;
  searchable?: boolean;
  mono?: boolean;
  width?: string;
  emptyText?: string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return needle
      ? options.filter((o) => o.label.toLowerCase().includes(needle))
      : options;
  }, [options, q]);

  const toggle = (value: string) => {
    onChange(
      selected.includes(value)
        ? selected.filter((v) => v !== value)
        : [...selected, value],
    );
  };

  const count = selected.length;
  const active = count > 0;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={cn(
          "flex h-[26px] items-center gap-1.5 rounded-md border bg-card pl-2 pr-1.5 text-[12px] outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-accent/50",
          active
            ? "border-accent/40 bg-accent/[0.06] text-accent"
            : "border-border text-muted hover:border-border-strong hover:text-foreground",
        )}
      >
        {icon && <span className="shrink-0">{icon}</span>}
        <span className="whitespace-nowrap">{label}</span>
        {active && (
          <span className="grid h-[15px] min-w-[15px] place-items-center rounded bg-accent/15 px-1 text-[10px] font-medium tabular-nums text-accent">
            {count}
          </span>
        )}
        <CaretUpDown size={13} className="shrink-0 opacity-70" />
      </button>

      {open && (
        <div
          role="listbox"
          aria-multiselectable="true"
          className={cn(
            "absolute left-0 top-[30px] z-40 overflow-hidden rounded-md border border-border bg-card shadow-[0_8px_28px_-6px_rgba(0,0,0,0.18)]",
            width,
          )}
        >
          {searchable && (
            <div className="flex items-center gap-1.5 border-b border-border px-2.5 py-2">
              <MagnifyingGlass size={14} className="shrink-0 text-muted" />
              <input
                autoFocus
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={`Search ${label.toLowerCase()}…`}
                className="h-5 w-full bg-transparent text-[12.5px] outline-none placeholder:text-muted"
              />
            </div>
          )}
          <div className="max-h-64 overflow-auto py-1">
            {filtered.length === 0 ? (
              <div className="px-3 py-3 text-center text-[12px] text-muted">{emptyText}</div>
            ) : (
              filtered.map((o) => {
                const on = selected.includes(o.value);
                return (
                  <button
                    key={o.value}
                    type="button"
                    role="option"
                    aria-selected={on}
                    onClick={() => toggle(o.value)}
                    className={cn(
                      "flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[12.5px] outline-none transition-colors duration-100",
                      on
                        ? "text-accent"
                        : "text-foreground [@media(hover:hover)and(pointer:fine)]:hover:bg-foreground/[0.04]",
                    )}
                  >
                    <span
                      className={cn(
                        "grid h-[15px] w-[15px] shrink-0 place-items-center rounded-[4px] border transition-colors duration-100",
                        on ? "border-accent bg-accent text-white" : "border-border-strong",
                      )}
                    >
                      {on && <Check size={11} weight="bold" />}
                    </span>
                    <span className={cn("flex-1 truncate", mono && "font-mono text-[12px]")}>
                      {o.label}
                    </span>
                  </button>
                );
              })
            )}
          </div>
          {active && (
            <div className="border-t border-border px-2.5 py-1.5">
              <button
                type="button"
                onClick={() => onChange([])}
                className="text-[11.5px] text-muted outline-none transition-colors hover:text-foreground"
              >
                Clear {label.toLowerCase()}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

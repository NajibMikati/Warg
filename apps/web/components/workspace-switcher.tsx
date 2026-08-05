"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CaretUpDown, Check, Plus, GearSix, BookOpen } from "@phosphor-icons/react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useWorkspace } from "@/lib/workspace";
import { cn } from "@/lib/utils";

/**
 * A small, curated set of calm jewel tones for the default (no-emoji) workspace
 * mark. A flat grey initial reads cheap; a deterministic COLORED monogram (the
 * Linear/Slack/Notion pattern) reads like a real identity. Hues lean cool to sit
 * quietly beside the indigo accent — identity color, never status color.
 */
const MARK_COLORS = [
  "#5B5BD6", // indigo (accent family)
  "#4056C7", // deep blue
  "#3E7BC7", // azure
  "#2E9A8E", // teal
  "#6E56CF", // violet
  "#9A5CB4", // orchid
  "#4E7A5B", // moss
  "#B0637E", // dusty rose
];

/** Stable hash → palette index, so a workspace always mints the same color. */
export function workspaceMarkColor(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return MARK_COLORS[h % MARK_COLORS.length]!;
}

/** First user-perceived character (grapheme) of a string — "" when blank. */
export function firstGrapheme(s: string): string {
  const t = s.trim();
  if (!t) return "";
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const it = new Intl.Segmenter().segment(t)[Symbol.iterator]().next();
    return it.done ? "" : it.value.segment;
  }
  return Array.from(t)[0] ?? "";
}

/**
 * The workspace mark — the emoji icon if set (on a quiet inset tile), otherwise a
 * deterministic colored monogram of the name initial. Size/text is driven by the
 * caller's className (e.g. "h-5 w-5 text-[11px]"). Editable in Settings → General.
 */
export function WorkspaceAvatar({
  name,
  icon,
  className,
}: {
  name: string;
  icon?: string;
  className?: string;
}) {
  // The mark is ONE glyph by contract — clamp whatever was stored to its first
  // grapheme (an emoji is often several code units; a pasted word is not a mark).
  const glyph = firstGrapheme(icon ?? "");
  if (glyph) {
    return (
      <span
        className={cn(
          "grid shrink-0 place-items-center overflow-hidden rounded-control bg-inset font-normal leading-none ring-1 ring-inset ring-border/60",
          className,
        )}
      >
        {glyph}
      </span>
    );
  }
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center rounded-control font-semibold leading-none text-white",
        "shadow-[inset_0_1px_0_rgb(255_255_255_/_0.25)] ring-1 ring-inset ring-black/[0.06]",
        className,
      )}
      style={{ backgroundColor: workspaceMarkColor(name || "?") }}
    >
      {(name || "?").slice(0, 1).toUpperCase()}
    </span>
  );
}

/**
 * Workspace switcher in the sidebar header (Linear pattern): the active workspace
 * (icon + name) opens a popover listing every workspace (check on the active one),
 * plus Settings / Docs / New workspace — the destinations Linear keeps in the name
 * menu rather than the nav.
 */
export function WorkspaceSwitcher() {
  const { workspace, workspaces, switchTo } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className={cn(
          "flex h-7 w-full items-center gap-1.5 rounded-control px-1 text-[13px] outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-accent/50",
          open ? "bg-foreground/[0.06]" : "hover:bg-foreground/[0.05]",
        )}
      >
        <WorkspaceAvatar name={workspace.name} icon={workspace.icon} className="h-5 w-5 text-[11px]" />
        <span className="min-w-0 flex-1 truncate text-left font-medium text-foreground">
          {workspace.name}
        </span>
        <CaretUpDown size={13} className="shrink-0 text-muted" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute left-0 top-[calc(100%+6px)] z-50 w-64 overflow-hidden rounded-surface border border-border bg-card shadow-xl"
        >
          <div className="px-2.5 pb-1 pt-2 text-[11px] font-medium text-faint">
            Workspaces
          </div>
          <div className="max-h-64 overflow-y-auto px-1 pb-1">
            {workspaces.map((w) => {
              const active = w.id === workspace.id;
              return (
                <button
                  key={w.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    switchTo(w.id);
                  }}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-control px-2 py-1.5 text-left text-[13px] outline-none transition-colors duration-150 focus-visible:bg-foreground/[0.05]",
                    active ? "text-foreground" : "text-secondary hover:bg-foreground/[0.04]",
                  )}
                >
                  <WorkspaceAvatar name={w.name} icon={w.icon} className="h-5 w-5 text-[11px]" />
                  <span className="min-w-0 flex-1 truncate">{w.name}</span>
                  {active && <Check size={14} weight="bold" className="shrink-0 text-accent" />}
                </button>
              );
            })}
          </div>
          <div className="h-px bg-border" />
          <div className="p-1">
            <Link
              href="/console/settings"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-[13px] text-secondary outline-none transition-colors duration-150 hover:bg-foreground/[0.04] hover:text-foreground focus-visible:bg-foreground/[0.05]"
            >
              <GearSix size={15} className="shrink-0 text-muted" />
              Settings
            </Link>
            <a
              href="/docs"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-[13px] text-secondary outline-none transition-colors duration-150 hover:bg-foreground/[0.04] hover:text-foreground focus-visible:bg-foreground/[0.05]"
            >
              <BookOpen size={15} className="shrink-0 text-muted" />
              Docs
            </a>
          </div>
          <div className="h-px bg-border" />
          <div className="p-1">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                setCreating(true);
              }}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] text-secondary outline-none transition-colors duration-150 hover:bg-foreground/[0.04] hover:text-foreground focus-visible:bg-foreground/[0.05]"
            >
              <Plus size={15} className="shrink-0 text-muted" />
              New workspace
            </button>
          </div>
        </div>
      )}

      <NewWorkspaceDialog open={creating} onOpenChange={setCreating} />
    </div>
  );
}

function NewWorkspaceDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { add } = useWorkspace();
  const [name, setName] = useState("");

  useEffect(() => {
    if (open) setName("");
  }, [open]);

  const submit = () => {
    if (!name.trim()) return;
    add(name);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm p-5">
        <DialogTitle className="text-[15px] font-semibold tracking-tight text-foreground">
          New workspace
        </DialogTitle>
        <DialogDescription className="mt-1 text-[13px] text-muted">
          A fresh, empty scope for another agent fleet. You can switch between
          workspaces any time.
        </DialogDescription>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="mt-4 flex flex-col gap-3"
        >
          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-medium text-secondary">Name</span>
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Loom EU"
              className="h-9 w-full rounded-control border border-border bg-background px-2.5 text-[13px] outline-none transition-colors duration-150 focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30"
            />
          </label>
          <div className="mt-1 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="h-8 rounded-control border border-border px-3 text-[13px] text-secondary outline-none transition-colors duration-150 hover:bg-foreground/[0.04] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!name.trim()}
              className="h-8 rounded-control bg-accent px-3 text-[13px] font-medium text-white outline-none transition-opacity duration-150 hover:opacity-90 focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-40"
            >
              Create workspace
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

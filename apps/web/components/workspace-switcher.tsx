"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CaretUpDown, Check, Plus, GearSix } from "@phosphor-icons/react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useWorkspace } from "@/lib/workspace";
import { cn } from "@/lib/utils";

/**
 * Supabase-style workspace switcher for the top bar: the active workspace name
 * opens a popover listing every workspace (check on the active one) with a
 * "New workspace" action and a link to workspace settings.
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
          "flex h-7 items-center gap-1.5 rounded-md px-1.5 text-[13px] outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-accent/50",
          open ? "bg-foreground/[0.06]" : "hover:bg-foreground/[0.05]",
        )}
      >
        <span className="max-w-[160px] truncate text-foreground">{workspace.name}</span>
        <EnvBadge env={workspace.env} />
        <CaretUpDown size={13} className="text-muted" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute left-0 top-[calc(100%+6px)] z-50 w-64 overflow-hidden rounded-lg border border-border bg-card shadow-xl"
        >
          <div className="px-2.5 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-faint">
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
                    "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] outline-none transition-colors duration-150 focus-visible:bg-foreground/[0.05]",
                    active ? "text-foreground" : "text-secondary hover:bg-foreground/[0.04]",
                  )}
                >
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded bg-foreground/[0.07] text-[10px] font-semibold uppercase text-muted">
                    {w.name.slice(0, 1)}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{w.name}</span>
                  <EnvBadge env={w.env} />
                  {active && <Check size={14} weight="bold" className="shrink-0 text-accent" />}
                </button>
              );
            })}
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
            <Link
              href="/console/settings"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-[13px] text-secondary outline-none transition-colors duration-150 hover:bg-foreground/[0.04] hover:text-foreground focus-visible:bg-foreground/[0.05]"
            >
              <GearSix size={15} className="shrink-0 text-muted" />
              Workspace settings
            </Link>
          </div>
        </div>
      )}

      <NewWorkspaceDialog open={creating} onOpenChange={setCreating} />
    </div>
  );
}

function EnvBadge({ env }: { env: "production" | "development" }) {
  if (env === "production") {
    return (
      <span className="rounded border border-verified/40 bg-verified/10 px-1 py-px text-[9px] font-semibold uppercase tracking-wide text-verified">
        Prod
      </span>
    );
  }
  return (
    <span className="rounded border border-border bg-foreground/[0.05] px-1 py-px text-[9px] font-semibold uppercase tracking-wide text-muted">
      Dev
    </span>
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
              className="h-9 w-full rounded-md border border-border bg-background px-2.5 text-[13px] outline-none transition-colors duration-150 focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30"
            />
          </label>
          <div className="mt-1 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="h-8 rounded-md border border-border px-3 text-[13px] text-secondary outline-none transition-colors duration-150 hover:bg-foreground/[0.04] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!name.trim()}
              className="h-8 rounded-md bg-accent px-3 text-[13px] font-medium text-white outline-none transition-opacity duration-150 hover:opacity-90 focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-40"
            >
              Create workspace
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

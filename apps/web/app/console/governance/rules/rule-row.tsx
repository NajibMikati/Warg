"use client";

/*
 * RuleRow — one row of the Governance ▸ Rules list. Extracted from the page so it
 * is the single source of truth for how a guardrail renders: the console list and
 * the marketing product page import the SAME component, so any change here shows
 * up in both. The row is presentational; all behavior arrives via callbacks (the
 * marketing surface passes no-ops and renders it inside a non-interactive frame).
 */

import { useState } from "react";
import {
  DotsSixVertical,
  DotsThree,
  PencilSimple,
  CopySimple,
  Trash,
} from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { RuleSentence, relTime, type GuardRule } from "./shared";

export interface RuleStats {
  week: number;
  total: number;
  last_fired: string | null;
  spark: number[];
}

export function RuleRow({
  rule,
  index,
  stats,
  busy,
  menuOpen,
  onMenu,
  onToggle,
  onEdit,
  onDuplicate,
  onDelete,
  onDragStart,
  onDrop,
  highlight = false,
}: {
  rule: GuardRule;
  index: number;
  stats?: RuleStats;
  busy: boolean;
  menuOpen: boolean;
  onMenu: (open: boolean) => void;
  onToggle: () => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onDragStart: () => void;
  onDrop: () => void;
  /** Marketing-only: flash the row when a rule "catches" new traffic. */
  highlight?: boolean;
}) {
  const [over, setOver] = useState(false);
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={() => {
        setOver(false);
        onDrop();
      }}
      className={cn(
        "group grid grid-cols-[28px_minmax(0,1fr)_150px_160px_92px] items-center border-b border-border transition-colors duration-300",
        over || highlight ? "bg-accent/[0.05]" : "[@media(hover:hover)]:hover:bg-foreground/[0.02]",
        // Disabled rules read as "off" via the toggle and a muted background,
        // never by fading the row. Status badges must always be full-contrast.
        !rule.enabled && "bg-foreground/[0.015]",
      )}
    >
      {/* Drag handle + priority */}
      <div
        draggable
        onDragStart={onDragStart}
        className="flex h-full cursor-grab items-center justify-center text-faint active:cursor-grabbing"
        title={`Priority ${index + 1}`}
      >
        <DotsSixVertical size={15} weight="bold" className="opacity-0 transition-opacity group-hover:opacity-100" />
      </div>

      {/* Sentence */}
      <div className="min-w-0 py-3 pr-4">
        {rule.label && (
          <div className="mb-0.5 text-[11px] font-medium text-faint">{rule.label}</div>
        )}
        <RuleSentence rule={rule} />
      </div>

      {/* Scope */}
      <div className="px-2 py-3 text-[12px]">
        {rule.agent_id ? (
          <span className="font-mono text-[11.5px] text-muted">{rule.agent_id}</span>
        ) : (
          <span className="text-muted">All agents</span>
        )}
      </div>

      {/* Enforcement stats */}
      <div className="flex items-center gap-2.5 px-2 py-3">
        <Sparkline data={stats?.spark ?? []} />
        <div className="min-w-0">
          <div className="text-[12.5px] tabular-nums text-foreground">
            <span className="font-mono text-[13px] font-semibold">{stats?.week ?? 0}</span>{" "}
            <span className="text-secondary">fired this week</span>
          </div>
          <div className="text-[11px] text-faint">
            {stats?.last_fired ? `last ${relTime(stats.last_fired)} ago` : "no firings yet"}
          </div>
        </div>
      </div>

      {/* Toggle + menu */}
      <div className="relative flex items-center justify-end gap-1 px-3 py-3">
        {!rule.enabled && (
          <span className="mr-1 text-[10px] font-medium uppercase tracking-wide text-faint">Off</span>
        )}
        <Switch checked={rule.enabled} disabled={busy} onChange={onToggle} />
        <button
          onClick={() => onMenu(!menuOpen)}
          aria-label="More"
          className="grid h-7 w-7 place-items-center rounded-md text-muted outline-none transition-colors hover:bg-foreground/5 hover:text-foreground"
        >
          <DotsThree size={18} weight="bold" />
        </button>
        {menuOpen && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => onMenu(false)} />
            <div className="absolute right-3 top-11 z-50 w-36 overflow-hidden rounded-lg border border-border bg-card py-1 shadow-lg">
              <MenuItem icon={<PencilSimple size={14} />} label="Edit" onClick={onEdit} />
              <MenuItem icon={<CopySimple size={14} />} label="Duplicate" onClick={onDuplicate} />
              <MenuItem icon={<Trash size={14} />} label="Delete" danger onClick={onDelete} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function MenuItem({
  icon,
  label,
  onClick,
  danger,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12.5px] outline-none transition-colors",
        danger ? "text-tampered hover:bg-tampered/10" : "text-foreground hover:bg-foreground/[0.05]",
      )}
    >
      {icon}
      {label}
    </button>
  );
}

/** Tiny 7-bar sparkline of the last week of firings. */
export function Sparkline({ data }: { data: number[] }) {
  const max = Math.max(1, ...data);
  return (
    <div className="flex h-6 w-[52px] shrink-0 items-end gap-px" aria-hidden>
      {(data.length ? data : [0, 0, 0, 0, 0, 0, 0]).map((v, i) => (
        <span
          key={i}
          className={cn("flex-1 rounded-sm transition-[height] duration-300", v > 0 ? "bg-accent/70" : "bg-foreground/[0.08]")}
          style={{ height: `${Math.max(10, (v / max) * 100)}%` }}
        />
      ))}
    </div>
  );
}

function Switch({
  checked,
  disabled,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={onChange}
      className={cn(
        "relative inline-flex h-5 w-9 items-center rounded-full outline-none transition-colors duration-150 ease-out focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50",
        checked ? "bg-accent" : "bg-foreground/15",
      )}
    >
      <span
        className={cn(
          "inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform duration-150 ease-out",
          checked ? "translate-x-[18px]" : "translate-x-0.5",
        )}
      />
    </button>
  );
}

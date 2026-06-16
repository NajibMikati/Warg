"use client";

/*
 * GOVERNANCE → RULES — a Stripe-Radar-style guardrail ruleset.
 *
 * A dense, top-down list of rules that JUDGE agent actions that already happen
 * (warg does not build or orchestrate agents). Each row is one plain-language
 * sentence + a verdict badge, its scope, and live enforcement stats ("caught N
 * this week"). Rules evaluate top-down (first match wins) and are reorderable by
 * drag. Creating/editing opens the guided slide-in builder, which composes to
 * the SAME Policy the gateway enforces.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Plus,
  ArrowsClockwise,
  DotsSixVertical,
  DotsThree,
  PencilSimple,
  CopySimple,
  Trash,
} from "@phosphor-icons/react";
import { Skeleton } from "@/components/ui/skeleton";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";
import { RuleDrawer } from "./rule-drawer";
import { RuleSentence, relTime, type GuardRule } from "./shared";

interface RuleStats {
  week: number;
  total: number;
  last_fired: string | null;
  spark: number[];
}

export default function RulesPage() {
  const [rules, setRules] = useState<GuardRule[]>([]);
  const [stats, setStats] = useState<Record<string, RuleStats>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editing, setEditing] = useState<GuardRule | null>(null);
  const [creating, setCreating] = useState(false);
  const [menuId, setMenuId] = useState<string | null>(null);
  const dragId = useRef<string | null>(null);

  const load = useCallback(() => {
    fetch(`/api/policies?account_id=${ACCOUNT}&stats=1`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        setRules((d.policies ?? []) as GuardRule[]);
        setStats((d.stats ?? {}) as Record<string, RuleStats>);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);
  useEffect(load, [load]);

  // Deep link from the Evidence panel ("Governing rule") opens that rule once.
  const deepLinked = useRef(false);
  useEffect(() => {
    if (deepLinked.current || rules.length === 0) return;
    const id = new URLSearchParams(window.location.search).get("rule");
    if (!id) return;
    const rule = rules.find((r) => r.id === id);
    deepLinked.current = true;
    if (rule) setEditing(rule);
    // Clear the param so a refresh does not reopen it.
    const url = new URL(window.location.href);
    url.searchParams.delete("rule");
    window.history.replaceState(null, "", url.toString());
  }, [rules]);

  const toggle = async (r: GuardRule) => {
    setBusyId(r.id);
    setRules((prev) => prev.map((x) => (x.id === r.id ? { ...x, enabled: !x.enabled } : x)));
    try {
      await fetch("/api/policies", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: r.id, account_id: ACCOUNT, enabled: !r.enabled }),
      });
    } catch {
      load();
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (r: GuardRule) => {
    setMenuId(null);
    setRules((prev) => prev.filter((x) => x.id !== r.id));
    try {
      await fetch(`/api/policies?id=${encodeURIComponent(r.id)}&account_id=${ACCOUNT}`, {
        method: "DELETE",
      });
    } catch {
      load();
    }
  };

  const duplicate = async (r: GuardRule) => {
    setMenuId(null);
    try {
      await fetch("/api/policies", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          account_id: ACCOUNT,
          action_type: r.action_type,
          field: r.field,
          operator: r.operator,
          threshold: r.threshold,
          outcome: r.outcome,
          agent_id: r.agent_id,
          all: r.all ?? [],
          label: r.label ? `${r.label} (copy)` : undefined,
        }),
      });
      load();
    } catch {
      load();
    }
  };

  // ── Drag reorder ──────────────────────────────────────────────────────────
  const onDrop = async (targetId: string) => {
    const from = dragId.current;
    dragId.current = null;
    if (!from || from === targetId) return;
    const next = [...rules];
    const fromIdx = next.findIndex((r) => r.id === from);
    const toIdx = next.findIndex((r) => r.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved!);
    setRules(next);
    try {
      await fetch("/api/policies/reorder", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ account_id: ACCOUNT, order: next.map((r) => r.id) }),
      });
    } catch {
      load();
    }
  };

  const enabledCount = rules.filter((r) => r.enabled).length;

  return (
    <div className="flex h-full flex-col">
      {/* Toolbar */}
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-surface px-4">
        <span className="text-[13px] font-medium">Rules</span>
        <button
          onClick={() => setCreating(true)}
          className="ml-auto flex h-[26px] items-center gap-1.5 rounded-md bg-accent px-2.5 text-[12px] font-medium text-white outline-none transition-colors duration-150 hover:bg-accent-hover focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          <Plus size={14} weight="bold" /> New rule
        </button>
        <button
          onClick={load}
          aria-label="Refresh"
          className="grid h-[26px] w-[26px] place-items-center rounded-md border border-border bg-card text-muted outline-none transition-colors duration-150 hover:border-border-strong hover:text-foreground"
        >
          <ArrowsClockwise size={14} />
        </button>
      </div>

      {/* Intro — the mental model */}
      <div className="flex shrink-0 items-center gap-2 border-b border-border bg-accent/[0.04] px-4 py-2 text-[12px] text-muted">
        <span className="inline-flex h-4 items-center rounded bg-accent/10 px-1.5 text-[10px] font-semibold uppercase tracking-wide text-accent">
          Top-down
        </span>
        Rules are evaluated top to bottom.{" "}
        <span className="font-medium text-foreground">First match wins</span>. Drag to reorder.
      </div>

      {/* List */}
      <div className="min-h-0 flex-1 overflow-auto">
        <div className="mx-auto w-full max-w-[1100px]">
        {loading ? (
          <div className="flex flex-col">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4 border-b border-border px-4 py-3.5">
                <Skeleton className="h-4 w-72" />
                <Skeleton className="ml-auto h-4 w-24" />
              </div>
            ))}
          </div>
        ) : rules.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-20 text-center">
            <p className="text-[14px] font-medium text-foreground">No rules yet</p>
            <p className="max-w-sm text-[13px] text-muted">
              Create a guardrail. For example: block refunds over $1,000, or require approval when a
              finance agent deletes records.
            </p>
            <button
              onClick={() => setCreating(true)}
              className="mt-1 flex h-8 items-center gap-1.5 rounded-md bg-accent px-3 text-[12.5px] font-medium text-white outline-none transition-colors hover:bg-accent-hover"
            >
              <Plus size={14} weight="bold" /> New rule
            </button>
          </div>
        ) : (
          <div className="flex flex-col">
            {rules.map((r, i) => (
              <RuleRow
                key={r.id}
                rule={r}
                index={i}
                stats={stats[r.id]}
                busy={busyId === r.id}
                menuOpen={menuId === r.id}
                onMenu={(open) => setMenuId(open ? r.id : null)}
                onToggle={() => toggle(r)}
                onEdit={() => {
                  setMenuId(null);
                  setEditing(r);
                }}
                onDuplicate={() => duplicate(r)}
                onDelete={() => remove(r)}
                onDragStart={() => (dragId.current = r.id)}
                onDrop={() => onDrop(r.id)}
              />
            ))}
          </div>
        )}
        </div>
      </div>

      {/* Footer */}
      <div className="flex h-9 shrink-0 items-center justify-between border-t border-border bg-surface px-3 text-[12px] text-muted">
        <span className="tabular-nums">
          {rules.length} rule{rules.length === 1 ? "" : "s"} · {enabledCount} active
        </span>
        <span className="font-mono text-[11px] text-foreground/60">public.policies</span>
      </div>

      {(creating || editing) && (
        <RuleDrawer
          rule={editing}
          account={ACCOUNT}
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
          onSaved={() => {
            setCreating(false);
            setEditing(null);
            load();
          }}
        />
      )}
    </div>
  );
}

function RuleRow({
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
        "group grid grid-cols-[28px_minmax(0,1fr)_150px_160px_92px] items-center border-b border-border transition-colors duration-100",
        over ? "bg-accent/[0.05]" : "[@media(hover:hover)]:hover:bg-foreground/[0.02]",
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
function Sparkline({ data }: { data: number[] }) {
  const max = Math.max(1, ...data);
  return (
    <div className="flex h-6 w-[52px] shrink-0 items-end gap-px" aria-hidden>
      {(data.length ? data : [0, 0, 0, 0, 0, 0, 0]).map((v, i) => (
        <span
          key={i}
          className={cn("flex-1 rounded-sm", v > 0 ? "bg-accent/70" : "bg-foreground/[0.08]")}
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

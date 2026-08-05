"use client";

/*
 * GOVERNANCE > RULES. List on the page ground, detail in the rail (the same
 * third tier as Runs / Reversals / Checkpoints).
 *   JOB:      author and order the guardrails that JUDGE agent actions (the
 *             Stripe-Radar model: warg does not orchestrate agents, it judges them).
 *   ANSWER:   one flowing list; each row is a legible sentence plus its verdict.
 *   NEXT:     select a row to inspect it in the rail (conditions, scope, enforcement),
 *             then edit, duplicate, delete, or toggle it from there. Drag to reorder.
 *   SUPPRESS: the conditions, stats, and actions move off the row into the rail, so
 *             the row stays a clean sentence. No boxed rows, no per-row dividers.
 *
 * The row is a clean selectable sentence (sticky ?rule=); the rail carries the rest.
 * Pure helpers from shared are reused (ruleConditions); the marketing RuleRow
 * (rule-row.tsx) is left untouched, and the guided builder drawer is kept as-is.
 */

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowsClockwise, DotsSixVertical, Plus } from "@phosphor-icons/react";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { ConsoleRail, useConsoleRail } from "@/components/console/rail";
import { useListNav } from "@/components/console/use-list-nav";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";
import { RuleDrawer } from "./rule-drawer";
import { GovTabs, OutcomeBadge, ruleConditions, type GuardRule } from "./shared";
import { type RuleStats } from "./rule-row";
import { RuleRail, RulesIdleRail, type RulesSummary } from "./rule-rail";

function rowDomId(id: string): string {
  return `rule-row-${id}`;
}

export default function RulesPage() {
  return (
    <Suspense fallback={<div className="h-full bg-background" />}>
      <RulesInner />
    </Suspense>
  );
}

function RulesInner() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();

  const [rules, setRules] = useState<GuardRule[]>([]);
  const [stats, setStats] = useState<Record<string, RuleStats>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editing, setEditing] = useState<GuardRule | null>(null);
  const [creating, setCreating] = useState(false);

  const selectedId = sp?.get("rule") ?? null;
  const { openRail } = useConsoleRail();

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

  const select = useCallback(
    (id: string) => {
      if (id !== selectedId) {
        const p = new URLSearchParams(sp?.toString() ?? "");
        p.set("rule", id);
        router.replace(`${pathname}?${p.toString()}`, { scroll: false });
      }
      openRail();
    },
    [router, pathname, sp, selectedId, openRail],
  );

  useEffect(() => {
    if (!selectedId || loading) return;
    document.getElementById(rowDomId(selectedId))?.scrollIntoView({ block: "nearest" });
  }, [selectedId, loading]);

  // The shared keyboard-triage gesture over the rule list (dnd reorder stays
  // on its own keyboard path via the sortable handle's focus).
  useListNav({
    ids: useMemo(() => rules.map((r) => r.id), [rules]),
    selectedId,
    onSelect: select,
    onClear: useCallback(() => {
      const p = new URLSearchParams(sp?.toString() ?? "");
      p.delete("rule");
      router.replace(`${pathname}${p.toString() ? `?${p.toString()}` : ""}`, { scroll: false });
    }, [sp, router, pathname]),
  });

  const toggle = useCallback(
    async (r: GuardRule) => {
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
    },
    [load],
  );

  const remove = useCallback(
    async (r: GuardRule) => {
      setRules((prev) => prev.filter((x) => x.id !== r.id));
      try {
        await fetch(`/api/policies?id=${encodeURIComponent(r.id)}&account_id=${ACCOUNT}`, {
          method: "DELETE",
        });
      } catch {
        load();
      }
    },
    [load],
  );

  const duplicate = useCallback(
    async (r: GuardRule) => {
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
    },
    [load],
  );

  // dnd kit sensors: a 4px pointer threshold keeps row CLICKS selecting (not
  // dragging); the keyboard sensor makes reordering possible without a mouse.
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = useCallback(
    async (e: DragEndEvent) => {
      const { active, over } = e;
      if (!over || active.id === over.id) return;
      const fromIdx = rules.findIndex((r) => r.id === active.id);
      const toIdx = rules.findIndex((r) => r.id === over.id);
      if (fromIdx === -1 || toIdx === -1) return;
      const next = arrayMove(rules, fromIdx, toIdx);
      setRules(next);
      try {
        const res = await fetch("/api/policies/reorder", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ account_id: ACCOUNT, order: next.map((r) => r.id) }),
        });
        if (!res.ok) throw new Error("reorder rejected");
        toast("Priority updated", {
          description: `Rule moved to position ${toIdx + 1} of ${next.length}`,
        });
      } catch {
        toast.error("Reorder didn't save", { description: "The list has been resynced." });
        load();
      }
    },
    [rules, load],
  );

  const enabledCount = rules.filter((r) => r.enabled).length;
  const selectedIndex = selectedId ? rules.findIndex((r) => r.id === selectedId) : -1;
  const selected = selectedIndex >= 0 ? rules[selectedIndex]! : null;

  const summary = useMemo<RulesSummary>(
    () => ({
      total: rules.length,
      active: enabledCount,
      firedThisWeek: Object.values(stats).reduce((sum, s) => sum + (s?.week ?? 0), 0),
    }),
    [rules.length, enabledCount, stats],
  );

  // Memoized so ConsoleRail receives a stable node: it registers its children in
  // a useEffect keyed on the node, so a fresh element every render would loop.
  const railInner = useMemo(
    () =>
      selected ? (
        <RuleRail
          rule={selected}
          index={selectedIndex}
          stats={stats[selected.id]}
          busy={busyId === selected.id}
          onToggle={() => toggle(selected)}
          onEdit={() => setEditing(selected)}
          onDuplicate={() => duplicate(selected)}
          onDelete={() => {
            remove(selected);
            const p = new URLSearchParams(sp?.toString() ?? "");
            p.delete("rule");
            router.replace(`${pathname}${p.toString() ? `?${p.toString()}` : ""}`, {
              scroll: false,
            });
          }}
        />
      ) : (
        <RulesIdleRail summary={summary} />
      ),
    [selected, selectedIndex, stats, busyId, toggle, duplicate, remove, summary, router, pathname, sp],
  );

  return (
    <div className="flex h-full flex-col">
      {/* Toolbar: the Rules/Activity view tabs, count, the one primary action,
          refresh. Rule activity lives here as a sibling view, not its own nav
          destination — authoring a rule and proving it fires are one job. */}
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-8">
        <GovTabs active="rules" />
        {!loading && rules.length > 0 && (
          <span className="text-[12px] tabular-nums text-muted">
            {rules.length} rule{rules.length === 1 ? "" : "s"} · {enabledCount} active
          </span>
        )}
        <div className="ml-auto flex items-center gap-2">
          <Button onClick={() => setCreating(true)} size="sm">
            <Plus size={14} weight="bold" /> New rule
          </Button>
          <button
            onClick={load}
            aria-label="Refresh"
            className="grid h-7 w-7 place-items-center rounded-md text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.04] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
          >
            <ArrowsClockwise size={14} />
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
        <div className="w-full px-8 py-7">
          {rules.length > 0 && (
            <p className="mb-2.5 px-2 text-[12.5px] leading-relaxed text-muted">
              Evaluated top to bottom, <span className="text-foreground">first match wins</span>.
              Drag a rule to reorder its priority.
            </p>
          )}

          {loading ? (
            <div className="flex flex-col gap-2.5 px-2 py-1">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-6 w-full" />
              ))}
            </div>
          ) : rules.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-4 py-24 text-center">
              <p className="text-[14px] font-medium text-foreground">No rules yet</p>
              <p className="max-w-sm text-[13px] leading-relaxed text-muted">
                Create a guardrail. For example: block refunds over $1,000, or require approval when
                a finance agent deletes records.
              </p>
              <Button onClick={() => setCreating(true)} size="sm" className="mt-1">
                <Plus size={14} weight="bold" /> New rule
              </Button>
            </div>
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={rules.map((r) => r.id)} strategy={verticalListSortingStrategy}>
                <div className="flex flex-col">
                  {rules.map((r, i) => (
                    <RuleListRow
                      key={r.id}
                      rule={r}
                      index={i}
                      selected={r.id === selectedId}
                      onSelect={select}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          )}
        </div>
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

      <ConsoleRail>{railInner}</ConsoleRail>
    </div>
  );
}

/* A rule row, on the page ground. The whole row selects (opens the rail); the
 * dnd-kit handle reorders — a real sortable with live gap-opening previews and
 * GPU transforms, replacing the old HTML5 ghost-image drag. The row lifts onto
 * a card shadow while held (physical: picked up, not tinted). */
function RuleListRow({
  rule,
  index,
  selected,
  onSelect,
}: {
  rule: GuardRule;
  index: number;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: rule.id,
  });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      id={rowDomId(rule.id)}
      role="button"
      tabIndex={0}
      aria-current={selected}
      onClick={() => onSelect(rule.id)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(rule.id);
        }
      }}
      className={cn(
        "group flex min-h-[42px] w-full cursor-pointer items-start gap-3 rounded-md px-2 py-2 text-[13px] outline-none",
        isDragging
          ? "relative z-10 border border-border-strong bg-card shadow-[0_2px_8px_rgb(16_18_23_/_0.08),0_8px_24px_-8px_rgb(16_18_23_/_0.14)]"
          : cn(
              "transition-colors duration-100 ease-out",
              selected
                ? "bg-accent/[0.08] text-foreground"
                : "hover:bg-foreground/[0.04] focus-visible:bg-foreground/[0.04] active:bg-foreground/[0.04]",
              // Disabled rules read as off via a muted ground, never by fading the
              // row, so the verdict stays full contrast.
              !rule.enabled && !selected && "bg-foreground/[0.015]",
            ),
      )}
    >
      {/* Drag handle, quiet, appears on hover; pulled into the gutter so the
          identity stays flush with the other console lists. dnd-kit's listeners
          live HERE (not on the row) so plain clicks still select. */}
      <span
        {...attributes}
        {...listeners}
        onClick={(e) => e.stopPropagation()}
        title={`Priority ${index + 1} — drag to reorder`}
        className={cn(
          "-ml-1.5 flex h-6 w-4 shrink-0 cursor-grab touch-none items-center justify-center text-faint outline-none transition-opacity duration-100 active:cursor-grabbing focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-accent/50",
          isDragging ? "opacity-100" : "opacity-0 group-hover:opacity-100",
        )}
      >
        <DotsSixVertical size={15} weight="bold" />
      </span>

      {/* Identity: the rule as one clean sentence (no verdict, no stats). The
          sentence is the banded primary line so every rule lines up on the same
          baseline; the optional human label sits quietly beneath it. */}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex min-h-[24px] min-w-0 items-center">
          <RuleLine rule={rule} />
        </span>
        {rule.label && (
          <span className="truncate text-[11px] font-medium text-faint">{rule.label}</span>
        )}
      </div>

      {/* Props: the verdict, plus a quiet off marker when disabled. */}
      <div className="flex min-h-[24px] shrink-0 items-center gap-3">
        {!rule.enabled && (
          <span className="text-[11px] font-medium uppercase tracking-wide text-faint">Off</span>
        )}
        <OutcomeBadge outcome={rule.outcome} />
      </div>
    </div>
  );
}

/* The rule as one legible sentence, the console identity. De-boxed inline mono
 * (no grey code chips), no verdict (the verdict is a prop). Pure helpers reused. */
function RuleLine({ rule }: { rule: GuardRule }) {
  const conds = ruleConditions(rule);
  const agent = rule.agent_id;
  const anyAction = rule.action_type === "*";
  return (
    <span className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-[13px] leading-relaxed text-foreground">
      <span className="text-muted">When</span>
      {agent && (
        <>
          <span className="text-muted">agent</span>
          <span className="font-mono text-[12px]">{agent}</span>
        </>
      )}
      {conds.length > 0 ? (
        <>
          {conds.map((c, i) => (
            <span key={i} className="flex items-baseline gap-1.5">
              {i > 0 && <span className="text-muted">and</span>}
              <span className="font-mono text-[12px]">{c}</span>
            </span>
          ))}
          {anyAction ? (
            <span className="text-muted">on any action</span>
          ) : (
            <>
              <span className="text-muted">on</span>
              <span className="font-mono text-[12px]">{rule.action_type}</span>
            </>
          )}
        </>
      ) : (
        <>
          {agent ? <span className="text-muted">runs</span> : null}
          <span className="font-mono text-[12px]">{rule.action_type}</span>
          {!agent && <span className="text-muted">is called</span>}
        </>
      )}
    </span>
  );
}

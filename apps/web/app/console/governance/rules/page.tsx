"use client";

/*
 * GOVERNANCE → RULES — page thesis (List on the page ground; drawer is the detail).
 *   JOB:      author & order the guardrails that JUDGE agent actions (Stripe-Radar
 *             mental model — warg does not orchestrate agents, it judges them).
 *   ANSWER:   one flowing list of rules; each row is a legible sentence + verdict +
 *             live enforcement stats. Order is meaning — first match wins.
 *   NEXT:     click a row to edit it (the slide-in builder), toggle it, or reorder.
 *   SUPPRESS: the mental model down to one quiet helper line; no colored banner,
 *             no boxed rows, no per-row dividers, no footer strip.
 *
 * Recomposed to the signed-off Linear template: flowing rows on the page ground
 * (ListRow grammar), whole-row wash, edge-anchored props, console Toggle + Menu.
 * The identity is the rule as ONE clean sentence (unboxed inline mono — no grey
 * code chips); the verdict is an edge-anchored OutcomeBadge prop on the right, the
 * same grammar as the Rule-activity log. Only pure helpers from shared are reused
 * (ruleConditions / OutcomeBadge); the marketing RuleRow (rule-row.tsx) is left
 * untouched for the product page, and the guided builder drawer is kept as-is.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowsClockwise,
  CopySimple,
  DotsSixVertical,
  DotsThree,
  PencilSimple,
  Plus,
  Trash,
} from "@phosphor-icons/react";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Toggle } from "@/components/console/toggle";
import { MenuItem, MenuPopover } from "@/components/console/menu";
import { ListProps, Prop } from "@/components/console/list";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";
import { RuleDrawer } from "./rule-drawer";
import { OutcomeBadge, relTime, ruleConditions, type GuardRule } from "./shared";
import { type RuleStats } from "./rule-row";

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
      {/* Toolbar — title · count · the one primary action + refresh. */}
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-8">
        <span className="text-[13px] font-medium">Rules</span>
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
        <div className="w-full max-w-[1040px] px-8 py-7">
          {/* The mental model, said once, quietly on the page ground. */}
          {rules.length > 0 && (
            <p className="mb-2.5 px-2 text-[12.5px] leading-relaxed text-muted">
              Evaluated top to bottom — <span className="text-foreground">first match wins</span>.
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
            <div className="flex flex-col">
              {rules.map((r, i) => (
                <RuleListRow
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

/* A rule row, on the page ground. Same flowing/edge-anchored grammar as ListRow,
 * but the whole row opens the editor while hosting its own controls (toggle, menu,
 * drag handle) — a clickable row can't be a real <button> around other buttons, so
 * it's a div selector with stop-propagation controls (the Reversals-log pattern). */
function RuleListRow({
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
  const stop = (e: React.MouseEvent) => e.stopPropagation();
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onEdit}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onEdit();
        }
      }}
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
        "group flex min-h-[42px] w-full cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-[13px] outline-none transition-colors duration-100 ease-out",
        over
          ? "bg-accent/[0.06]"
          : "hover:bg-foreground/[0.04] focus-visible:bg-foreground/[0.04] active:bg-foreground/[0.04]",
        // Disabled rules read as "off" via the toggle and a muted ground, never by
        // fading the row — the verdict must stay full-contrast.
        !rule.enabled && "bg-foreground/[0.015]",
      )}
    >
      {/* Drag handle — quiet, appears on hover; carries the priority. Pulled into
          the row gutter so the identity stays flush with the other console lists. */}
      <span
        draggable
        onDragStart={onDragStart}
        onClick={stop}
        title={`Priority ${index + 1}`}
        className="-ml-1.5 flex h-6 w-4 shrink-0 cursor-grab items-center justify-center text-faint opacity-0 transition-opacity duration-100 active:cursor-grabbing group-hover:opacity-100"
      >
        <DotsSixVertical size={15} weight="bold" />
      </span>

      {/* Identity — the rule as one clean sentence (unboxed mono, no verdict). */}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        {rule.label && (
          <span className="truncate text-[11px] font-medium text-faint">{rule.label}</span>
        )}
        <RuleLine rule={rule} />
      </div>

      {/* Props — firm, edge-anchored, calm. The sentence already carries scope +
          action, so the right zone is just enforcement + verdict + controls. No
          per-row sparkline: a 7px bar chart on every row is decorative chartjunk
          that fights the rule it describes. One quiet number, detail on hover. */}
      <ListProps>
        <Prop priority="lg" className="tabular-nums">
          <span
            title={
              stats?.last_fired
                ? `Last fired ${relTime(stats.last_fired)} ago`
                : "No firings yet"
            }
            className="inline-flex items-center gap-1"
          >
            {stats?.week ? (
              <>
                <span className="text-muted">{stats.week}</span>
                <span className="text-faint">this week</span>
              </>
            ) : (
              <span className="text-faint">no firings yet</span>
            )}
          </span>
        </Prop>

        {/* Verdict — edge-anchored quiet PillLabel, same as the Rule-activity log. */}
        <OutcomeBadge outcome={rule.outcome} />

        <span onClick={stop} className="flex items-center">
          <Toggle
            checked={rule.enabled}
            disabled={busy}
            onChange={onToggle}
            ariaLabel={rule.enabled ? "Disable rule" : "Enable rule"}
          />
        </span>

        <span onClick={stop} className="flex items-center">
          <MenuPopover
            open={menuOpen}
            onOpenChange={onMenu}
            align="end"
            searchable={false}
            trigger={
              <button
                aria-label="Rule actions"
                className="grid h-7 w-7 place-items-center rounded-md text-muted outline-none transition-colors hover:bg-foreground/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50 data-[state=open]:bg-foreground/[0.06] data-[state=open]:text-foreground"
              >
                <DotsThree size={18} weight="bold" />
              </button>
            }
          >
            <MenuItem
              label="Edit"
              leading={<PencilSimple size={14} />}
              onSelect={onEdit}
            />
            <MenuItem
              label="Duplicate"
              leading={<CopySimple size={14} />}
              onSelect={onDuplicate}
            />
            <MenuItem
              label="Delete"
              destructive
              leading={<Trash size={14} />}
              onSelect={onDelete}
            />
          </MenuPopover>
        </span>
      </ListProps>
    </div>
  );
}

/* The rule as one legible sentence — the console identity. Unlike the shared
 * RuleSentence (boxed code chips + inline verdict, kept for the marketing row and
 * the drawer preview), this renders DE-BOXED inline mono and carries NO verdict —
 * the verdict is an edge-anchored prop. Pure helpers (ruleConditions) are reused. */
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

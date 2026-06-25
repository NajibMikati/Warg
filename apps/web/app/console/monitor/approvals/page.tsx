"use client";

/*
 * APPROVALS — human-in-the-loop TRIAGE QUEUE for require_approval rules.
 *
 * Held actions are grouped by (agent · action · matched rule). Each group states
 * its global facts ONCE in a header — count, value range, the rule, the agent's
 * trust — and the instance rows beneath are stripped to ONLY what varies (the
 * trigger figure + age). The eye scans a column of amounts and catches outliers
 * instantly, instead of re-reading the same agent/rule/trust 27 times. Selecting
 * an instance opens a "decide with context" detail (inline pane >=1024px, drawer
 * below) that carries the full matched rule, blast radius, reversibility and
 * trust. The decide pane is intentionally verbose; the queue is intentionally not.
 *
 * Truly-identical held actions (same agent + action + inputs) still collapse into
 * one instance row with a ×N count; one decision applies to that set. Decision
 * semantics are unchanged: approve → armed one-shot retry grant; deny → blocked;
 * the held event is never rewritten. Live: polls + Supabase Realtime.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { CaretRight, Tray, X } from "@phosphor-icons/react";
import { Skeleton } from "@/components/ui/skeleton";
import { AgentFilter } from "../../agent-filter";
import { getBrowserSupabase } from "@/lib/supabase-browser";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";
import {
  ApprovalCard,
  ApprovalRow,
  DecidedRow,
  TrustChip,
  ageSince,
  fmtTrigger,
  ruleSummary,
  triggerValue,
  type Approval,
  type Decided,
  type TrustContext,
} from "./approval-card";

const POLL_MS = 5000;

const SORTS = [
  { key: "oldest", label: "Oldest" },
  { key: "value", label: "Highest value" },
] as const;
type SortKey = (typeof SORTS)[number]["key"];

/** Identical held actions: one instance row with a ×N count, decided together. */
interface Instance {
  key: string;
  items: Approval[];
  rep: Approval;
  count: number;
}

/** A cluster of instances that share their global facts (agent · action · rule).
 *  The header states those globals once; instance rows show only what varies. */
interface RuleGroup {
  key: string;
  agentId: string;
  action: string;
  ruleExpr: string | null;
  trust?: TrustContext;
  instances: Instance[];
  count: number;
  field: string;
  min: number | null;
  max: number | null;
}

/* Decision rows the server reports (decisions made elsewhere, e.g. Slack). */
interface ServerDecided {
  id: string;
  decision: "approved" | "denied";
  via: string;
  grant: Decided["grant"];
}

/** Identical held actions group on agent + action + tool + canonical inputs. */
function instanceKey(item: Approval): string {
  const inp = item.inputs ?? {};
  const stable = Object.keys(inp)
    .filter((k) => k !== "account_id")
    .sort()
    .map((k) => `${k}:${JSON.stringify(inp[k])}`)
    .join("|");
  return `${item.agent_id}|${item.action_type}|${item.tool_name ?? ""}|${stable}`;
}

/** The visual cluster key: same agent, same action, same matched rule. */
function ruleGroupKey(item: Approval): string {
  return `${item.agent_id}|${item.tool_name ?? item.action_type}|${ruleSummary(item) ?? ""}`;
}

const OP_SYMBOL: Record<string, string> = {
  ">=": "≥",
  "<=": "≤",
  "==": "=",
  "!=": "≠",
  ">": ">",
  "<": "<",
};

/** The matched rule as a compact mono expression with a math operator glyph. */
function prettyRule(item: Approval): string | null {
  const r = item.rule;
  if (!r.field || !r.operator) return null;
  const op = OP_SYMBOL[r.operator] ?? r.operator;
  return `${r.field} ${op}${r.threshold !== undefined ? ` ${r.threshold}` : ""}`;
}

function SortControl({ value, onChange }: { value: SortKey; onChange: (k: SortKey) => void }) {
  return (
    <div className="inline-flex h-[26px] items-center gap-px overflow-hidden rounded-md border border-border bg-border">
      {SORTS.map((s) => {
        const active = s.key === value;
        return (
          <button
            key={s.key}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(s.key)}
            className={cn(
              "inline-flex h-full items-center px-2.5 text-[11.5px] leading-none outline-none transition-transform duration-[120ms] ease-out motion-safe:active:scale-[0.98]",
              active ? "bg-card text-foreground" : "bg-surface text-muted hover:text-foreground",
            )}
          >
            {s.label}
          </button>
        );
      })}
    </div>
  );
}

export default function ApprovalsPage() {
  const [items, setItems] = useState<Approval[]>([]);
  const [decided, setDecided] = useState<Decided[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [agent, setAgent] = useState("");
  const [sort, setSort] = useState<SortKey>("oldest");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [trust, setTrust] = useState<Map<string, TrustContext>>(new Map());

  // Pending items scoped to the selected agent (empty = all agents).
  const shown = useMemo(
    () => (agent ? items.filter((i) => i.agent_id === agent) : items),
    [items, agent],
  );

  // Two-level shape: identical actions → instances; instances → rule groups.
  const ruleGroups = useMemo<RuleGroup[]>(() => {
    const byInstance = new Map<string, Approval[]>();
    for (const it of shown) {
      const k = instanceKey(it);
      const arr = byInstance.get(k);
      if (arr) arr.push(it);
      else byInstance.set(k, [it]);
    }
    const instances: Instance[] = Array.from(byInstance.entries()).map(([key, arr]) => {
      const sorted = [...arr].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
      return { key, items: sorted, rep: sorted[0], count: sorted.length };
    });

    const byGroup = new Map<string, Instance[]>();
    for (const inst of instances) {
      const k = ruleGroupKey(inst.rep);
      const arr = byGroup.get(k);
      if (arr) arr.push(inst);
      else byGroup.set(k, [inst]);
    }

    const sortInstances = (a: Instance, b: Instance) => {
      if (sort === "value") {
        const av = triggerValue(a.rep)?.value ?? -Infinity;
        const bv = triggerValue(b.rep)?.value ?? -Infinity;
        if (bv !== av) return bv - av;
      }
      return a.rep.timestamp.localeCompare(b.rep.timestamp);
    };

    const groups: RuleGroup[] = Array.from(byGroup.entries()).map(([key, insts]) => {
      const sorted = [...insts].sort(sortInstances);
      const rep = sorted[0].rep;
      const values = sorted
        .map((i) => triggerValue(i.rep)?.value)
        .filter((v): v is number => typeof v === "number");
      return {
        key,
        agentId: rep.agent_id,
        action: rep.tool_name ?? rep.action_type,
        ruleExpr: prettyRule(rep),
        trust: trust.get(rep.agent_id),
        instances: sorted,
        count: sorted.reduce((n, i) => n + i.count, 0),
        field: triggerValue(rep)?.field ?? "value",
        min: values.length ? Math.min(...values) : null,
        max: values.length ? Math.max(...values) : null,
      };
    });

    groups.sort((a, b) => {
      if (sort === "value") {
        if ((b.max ?? -Infinity) !== (a.max ?? -Infinity)) {
          return (b.max ?? -Infinity) - (a.max ?? -Infinity);
        }
      }
      return a.instances[0].rep.timestamp.localeCompare(b.instances[0].rep.timestamp);
    });
    return groups;
  }, [shown, sort, trust]);

  // Flat instance order (display order) drives selection + the active detail.
  const orderedInstances = useMemo(
    () => ruleGroups.flatMap((g) => g.instances),
    [ruleGroups],
  );
  const activeKey =
    selectedKey && orderedInstances.some((i) => i.key === selectedKey)
      ? selectedKey
      : (orderedInstances[0]?.key ?? null);
  const activeInstance = orderedInstances.find((i) => i.key === activeKey) ?? null;

  // Oldest waiting item, so the queue leads with "N waiting · oldest X ago".
  const oldestAge = useMemo(() => {
    if (shown.length === 0) return null;
    const oldest = Math.min(...shown.map((i) => new Date(i.timestamp).getTime()));
    return ageSince(oldest);
  }, [shown]);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/approvals?account_id=${ACCOUNT}`, { cache: "no-store" });
      const data = await res.json();
      const serverDecided: ServerDecided[] = data.decided ?? [];
      setItems((prev) => {
        const next: Approval[] = data.approvals ?? [];
        const nextIds = new Set(next.map((a) => a.id));
        const byId = new Map(serverDecided.map((d) => [d.id, d]));
        const moved = prev
          .filter((p) => !nextIds.has(p.id))
          .flatMap((item) => {
            const sd = byId.get(item.id);
            return sd ? [{ item, decision: sd.decision, grant: sd.grant, via: sd.via }] : [];
          });
        if (moved.length > 0) {
          setDecided((prevD) => [
            ...moved.filter((m) => !prevD.some((x) => x.item.id === m.item.id)),
            ...prevD,
          ]);
        }
        return next;
      });
    } catch {
      /* keep last good */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(id);
  }, [load]);

  // Agent trust context, fetched once and joined by agent_id. Kept off the 5s
  // poll: /api/governance/trust runs verifyChain over a window and is heavier.
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/governance/trust?account_id=${ACCOUNT}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { agents?: { agent_id: string; tier: string; tampered?: number; suspended?: boolean; signals?: { total?: number } }[] }) => {
        if (cancelled) return;
        const m = new Map<string, TrustContext>();
        for (const a of d.agents ?? []) {
          m.set(a.agent_id, {
            tier: a.tier,
            tampered: a.tampered ?? 0,
            suspended: a.suspended,
            checked: a.signals?.total,
          });
        }
        setTrust(m);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    const channel = supabase
      .channel("approvals-feed")
      .on("postgres_changes", { event: "*", schema: "public", table: "events" }, () => void load())
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [load]);

  // One decision applied to a whole instance (identical held actions): same
  // endpoint, once per held event id. No new decision semantics.
  const decide = async (inst: Instance, decision: "approve" | "deny") => {
    setBusyKey(inst.key);
    const ids = new Set(inst.items.map((i) => i.id));
    setItems((prev) => prev.filter((x) => !ids.has(x.id)));
    try {
      const results = await Promise.all(
        inst.items.map(async (item) => {
          const res = await fetch("/api/approvals", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ event_id: item.id, decision, account_id: ACCOUNT }),
          });
          const data = await res.json().catch(() => ({}));
          return { item, ok: res.ok, grant: (data.grant ?? null) as Decided["grant"] };
        }),
      );
      const ok = results.filter((r) => r.ok);
      if (ok.length > 0) {
        setDecided((prev) => [
          ...ok.map((r) => ({
            item: r.item,
            decision: decision === "approve" ? ("approved" as const) : ("denied" as const),
            grant: r.grant,
          })),
          ...prev.filter((d) => !ids.has(d.item.id)),
        ]);
      }
      if (ok.length !== results.length) void load();
    } catch {
      void load();
    } finally {
      setBusyKey(null);
      setDrawerOpen(false);
    }
  };

  // Track armed grants until they are consumed (the agent retried) or expire.
  useEffect(() => {
    const armed = decided.filter((d) => d.grant?.status === "armed");
    if (armed.length === 0) return;
    const id = setInterval(async () => {
      for (const d of armed) {
        try {
          const res = await fetch(`/api/approvals/status?event_id=${d.item.id}`, { cache: "no-store" });
          const data = await res.json();
          if (data.grant && data.grant.status !== "armed") {
            setDecided((prev) =>
              prev.map((x) => (x.item.id === d.item.id ? { ...x, grant: data.grant } : x)),
            );
          }
        } catch {
          /* keep last known state */
        }
      }
    }, POLL_MS);
    return () => clearInterval(id);
  }, [decided]);

  const select = (inst: Instance) => {
    setSelectedKey(inst.key);
    setDrawerOpen(true);
  };
  const toggleGroup = (key: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const allCollapsed = ruleGroups.length > 0 && ruleGroups.every((g) => collapsed.has(g.key));
  const toggleAll = () =>
    setCollapsed(allCollapsed ? new Set() : new Set(ruleGroups.map((g) => g.key)));

  const single = shown.length === 1 ? orderedInstances[0] ?? null : null;

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-surface px-4">
        <span className="text-[13px] font-medium">Approvals</span>
        {shown.length > 0 && (
          <span className="rounded-full bg-blocked/15 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-blocked">
            {shown.length} pending
          </span>
        )}
        <div className="ml-auto flex items-center gap-2">
          {orderedInstances.length > 1 && <SortControl value={sort} onChange={setSort} />}
          <AgentFilter value={agent} onChange={setAgent} />
        </div>
      </div>

      {/* Honest expectation: approval never re-executes the action; it arms a
          one-shot retry grant the agent consumes on its next identical call. */}
      <div className="flex shrink-0 items-center gap-2 border-b border-border bg-surface px-4 py-2 text-[12px] text-muted">
        Approving records the decision and arms a one-shot retry: when the agent retries the same
        call within 10 minutes, it executes once. warg never re-executes it for you.
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        <div className="mx-auto w-full max-w-[1100px] px-6 py-6">
          {shown.length > 0 && (
            <div className="mb-4 flex items-baseline gap-2">
              <span className="text-[15px] font-semibold tabular-nums text-foreground">
                {shown.length} action{shown.length === 1 ? "" : "s"} waiting
              </span>
              {oldestAge && <span className="text-[12.5px] text-muted">· oldest {oldestAge} ago</span>}
              {ruleGroups.length > 1 && (
                <button
                  type="button"
                  onClick={toggleAll}
                  className="ml-auto text-[12px] text-muted outline-none hover:text-foreground focus-visible:underline"
                >
                  {allCollapsed ? "Expand all" : "Collapse all"}
                </button>
              )}
            </div>
          )}

          {decided.length > 0 && (
            <div className="mb-5 flex flex-col gap-2">
              {decided.map((d) => (
                <DecidedRow key={d.item.id} d={d} />
              ))}
            </div>
          )}

          {loading && shown.length === 0 ? (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-[340px_1fr]">
              <div className="flex flex-col gap-2 rounded-lg border border-border bg-card p-3">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
              <Skeleton className="hidden h-64 w-full lg:block" />
            </div>
          ) : shown.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-20 text-center">
              <span className="grid h-10 w-10 place-items-center rounded-md border border-border text-muted">
                <Tray size={20} />
              </span>
              <p className="text-[14px] font-medium">
                {agent ? "Nothing awaiting approval for this agent" : "Nothing awaiting approval"}
              </p>
              <p className="max-w-sm text-[13px] text-muted">
                Actions matching a <span className="font-medium">require approval</span> rule are held
                here for a human decision.
              </p>
            </div>
          ) : single ? (
            // One held action: skip the queue chrome, decide it directly.
            <div className="max-w-2xl">
              <ApprovalCard
                item={single.rep}
                trust={trust.get(single.rep.agent_id)}
                busy={busyKey === single.key}
                onDecide={(d) => decide(single, d)}
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-[340px_1fr]">
              {/* Triage list — grouped by agent · action · rule, sitting on the
                  page (no card box): a section header per group, then dense
                  one-line rows under it. One group is always open; only when
                  there are several groups does a group collapse. */}
              <div className="flex flex-col gap-5">
                {ruleGroups.map((g) => {
                  const multi = ruleGroups.length > 1;
                  const open = !multi || !collapsed.has(g.key);
                  const solo = g.instances.length === 1 ? g.instances[0] : null;
                  return (
                    <div key={g.key}>
                      <GroupHeader
                        group={g}
                        multi={multi}
                        open={open}
                        solo={solo}
                        selected={solo ? solo.key === activeKey : false}
                        onToggle={() => toggleGroup(g.key)}
                        onSelectSolo={solo ? () => select(solo) : undefined}
                      />
                      {!solo && open && (
                        <div className="mt-1 divide-y divide-border/70">
                          {g.instances.map((inst) => (
                            <ApprovalRow
                              key={inst.key}
                              item={inst.rep}
                              count={inst.count}
                              selected={inst.key === activeKey}
                              onSelect={() => select(inst)}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Detail pane (inline >=1024px) */}
              <div className="hidden self-start lg:sticky lg:top-0 lg:block">
                {activeInstance && (
                  <ApprovalCard
                    item={activeInstance.rep}
                    groupCount={activeInstance.count}
                    trust={trust.get(activeInstance.rep.agent_id)}
                    busy={busyKey === activeInstance.key}
                    onDecide={(d) => decide(activeInstance, d)}
                  />
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Detail drawer (<1024px). Dim-only backdrop, no shadow. */}
      {activeInstance && !single && (
        <div
          className={cn("fixed inset-0 z-40 lg:hidden", drawerOpen ? "" : "pointer-events-none")}
          aria-hidden={!drawerOpen}
        >
          <div
            className={cn(
              "absolute inset-0 bg-foreground/20 transition-opacity duration-200 motion-reduce:transition-none",
              drawerOpen ? "opacity-100" : "opacity-0",
            )}
            onClick={() => setDrawerOpen(false)}
          />
          <div
            className={cn(
              "absolute inset-y-0 right-0 flex w-full max-w-md flex-col border-l border-border bg-background transition-transform duration-200 ease-out motion-reduce:transition-none",
              drawerOpen ? "translate-x-0" : "translate-x-full",
            )}
          >
            <div className="flex h-12 shrink-0 items-center justify-between border-b border-border px-4">
              <span className="text-[13px] font-medium">Decision</span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close"
                className="grid h-7 w-7 place-items-center rounded-md text-muted outline-none hover:bg-foreground/5 hover:text-foreground"
              >
                <X size={16} />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-auto p-4">
              <ApprovalCard
                item={activeInstance.rep}
                groupCount={activeInstance.count}
                trust={trust.get(activeInstance.rep.agent_id)}
                busy={busyKey === activeInstance.key}
                onDecide={(d) => decide(activeInstance, d)}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Format a value in the group's trigger field (currency when it's a money field). */
function fmtField(field: string, value: number): string {
  return fmtTrigger({ field, value });
}

/* The group header: a Linear-style section header that states the shared globals
 * ONCE (lead = action · agent; support = count · value range · the rule) with the
 * trust chip beside it. Sits on the page, no box. When there are several groups
 * it's a collapsible button with a caret; with a single group it's a plain label
 * (collapsing the only group would hide the whole queue). A single-instance group
 * renders that lone instance inline as a tiny selectable row. */
function GroupHeader({
  group,
  multi,
  open,
  solo,
  selected,
  onToggle,
  onSelectSolo,
}: {
  group: RuleGroup;
  multi: boolean;
  open: boolean;
  solo: Instance | null;
  selected: boolean;
  onToggle: () => void;
  onSelectSolo?: () => void;
}) {
  const rangeText =
    group.min == null || group.max == null
      ? null
      : group.min === group.max
        ? fmtField(group.field, group.min)
        : `${fmtField(group.field, group.min)}–${fmtField(group.field, group.max)}`;

  // Single-instance group: render the lone instance inline as a tiny row.
  if (solo && onSelectSolo) {
    const trig = triggerValue(solo.rep);
    return (
      <button
        type="button"
        onClick={onSelectSolo}
        aria-current={selected}
        className={cn(
          "flex w-full items-center justify-between gap-3 border-l-2 py-2 pl-2.5 pr-3 text-left outline-none transition-colors duration-100 ease-out",
          selected
            ? "border-l-accent bg-accent/[0.06]"
            : "border-l-transparent hover:bg-foreground/[0.04] focus-visible:bg-foreground/[0.05]",
        )}
      >
        <span className="min-w-0">
          <span className="block truncate text-[13px] text-foreground">
            {group.action} · {group.agentId}
          </span>
          {group.ruleExpr && (
            <span className="block truncate text-[12px] text-muted">
              caught by <span className="font-mono">{group.ruleExpr}</span>
            </span>
          )}
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {trig && (
            <span className="font-mono text-[13px] tabular-nums text-foreground">{fmtTrigger(trig)}</span>
          )}
          {group.trust && <TrustChip trust={group.trust} />}
        </span>
      </button>
    );
  }

  const body = (
    <>
      {multi && (
        <CaretRight
          size={13}
          className={cn(
            "mt-0.5 shrink-0 text-faint transition-transform duration-150 ease-out motion-reduce:transition-none",
            open && "rotate-90",
          )}
        />
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium text-foreground">
          {group.action} · {group.agentId}
        </span>
        <span className="block truncate text-[12px] text-muted">
          {group.count} held{rangeText ? ` · ${rangeText}` : ""}
          {group.ruleExpr && (
            <>
              {" · caught by "}
              <span className="font-mono">{group.ruleExpr}</span>
            </>
          )}
        </span>
      </span>
      {group.trust && <TrustChip trust={group.trust} className="mt-0.5 shrink-0" />}
    </>
  );

  return multi ? (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className="flex w-full items-start gap-2 rounded-md px-1 py-1.5 text-left outline-none transition-opacity duration-100 hover:opacity-80 focus-visible:bg-foreground/[0.04]"
    >
      {body}
    </button>
  ) : (
    <div className="flex items-start gap-2 px-1 py-1.5">{body}</div>
  );
}

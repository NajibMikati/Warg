"use client";

/*
 * APPROVALS — page thesis (Linear "List" archetype; this dictates the layout):
 *   JOB:      clear a queue of held agent actions (throughput, not lingering).
 *   ANSWER:   the SHAPE of the queue — the group line saying what's piled up (PRIMARY).
 *   NEXT:     decide a held action (select a row → decision rail → Approve/Deny).
 *   SUPPRESS: sort/filter, the one-shot-retry note, machine detail (until selection).
 *
 * Ranking the composition serves: the GROUP HEADER wins (prominent lead + the
 * alarming trust chip); instance rows + the decision rail are secondary; sort/
 * filter + the retry note + machine detail are tertiary/deferred. Contrast is a
 * budget spent on the group line. Layout (Linear law): both flanks are FIXED — the
 * nav and the 280px rail never flex; the list is its content width (~1000px, capped
 * so it never stretches thin); the ONLY variable is the whitespace between the list
 * and the right-docked rail, growing on a wide monitor and shrinking on a narrow one.
 *
 * Mechanics (unchanged): identical held actions (same agent + action + inputs)
 * collapse into one instance row with a ×N count; one decision applies to that
 * set. approve → armed one-shot retry grant; deny → blocked; the held event is
 * never rewritten. The rail is the only container. Live: polls + Supabase Realtime.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import NumberFlow from "@number-flow/react";
import { Check, X } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { AgentSelect } from "@/components/console/agent-select";
import { Segmented } from "@/components/console/segmented";
import { StatusGlyph } from "@/components/console/status-glyph";
import {
  ListGroupHeader,
  ListIdentity,
  ListProps,
  ListRow,
  ListView,
  Prop,
} from "@/components/console/list";
import { ConsoleRail, useConsoleRail } from "@/components/console/rail";
import { getBrowserSupabase } from "@/lib/supabase-browser";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";
import {
  ApprovalCard,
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

function rowDomId(key: string): string {
  return `approval-row-${key}`;
}

const SORTS = [
  { value: "oldest", label: "Oldest" },
  { value: "value", label: "Highest value" },
] as const;
type SortKey = (typeof SORTS)[number]["value"];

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

/** Format a value in a trigger field (currency when it's a money field). */
function fmtField(field: string, value: number): string {
  return fmtTrigger({ field, value });
}

/** A group's value range as "$45" (one value) or "$45–$110" (a spread). */
function rangeOf(field: string, min: number | null, max: number | null): string | null {
  if (min == null || max == null) return null;
  return min === max ? fmtField(field, min) : `${fmtField(field, min)}–${fmtField(field, max)}`;
}

const ORDER_KEYS = ["order_id", "order", "orderId", "order_number"];

/** The instance's distinguishing detail — the order it acts on — so siblings in a
 *  group read as 27 distinct refunds, not one price tag stamped 27 times. A human-
 *  read order number, so Inter (not mono) per the code-only mono rule. */
function orderLabel(item: Approval): string | null {
  const inp = item.inputs ?? {};
  for (const k of ORDER_KEYS) {
    const v = inp[k];
    if (v !== undefined && v !== null && v !== "") return `order ${String(v)}`;
  }
  return null;
}

/* The descriptive fields that distinguish one held action from its siblings — the
 * refund's stated reason / item, the email's subject, etc. Amount/order/ids each
 * have their own column, so this list deliberately omits numeric + id fields and
 * surfaces only the human-meaningful descriptor. */
const REASON_KEYS = [
  "reason",
  "description",
  "summary",
  "memo",
  "note",
  "notes",
  "subject",
  "title",
  "comment",
  "details",
  "detail",
  "product",
  "product_name",
  "item",
  "item_name",
  "name",
];

/** The row's flex column: the descriptive value from the agent's own `inputs`
 *  (varies per row → legitimate signal), falling back to its free-text reasoning.
 *  This is what makes each row substantial — a meaningful column that fills the
 *  width, the fintech-transaction-table pattern. Inter (it's prose, not code). */
function rowReason(item: Approval): string | null {
  const inp = item.inputs ?? {};
  for (const k of REASON_KEYS) {
    const v = inp[k];
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  const r = item.reasoning?.trim();
  return r ? r : null;
}

/** A compact ABSOLUTE timestamp that varies per row (e.g. "Jun 8, 14:09"). The
 *  shared "oldest 19 days" lives once in the group header — rows show their own time. */
function fmtRowTime(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export default function ApprovalsPage() {
  const [items, setItems] = useState<Approval[]>([]);
  const [decided, setDecided] = useState<Decided[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [agent, setAgent] = useState("");
  const [sort, setSort] = useState<SortKey>("oldest");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [trust, setTrust] = useState<Map<string, TrustContext>>(new Map());
  // Multi-select for the floating bulk bar (the Linear bulk-action register):
  // instance keys ticked via the hover checkbox, decided together.
  const [checked, setChecked] = useState<Set<string>>(new Set());

  // The frame's rail slot — open/close the <1024px drawer through refs so the
  // select/decide handlers stay referentially stable (the rail content is memoized
  // and must not be rebuilt every render — see `railInner` below).
  const { openRail, closeRail } = useConsoleRail();
  const openRef = useRef(openRail);
  const closeRef = useRef(closeRail);
  openRef.current = openRail;
  closeRef.current = closeRail;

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

  // Flat instance order drives selection. The rail starts idle (queue summary);
  // a single-instance queue pre-selects so its decision shows immediately.
  const orderedInstances = useMemo(() => ruleGroups.flatMap((g) => g.instances), [ruleGroups]);
  const onlyInstance = orderedInstances.length === 1 ? orderedInstances[0] : null;
  const activeKey =
    selectedKey && orderedInstances.some((i) => i.key === selectedKey)
      ? selectedKey
      : (onlyInstance?.key ?? null);
  const activeInstance = activeKey
    ? (orderedInstances.find((i) => i.key === activeKey) ?? null)
    : null;

  // Queue-wide facts for the idle rail summary + the story number.
  const summary = useMemo(() => {
    if (shown.length === 0) return null;
    const agents = new Set(shown.map((i) => i.agent_id)).size;
    const rules = new Set(shown.map((i) => ruleSummary(i) ?? "")).size;

    // The trigger values, paired with the field they came from. With multiple
    // agents/rules the queue can mix fields (one agent on amount_usd, another on
    // recipients) — those are not comparable, so a value distribution/range only
    // makes sense when the whole queue shares ONE field. Otherwise we omit it
    // rather than draw an apples-to-oranges chart.
    const fields = new Set<string>();
    const values: number[] = [];
    for (const i of shown) {
      const t = triggerValue(i);
      if (t) {
        fields.add(t.field);
        values.push(t.value);
      }
    }
    const field = fields.size === 1 ? [...fields][0] : null;
    const min = field && values.length ? Math.min(...values) : null;
    const max = field && values.length ? Math.max(...values) : null;
    const oldest = Math.min(...shown.map((i) => new Date(i.timestamp).getTime()));

    // Queue SHAPE: how many held actions sit at each value, so the reviewer sees
    // the distribution (a cluster at one amount, a long tail) and can decide how
    // to clear it. Triage intelligence, not decoration. Single-field queues only.
    const counts = new Map<number, number>();
    if (field) for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
    const byValue = field
      ? Array.from(counts.entries())
          .map(([value, count]) => ({ value, label: fmtField(field, value), count }))
          .sort((a, b) => b.value - a.value)
      : [];
    const maxCount = byValue.reduce((m, b) => Math.max(m, b.count), 0);

    return {
      count: shown.length,
      agents,
      rules,
      range: field ? rangeOf(field, min, max) : null,
      oldestAge: ageSince(oldest),
      byValue,
      maxCount,
      // One agent under one rule means the whole queue clears as a single pattern,
      // the actual decision the reviewer is here to make.
      single: agents === 1 && rules === 1,
    };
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

  // One decision applied to one or MANY instances (identical held actions): the
  // same endpoint, once per held event id. No new decision semantics — the bulk
  // bar is just this loop over a selection.
  const decide = useCallback(
    async (insts: Instance[], decision: "approve" | "deny") => {
      if (insts.length === 0) return;
      setBusyKey(insts.length === 1 ? insts[0].key : "__bulk__");
      const allItems = insts.flatMap((i) => i.items);
      const ids = new Set(allItems.map((i) => i.id));
      const keys = new Set(insts.map((i) => i.key));
      setItems((prev) => prev.filter((x) => !ids.has(x.id)));
      setChecked((prev) => {
        const next = new Set(prev);
        for (const k of keys) next.delete(k);
        return next;
      });
      try {
        const results = await Promise.all(
          allItems.map(async (item) => {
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
          const first = ok[0]!.item;
          toast(decision === "approve" ? "Approved" : "Denied", {
            description:
              ok.length > 1
                ? `${ok.length} held actions · ${first.action_type}`
                : `${first.action_type} · ${first.agent_id}`,
          });
        }
        if (ok.length !== results.length) {
          toast.error("Some decisions didn't save", {
            description: "The queue has been resynced from the server.",
          });
          void load();
        }
      } catch {
        toast.error("Decision didn't save", {
          description: "Network error — the queue has been resynced.",
        });
        void load();
      } finally {
        setBusyKey(null);
        closeRef.current();
      }
    },
    [load],
  );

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

  const select = useCallback((inst: Instance) => {
    setSelectedKey(inst.key);
    openRef.current();
  }, []);

  // Rows in collapsed groups aren't on screen, so the keyboard walk skips them.
  const visibleInstances = useMemo(
    () =>
      ruleGroups.flatMap((g) =>
        ruleGroups.length > 1 && collapsed.has(g.key) ? [] : g.instances,
      ),
    [ruleGroups, collapsed],
  );

  const toggleCheck = useCallback((key: string) => {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  // Keyboard triage (the inbox gesture, shared with Activity and Run detail):
  // ↓/j next held action, ↑/k previous, `x` ticks the active row for the bulk
  // bar, Esc dismisses in layers (bulk selection first, then the row). Deciding
  // stays a CLICK — approve/deny move money, so no single-key shortcuts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      if (document.querySelector('[role="dialog"][data-state="open"]')) return;
      if (e.key === "ArrowDown" || e.key === "j" || e.key === "ArrowUp" || e.key === "k") {
        if (visibleInstances.length === 0) return;
        e.preventDefault();
        const idx = visibleInstances.findIndex((i) => i.key === activeKey);
        const down = e.key === "ArrowDown" || e.key === "j";
        const next =
          idx < 0
            ? down
              ? 0
              : visibleInstances.length - 1
            : Math.min(visibleInstances.length - 1, Math.max(0, idx + (down ? 1 : -1)));
        const inst = visibleInstances[next];
        select(inst);
        document.getElementById(rowDomId(inst.key))?.scrollIntoView({ block: "nearest" });
      } else if (e.key === "x" && activeKey) {
        toggleCheck(activeKey);
      } else if (e.key === "Escape") {
        if (checked.size > 0) setChecked(new Set());
        else setSelectedKey(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visibleInstances, activeKey, select, toggleCheck, checked.size]);

  // Prune ticks that no longer exist (decided elsewhere, agent filter changed).
  const checkedInstances = useMemo(
    () => orderedInstances.filter((i) => checked.has(i.key)),
    [orderedInstances, checked],
  );
  const checkedActions = useMemo(
    () => checkedInstances.reduce((n, i) => n + i.count, 0),
    [checkedInstances],
  );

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

  // The rail payload — memoized so the registered node is referentially stable
  // across render cycles (the RailProvider context change re-renders this page;
  // a fresh node each time would loop). Rebuilds only when its inputs change.
  const railInner = useMemo(() => {
    if (activeInstance) {
      return (
        <RailFrame title="Decision">
          <ApprovalCard
            framed={false}
            item={activeInstance.rep}
            groupCount={activeInstance.count}
            trust={trust.get(activeInstance.rep.agent_id)}
            busy={busyKey === activeInstance.key}
            onDecide={(d) => decide([activeInstance], d)}
          />
        </RailFrame>
      );
    }
    if (summary) {
      const onePattern = summary.single && summary.count > 1;
      return (
        <RailFrame title="Queue">
          <div className="flex flex-col gap-6 p-4">
            {/* The queue at a glance — label/value, the Linear properties rhythm. */}
            <dl className="flex flex-col gap-2.5">
              <SummaryRow label="Held" value={`${summary.count}`} />
              <SummaryRow label={summary.agents === 1 ? "Agent" : "Agents"} value={`${summary.agents}`} />
              <SummaryRow label={summary.rules === 1 ? "Rule" : "Rules"} value={`${summary.rules}`} />
              <SummaryRow label="Oldest" value={`${summary.oldestAge} ago`} />
              {summary.byValue.length < 2 && summary.range && (
                <SummaryRow label="Value" value={summary.range} />
              )}
            </dl>

            {/* Queue shape: how the held value distributes, so the reviewer reads
                the pattern before clearing it. Grey bars; color stays rationed. */}
            {summary.byValue.length >= 2 && (
              <section className="flex flex-col gap-2.5">
                <h3 className="text-[12px] text-muted">By value</h3>
                <div className="flex flex-col gap-2">
                  {summary.byValue.map((b) => (
                    <div key={b.value} className="flex items-center gap-3">
                      <span className="w-[52px] shrink-0 text-[12.5px] tabular-nums text-secondary">
                        {b.label}
                      </span>
                      <span className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-foreground/[0.06]">
                        <span
                          className="block h-full rounded-full bg-foreground/25"
                          style={{ width: `${Math.max(6, (b.count / summary.maxCount) * 100)}%` }}
                        />
                      </span>
                      <span className="w-4 shrink-0 text-right text-[12.5px] tabular-nums text-muted">
                        {b.count}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Triage insight, made ACTIONABLE: one agent under one rule means the
                queue clears as a single pattern — the link ticks every row and
                hands off to the bulk bar (decide there, with the count visible). */}
            {onePattern && (
              <p className="text-[12.5px] leading-relaxed text-secondary">
                One agent, one rule. You can clear the whole queue as a single pattern —{" "}
                <button
                  type="button"
                  onClick={() => setChecked(new Set(orderedInstances.map((i) => i.key)))}
                  className="font-medium text-accent outline-none hover:underline focus-visible:underline"
                >
                  select all {summary.count}
                </button>
                .
              </p>
            )}

            <p className="text-[12px] leading-relaxed text-muted">
              Select a row to decide it with full context.
            </p>
          </div>
        </RailFrame>
      );
    }
    return null;
  }, [activeInstance, summary, trust, busyKey, decide, orderedInstances]);

  return (
    <div className="relative flex h-full flex-col">
      {/* Toolbar — on the canvas (no fill), one hairline under it. The title
          aligns to the column's left edge; sort/filter are tertiary (muted). */}
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-8">
        <span className="text-[13px] font-medium">Approvals</span>
        {shown.length > 0 && (
          <span className="text-[12px] tabular-nums text-muted">
            {/* NumberFlow: the count DRAINS as decisions land — the digits
                rolling down is the queue's progress bar. */}
            <NumberFlow value={shown.length} locales="en-US" /> pending
          </span>
        )}
        <div className="ml-auto flex items-center gap-2">
          {orderedInstances.length > 1 && (
            <Segmented<SortKey>
              value={sort}
              onChange={setSort}
              options={[...SORTS]}
              ariaLabel="Sort approvals"
            />
          )}
          <AgentSelect value={agent} onChange={setAgent} />
        </div>
      </div>

      {/* The triage queue (LIST archetype). Rows are real aligned columns — amount,
          order, a flex reason that takes the slack, the age right-aligned — using
          width with MEANING. The list is capped at its content width (~1000px) and
          left-docked; the 280px rail is fixed at the right; the whitespace between
          flexes with the viewport (the only variable element). Globals (agent ·
          rule · value range) live in the group header; rows show only what varies. */}
      <div className="min-h-0 flex-1 overflow-auto">
        <div className="w-full px-8 py-6">
          {/* TERTIARY — the count + the honest retry note, quiet on the page ground,
              aligned to the same left edge (px-2) as the group lead below. */}
          {shown.length > 0 && (
            <div className="mb-6 px-2">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-[12.5px] text-muted">
                  <NumberFlow
                    value={shown.length}
                    locales="en-US"
                    className="font-medium tabular-nums text-secondary"
                  />{" "}
                  action{shown.length === 1 ? "" : "s"} waiting
                  {summary?.oldestAge && <> · oldest {summary.oldestAge} ago</>}
                </p>
                {ruleGroups.length > 1 && (
                  <button
                    type="button"
                    onClick={toggleAll}
                    className="shrink-0 text-[12px] text-muted outline-none hover:text-foreground focus-visible:underline"
                  >
                    {allCollapsed ? "Expand all" : "Collapse all"}
                  </button>
                )}
              </div>
              <p className="mt-1 max-w-prose text-[12.5px] leading-relaxed text-muted">
                Approving records the decision and arms a one-shot retry: when the agent retries the
                same call within 10 minutes, it executes once. warg never re-executes it for you.
              </p>
            </div>
          )}

          {decided.length > 0 && (
            <div className="mb-5 flex flex-col gap-1">
              {decided.map((d) => (
                <DecidedRow key={d.item.id} d={d} />
              ))}
            </div>
          )}

          {loading && shown.length === 0 ? (
            <div className="flex flex-col gap-2.5 px-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-6 w-full" />
              ))}
            </div>
          ) : shown.length === 0 ? (
            // Authored empty state — named + reassuring, never a blank canvas.
            <div className="px-2 py-12">
              <p className="text-[14px] font-medium text-foreground">
                {agent ? "No actions waiting for this agent" : "No actions waiting"}
              </p>
              <p className="mt-1 max-w-md text-[13px] text-muted">
                Agents are running within policy. Actions matching a{" "}
                <span className="font-medium text-foreground">require approval</span> rule are held
                here for a human decision.
              </p>
            </div>
          ) : (
            <ListView className="gap-6">
              {ruleGroups.map((g) => {
                const multi = ruleGroups.length > 1;
                const open = !multi || !collapsed.has(g.key);
                const range = rangeOf(g.field, g.min, g.max);
                return (
                  <div key={g.key}>
                    {/* PRIMARY — the group line wins: prominent Inter lead, the rule
                        expression (code) stays mono in the muted support, and the
                        tampered trust chip gets alarm presence on the right. */}
                    <ListGroupHeader
                      prominent
                      label={
                        <>
                          {g.action}
                          <span className="font-normal text-muted"> · {g.agentId}</span>
                        </>
                      }
                      support={
                        <>
                          {g.count} held{range ? ` · ${range}` : ""}
                          {g.ruleExpr && (
                            <>
                              {" · caught by "}
                              <span className="font-mono">{g.ruleExpr}</span>
                            </>
                          )}
                        </>
                      }
                      open={open}
                      onToggle={multi ? () => toggleGroup(g.key) : undefined}
                    >
                      {g.trust && <TrustChip trust={g.trust} prominent />}
                    </ListGroupHeader>

                    {/* SECONDARY — instance rows: only what varies (amount + age). */}
                    {open && (
                      <div className="mt-1.5">
                        {g.instances.map((inst) => {
                          const trig = triggerValue(inst.rep);
                          const order = orderLabel(inst.rep);
                          const reason = rowReason(inst.rep);
                          const isActive = inst.key === activeKey;
                          const isChecked = checked.has(inst.key);
                          return (
                            <ListRow
                              key={inst.key}
                              id={rowDomId(inst.key)}
                              dense
                              onClick={() => select(inst)}
                              selected={isActive}
                              ariaCurrent={isActive}
                              className="group pl-1"
                            >
                              {/* Aligned columns (fixed-width amount + order, flex reason),
                                  flowing on the row grammar — no boxed-cell grid. */}
                              <ListIdentity className="gap-3">
                                {/* The Linear bulk-select checkbox: invisible until the
                                    row is hovered or it's ticked; feeds the floating bar. */}
                                <span
                                  role="checkbox"
                                  aria-checked={isChecked}
                                  aria-label="Select for bulk decision"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleCheck(inst.key);
                                  }}
                                  className={cn(
                                    "grid h-[15px] w-[15px] shrink-0 cursor-pointer place-items-center rounded-[4px] border transition-opacity duration-100",
                                    isChecked
                                      ? "border-accent bg-accent text-white opacity-100"
                                      : "border-border-strong bg-card opacity-0 group-hover:opacity-100",
                                  )}
                                >
                                  {isChecked && <Check size={10} weight="bold" />}
                                </span>
                                <StatusGlyph state="held" dense />
                                {trig ? (
                                  <span className="w-[72px] shrink-0 text-[13px] tabular-nums text-foreground">
                                    {fmtTrigger(trig)}
                                  </span>
                                ) : (
                                  <span className="shrink-0 text-[13px] text-foreground">
                                    {inst.rep.tool_name ?? inst.rep.action_type}
                                  </span>
                                )}
                                {order && (
                                  <span className="hidden w-[92px] shrink-0 truncate text-[12px] tabular-nums text-muted sm:block">
                                    {order}
                                  </span>
                                )}
                                {reason && (
                                  <span className="min-w-0 flex-1 truncate text-[13px] text-secondary">
                                    {reason}
                                  </span>
                                )}
                                {inst.count > 1 && (
                                  <span className="shrink-0 text-[11px] tabular-nums text-faint">
                                    ×{inst.count}
                                  </span>
                                )}
                              </ListIdentity>
                              <ListProps>
                                <Prop className="tabular-nums text-faint">
                                  {fmtRowTime(inst.rep.timestamp)}
                                </Prop>
                              </ListProps>
                            </ListRow>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </ListView>
          )}
        </div>
      </div>

      {/* The floating bulk bar (Linear's "N selected · Actions" pill): appears
          the moment anything is ticked, floats above the list bottom-center,
          and clears the selection in one decision. ui-enter = the discrete
          fade/rise on mount. */}
      {checkedInstances.length > 0 && (
        <div className="ui-enter absolute bottom-5 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 rounded-lg border border-border-strong bg-card py-1 pl-3 pr-1 shadow-[0_2px_4px_rgb(16_18_23_/_0.04),0_12px_32px_-8px_rgb(16_18_23_/_0.16)]">
          <span className="text-[12.5px] tabular-nums text-foreground">
            <NumberFlow value={checkedActions} locales="en-US" /> selected
          </span>
          <button
            type="button"
            aria-label="Clear selection"
            onClick={() => setChecked(new Set())}
            className="ui-tap ml-0.5 grid h-6 w-6 place-items-center rounded-md text-muted outline-none hover:bg-foreground/[0.05] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
          >
            <X size={12} weight="bold" />
          </button>
          <span aria-hidden className="mx-1.5 h-4 w-px bg-border" />
          <Button
            variant="neutral"
            size="sm"
            disabled={busyKey === "__bulk__"}
            onClick={() => void decide(checkedInstances, "deny")}
          >
            <X size={13} weight="bold" />
            Deny
          </Button>
          <Button
            size="sm"
            disabled={busyKey === "__bulk__"}
            onClick={() => void decide(checkedInstances, "approve")}
          >
            <Check size={13} weight="bold" />
            Approve
          </Button>
        </div>
      )}

      {/* Hand the decide-with-context payload to the frame's rail slot. */}
      <ConsoleRail>{railInner}</ConsoleRail>
    </div>
  );
}

/* The rail's own header rhythm — a 12px-tall title strip matching the toolbar,
 * so the rail aligns with the content canvas across the hairline. */
function RailFrame({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-full flex-col">
      <div className="flex h-12 shrink-0 items-center border-b border-border px-4 text-[13px] font-medium">
        {title}
      </div>
      {children}
    </div>
  );
}

/* One label→value line — the rail's repeating summary grammar. */
function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-[12.5px] text-muted">{label}</dt>
      <dd className="text-[13px] tabular-nums text-foreground">{value}</dd>
    </div>
  );
}

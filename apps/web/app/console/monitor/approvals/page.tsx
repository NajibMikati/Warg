"use client";

/*
 * APPROVALS — human-in-the-loop TRIAGE QUEUE for require_approval rules. Lists
 * actions the SDK HELD (status='pending') as compact, scannable rows; selecting
 * one opens a "decide with context" detail (inline pane ≥1024px, drawer below)
 * that shows the matched rule, blast radius, reversibility/inverse, agent trust
 * and reasoning, then Approve/Deny.
 *
 * Identical held actions (same agent + action + inputs) collapse into one row
 * with a count; one decision applies to the whole group — the antidote to a wall
 * of near-identical cards. Decision semantics are unchanged: approve → armed
 * one-shot retry grant; deny → blocked; the held event is never rewritten.
 *
 * Live: polls + Supabase Realtime so newly-held actions appear without refresh.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { Tray, X } from "@phosphor-icons/react";
import { Skeleton } from "@/components/ui/skeleton";
import { AgentFilter } from "../../agent-filter";
import { getBrowserSupabase } from "@/lib/supabase-browser";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";
import {
  ApprovalCard,
  ApprovalRow,
  DecidedRow,
  ageSince,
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

interface Group {
  key: string;
  items: Approval[];
  rep: Approval;
  count: number;
}

/* Decision rows the server reports (decisions made elsewhere, e.g. Slack). */
interface ServerDecided {
  id: string;
  decision: "approved" | "denied";
  via: string;
  grant: Decided["grant"];
}

/** Identical held actions group on agent + action + tool + canonical inputs. */
function groupKey(item: Approval): string {
  const inp = item.inputs ?? {};
  const stable = Object.keys(inp)
    .filter((k) => k !== "account_id")
    .sort()
    .map((k) => `${k}:${JSON.stringify(inp[k])}`)
    .join("|");
  return `${item.agent_id}|${item.action_type}|${item.tool_name ?? ""}|${stable}`;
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
  const [trust, setTrust] = useState<Map<string, TrustContext>>(new Map());

  // Pending items scoped to the selected agent (empty = all agents).
  const shown = useMemo(
    () => (agent ? items.filter((i) => i.agent_id === agent) : items),
    [items, agent],
  );

  // Collapse identical held actions into groups, then order by the chosen sort.
  const groups = useMemo<Group[]>(() => {
    const map = new Map<string, Approval[]>();
    for (const it of shown) {
      const k = groupKey(it);
      const arr = map.get(k);
      if (arr) arr.push(it);
      else map.set(k, [it]);
    }
    const gs = Array.from(map.entries()).map(([key, arr]) => {
      const sorted = [...arr].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
      return { key, items: sorted, rep: sorted[0], count: sorted.length };
    });
    gs.sort((a, b) => {
      if (sort === "value") {
        const av = triggerValue(a.rep)?.value ?? -Infinity;
        const bv = triggerValue(b.rep)?.value ?? -Infinity;
        if (bv !== av) return bv - av;
      }
      return a.rep.timestamp.localeCompare(b.rep.timestamp); // oldest first
    });
    return gs;
  }, [shown, sort]);

  const activeKey = selectedKey && groups.some((g) => g.key === selectedKey)
    ? selectedKey
    : (groups[0]?.key ?? null);
  const activeGroup = groups.find((g) => g.key === activeKey) ?? null;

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

  // One decision applied to a whole group of identical held actions: same
  // endpoint, once per held event id. No new decision semantics.
  const decide = async (group: Group, decision: "approve" | "deny") => {
    setBusyKey(group.key);
    const ids = new Set(group.items.map((i) => i.id));
    setItems((prev) => prev.filter((x) => !ids.has(x.id)));
    try {
      const results = await Promise.all(
        group.items.map(async (item) => {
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

  const single = shown.length === 1 ? groups[0] ?? null : null;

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
          {groups.length > 1 && <SortControl value={sort} onChange={setSort} />}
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
              {/* Triage list rail */}
              <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
                {groups.map((g) => (
                  <ApprovalRow
                    key={g.key}
                    item={g.rep}
                    count={g.count}
                    trust={trust.get(g.rep.agent_id)}
                    selected={g.key === activeKey}
                    onSelect={() => {
                      setSelectedKey(g.key);
                      setDrawerOpen(true);
                    }}
                  />
                ))}
              </div>

              {/* Detail pane (inline ≥1024px) */}
              <div className="hidden self-start lg:sticky lg:top-0 lg:block">
                {activeGroup && (
                  <ApprovalCard
                    item={activeGroup.rep}
                    groupCount={activeGroup.count}
                    trust={trust.get(activeGroup.rep.agent_id)}
                    busy={busyKey === activeGroup.key}
                    onDecide={(d) => decide(activeGroup, d)}
                  />
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Detail drawer (<1024px). Dim-only backdrop, no shadow. */}
      {activeGroup && !single && (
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
                item={activeGroup.rep}
                groupCount={activeGroup.count}
                trust={trust.get(activeGroup.rep.agent_id)}
                busy={busyKey === activeGroup.key}
                onDecide={(d) => decide(activeGroup, d)}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

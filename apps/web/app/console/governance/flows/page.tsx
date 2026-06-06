"use client";

/*
 * Governance → Flows. A left list of saved guardrail flows; selecting one opens
 * it in the canvas to the right. "New flow" creates an empty flow (seeded with a
 * trigger) and opens it. Enabled flows compile into the live policy engine.
 */

import { useCallback, useEffect, useState } from "react";
import { Plus, ShieldCheck, FlowArrow, Trash } from "@phosphor-icons/react";
import FlowCanvas from "@/components/governance/flow-canvas";
import type { StoredFlow } from "@/lib/store";
import { CONSOLE_ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";

interface ActivityLite {
  flow_id: string;
  fired: number;
  last_fired: string | null;
}

export default function FlowsPage() {
  const account = CONSOLE_ACCOUNT;
  const [flows, setFlows] = useState<StoredFlow[]>([]);
  const [activity, setActivity] = useState<Record<string, ActivityLite>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(
    (selectId?: string) => {
      fetch(`/api/governance/flows?account_id=${account}`, { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => {
          const list = (d.flows ?? []) as StoredFlow[];
          setFlows(list);
          setSelected((cur) => selectId ?? cur ?? list[0]?.id ?? null);
        })
        .catch(() => {})
        .finally(() => setLoading(false));
    },
    [account],
  );

  useEffect(() => load(), [load]);

  // Last-fired / fired counts from real-event correlation.
  useEffect(() => {
    let alive = true;
    const run = () =>
      fetch(`/api/governance/activity?account_id=${account}`, { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => {
          if (!alive) return;
          const map: Record<string, ActivityLite> = {};
          for (const a of d.activity ?? []) map[a.flow_id] = a;
          setActivity(map);
        })
        .catch(() => {});
    void run();
    const t = setInterval(run, 12000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [account]);

  const newFlow = useCallback(async () => {
    const trigger = {
      id: `trigger_${Date.now().toString(36)}`,
      type: "trigger",
      position: { x: 80, y: 80 },
      data: { actionType: "", agentId: "" },
    };
    const res = await fetch("/api/governance/flows", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        account_id: account,
        name: `Flow ${flows.length + 1}`,
        graph: { nodes: [trigger], edges: [] },
      }),
    });
    const d = await res.json();
    if (d.flow) load(d.flow.id);
  }, [account, flows.length, load]);

  const removeFlow = useCallback(
    async (id: string) => {
      await fetch(`/api/governance/flows?id=${id}&account_id=${account}`, { method: "DELETE" });
      setSelected((cur) => (cur === id ? null : cur));
      load();
    },
    [account, load],
  );

  const current = flows.find((f) => f.id === selected) ?? null;

  return (
    <div className="flex h-full min-h-0">
      {/* Saved flows list */}
      <aside className="flex w-[252px] shrink-0 flex-col border-r border-border bg-surface">
        <div className="flex h-12 shrink-0 items-center justify-between border-b border-border px-3">
          <span className="text-[13px] font-semibold text-foreground">Flows</span>
          <button
            type="button"
            onClick={newFlow}
            className="flex h-7 items-center gap-1 rounded-md bg-accent px-2 text-[12px] font-medium text-white transition-colors hover:bg-accent-hover"
          >
            <Plus size={13} weight="bold" /> New flow
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          {loading ? (
            <div className="space-y-1.5 p-1">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-12 animate-pulse rounded-md bg-foreground/[0.04]" />
              ))}
            </div>
          ) : flows.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-3 py-10 text-center">
              <ShieldCheck size={26} className="text-faint" />
              <p className="text-[12.5px] text-muted">No flows yet.</p>
              <button onClick={newFlow} className="text-[12.5px] font-medium text-accent hover:underline">
                Create your first guardrail
              </button>
            </div>
          ) : (
            <ul className="flex flex-col gap-0.5">
              {flows.map((f) => {
                const a = activity[f.id];
                return (
                  <li
                    key={f.id}
                    className={cn(
                      "group relative flex flex-col gap-0.5 rounded-md border px-2.5 py-2 transition-colors",
                      selected === f.id
                        ? "border-border-strong bg-card"
                        : "border-transparent hover:bg-foreground/[0.04]",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => setSelected(f.id)}
                      className="flex flex-col gap-0.5 text-left outline-none"
                    >
                      <div className="flex items-center gap-2 pr-5">
                        <span
                          className={cn(
                            "h-1.5 w-1.5 shrink-0 rounded-full",
                            f.enabled ? "bg-verified" : "bg-muted/50",
                          )}
                          title={f.enabled ? "Enabled" : "Disabled"}
                        />
                        <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground">
                          {f.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 pl-3.5 font-mono text-[10.5px] text-muted">
                        <span>{f.enabled ? "enabled" : "disabled"}</span>
                        <span className="text-faint">·</span>
                        <span>{a?.last_fired ? `fired ${timeAgo(a.last_fired)}` : "never fired"}</span>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeFlow(f.id)}
                      aria-label="Delete flow"
                      className="absolute right-1.5 top-1.5 hidden rounded p-1 text-muted transition-colors hover:bg-blocked/10 hover:text-blocked group-hover:block"
                    >
                      <Trash size={13} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>

      {/* Canvas */}
      <div className="min-w-0 flex-1">
        {current ? (
          <FlowCanvas
            key={current.id}
            flow={current}
            accountId={account}
            onChanged={() => load()}
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
            <FlowArrow size={32} className="text-faint" />
            <div>
              <p className="text-[14px] font-medium text-foreground">No flow selected</p>
              <p className="mt-0.5 text-[13px] text-muted">
                Pick a flow on the left, or create a new guardrail.
              </p>
            </div>
            <button
              onClick={newFlow}
              className="flex h-8 items-center gap-1.5 rounded-md bg-accent px-3 text-[13px] font-medium text-white hover:bg-accent-hover"
            >
              <Plus size={14} weight="bold" /> New flow
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function timeAgo(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

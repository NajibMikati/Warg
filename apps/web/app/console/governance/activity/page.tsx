"use client";

/*
 * Governance → Activity. Which flows fired on what. Recent real events are
 * replayed through each flow's compiled rules using the SAME policy engine, so
 * this is honest analytics over real evidence — not a separate simulation.
 */

import { useCallback, useEffect, useState } from "react";
import { Prohibit, Hourglass, ChartLineUp, ArrowClockwise } from "@phosphor-icons/react";
import { CONSOLE_ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";

interface ActivityEvent {
  event_id: string;
  agent_id: string;
  action_type: string;
  outcome: "block" | "require_approval";
  field: string;
  operator: string;
  threshold: number;
  observed?: number;
  timestamp: string;
}
interface ActivityRow {
  flow_id: string;
  flow_name: string;
  enabled: boolean;
  rules: number;
  fired: number;
  blocked: number;
  approvals: number;
  last_fired: string | null;
  recent: ActivityEvent[];
}

export default function ActivityPage() {
  const account = CONSOLE_ACCOUNT;
  const [rows, setRows] = useState<ActivityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch(`/api/governance/activity?account_id=${account}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setRows((d.activity ?? []) as ActivityRow[]))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [account]);

  useEffect(() => {
    load();
    const t = setInterval(load, 12000);
    return () => clearInterval(t);
  }, [load]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-border bg-surface px-4">
        <div>
          <h1 className="text-[14px] font-semibold text-foreground">Activity</h1>
        </div>
        <button
          type="button"
          onClick={load}
          className="flex h-7 items-center gap-1.5 rounded-md border border-border px-2 text-[12px] text-muted transition-colors hover:bg-foreground/[0.04] hover:text-foreground"
        >
          <ArrowClockwise size={13} /> Refresh
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        <p className="mb-4 max-w-2xl text-[13px] text-muted">
          Recent events replayed through each flow’s compiled rules. Counts reflect how often a flow
          would fire on the latest events.
        </p>

        {loading ? (
          <div className="space-y-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-14 animate-pulse rounded-lg bg-foreground/[0.04]" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-16 text-center">
            <ChartLineUp size={28} className="text-faint" />
            <p className="text-[13px] text-muted">No flows yet. Create one in Flows.</p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-lg border border-border">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-border bg-surface text-left text-[11px] uppercase tracking-wide text-faint">
                  <th className="px-3 py-2 font-semibold">Flow</th>
                  <th className="px-3 py-2 font-semibold">Status</th>
                  <th className="px-3 py-2 text-right font-semibold">Rules</th>
                  <th className="px-3 py-2 text-right font-semibold">Fired</th>
                  <th className="px-3 py-2 text-right font-semibold">Blocked</th>
                  <th className="px-3 py-2 text-right font-semibold">Approvals</th>
                  <th className="px-3 py-2 text-right font-semibold">Last fired</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <FlowRows key={r.flow_id} row={r} open={open === r.flow_id} onToggle={() => setOpen(open === r.flow_id ? null : r.flow_id)} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function FlowRows({ row, open, onToggle }: { row: ActivityRow; open: boolean; onToggle: () => void }) {
  return (
    <>
      <tr
        className="cursor-pointer border-b border-border transition-colors hover:bg-foreground/[0.03]"
        onClick={onToggle}
      >
        <td className="px-3 py-2.5 font-medium text-foreground">{row.flow_name}</td>
        <td className="px-3 py-2.5">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-1.5 py-0.5 text-[11px] font-medium",
              row.enabled ? "bg-verified/10 text-verified" : "bg-foreground/[0.06] text-muted",
            )}
          >
            <span className={cn("h-1.5 w-1.5 rounded-full", row.enabled ? "bg-verified" : "bg-muted")} />
            {row.enabled ? "enabled" : "disabled"}
          </span>
        </td>
        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-muted">{row.rules}</td>
        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-foreground">{row.fired}</td>
        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-blocked">{row.blocked}</td>
        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-pending">{row.approvals}</td>
        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-muted">
          {row.last_fired ? new Date(row.last_fired).toLocaleString() : "—"}
        </td>
      </tr>
      {open && row.recent.length > 0 && (
        <tr className="border-b border-border bg-surface/50">
          <td colSpan={7} className="px-3 py-2">
            <ul className="divide-y divide-border">
              {row.recent.map((e) => (
                <li key={e.event_id} className="flex items-center gap-3 py-1.5 font-mono text-[11.5px]">
                  {e.outcome === "block" ? (
                    <Prohibit size={13} className="text-blocked" />
                  ) : (
                    <Hourglass size={13} className="text-pending" />
                  )}
                  <span className="text-foreground">{e.action_type}</span>
                  <span className="text-muted">{e.agent_id}</span>
                  <span className="text-faint">
                    {e.field} {e.operator} {e.threshold}
                    {e.observed !== undefined ? ` · observed ${e.observed}` : ""}
                  </span>
                  <span className="ml-auto text-faint">{new Date(e.timestamp).toLocaleTimeString()}</span>
                </li>
              ))}
            </ul>
          </td>
        </tr>
      )}
    </>
  );
}

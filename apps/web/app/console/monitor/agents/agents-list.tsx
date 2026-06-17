"use client";

/*
 * AGENTS. The multi-agent overview and primary entry point. Lists every distinct
 * agent the account has sent events under (derived from events; an agent exists
 * once it sends one, no registration). Dense, scannable table: agent_id, last
 * active, total events, per-status counts, and a recomputed verified column.
 * Clicking a row drills into that agent's scoped events and runs.
 *
 * Handles any number of agents (counts come from a server-side GROUP BY). Live
 * via Supabase Realtime, with a slow poll fallback.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowsClockwise, ShieldWarning, Robot } from "@phosphor-icons/react";
import { SkeletonRows } from "@/components/ui/skeleton";
import { getBrowserSupabase } from "@/lib/supabase-browser";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";
import { AGENTS_GRID as GRID, AgentsHeader, AgentCells, type AgentRow } from "./agent-table";

const POLL_MS = 8000;

export function AgentsList() {
  const [agents, setAgents] = useState<AgentRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/agents?account_id=${encodeURIComponent(ACCOUNT)}`, {
        cache: "no-store",
      });
      const data = await res.json();
      setAgents(data.agents ?? []);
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

  // New agents / new activity appear without a refresh.
  useEffect(() => {
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    const channel = supabase
      .channel("agents-feed")
      .on("postgres_changes", { event: "*", schema: "public", table: "events" }, () => void load())
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [load]);

  const tampered = agents.filter((a) => a.integrity.state === "tampered").length;

  return (
    <div className="flex h-full flex-col">
      {/* Toolbar */}
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-surface px-4">
        <span className="text-[13px] font-medium">Agents</span>
        <span className="rounded-full bg-foreground/[0.06] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-muted">
          {agents.length}
        </span>
        <button
          onClick={() => void load()}
          aria-label="Refresh"
          className="ml-auto grid h-[26px] w-[26px] place-items-center rounded-md border border-border bg-card text-muted outline-none transition-colors duration-150 hover:border-border-strong hover:text-foreground"
        >
          <ArrowsClockwise size={14} />
        </button>
      </div>

      {/* Table */}
      <div className="min-h-0 flex-1 overflow-auto">
        <div className="min-w-[920px]">
          <AgentsHeader />

          {loading && agents.length === 0 ? (
            <SkeletonRows grid={GRID} cols={6} rows={8} rowClassName="h-10" />
          ) : agents.length === 0 ? (
            <EmptyState />
          ) : (
            agents.map((a, i) => (
              <Link
                key={a.agent_id}
                href={`/console/monitor/agents/${encodeURIComponent(a.agent_id)}`}
                className={cn(
                  GRID,
                  "h-10 cursor-pointer transition-colors duration-100",
                  "[@media(hover:hover)and(pointer:fine)]:hover:bg-foreground/[0.03]",
                )}
              >
                <AgentCells a={a} index={i + 1} />
              </Link>
            ))
          )}
        </div>
      </div>

      {/* Footer. The per-row "verified" column is the single source for
          verification on this screen; the footer only reports tampering when it
          actually occurs (a signal worth surfacing), never a duplicate badge. */}
      <div className="flex h-9 shrink-0 items-center justify-between border-t border-border bg-surface px-3 text-[12px] text-muted">
        <span className="tabular-nums">
          {agents.length} agent{agents.length === 1 ? "" : "s"}
        </span>
        {agents.length > 0 && tampered > 0 && (
          <span className="inline-flex items-center gap-1.5 rounded-md bg-tampered/10 px-2 py-1 font-medium text-tampered">
            <ShieldWarning size={14} weight="fill" />
            {tampered} agent{tampered === 1 ? "" : "s"} tampered
          </span>
        )}
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-20 text-center">
      <span className="grid h-10 w-10 place-items-center rounded-md border border-border text-muted">
        <Robot size={20} />
      </span>
      <p className="text-[14px] font-medium text-foreground">No agents yet</p>
      <p className="max-w-sm text-[13px] text-muted">
        Any agent that sends events under this account&apos;s key appears here. Set a
        distinct <code className="font-mono text-secondary">x-warg-agent-id</code> per agent.
      </p>
      <Link
        href="/console/settings/connect"
        className="mt-1 inline-flex items-center gap-1 rounded text-[13px] font-medium text-accent outline-none transition-colors duration-150 hover:text-accent/80 focus-visible:ring-2 focus-visible:ring-accent/50"
      >
        Connect one →
      </Link>
    </div>
  );
}

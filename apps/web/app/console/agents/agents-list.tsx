"use client";

/*
 * AGENTS — the multi-agent overview and primary entry point. Lists every
 * distinct agent the account has sent events under (derived from events; an
 * agent "exists" once it sends one — no registration). Dense, scannable Studio
 * table: agent_id · last active · total actions · per-status counts · a recomputed
 * integrity roll-up. Clicking a row drills into that agent's scoped events + runs.
 *
 * Agent-count-agnostic: handles any number of agents (the counts come from a
 * server-side GROUP BY). Live via Supabase Realtime, with a slow poll fallback.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  RefreshCw,
  ChevronRight,
  ShieldCheck,
  ShieldAlert,
  Bot,
} from "lucide-react";
import { CollapseButton } from "@/components/sidebar-state";
import { SkeletonRows } from "@/components/ui/skeleton";
import { getBrowserSupabase } from "@/lib/supabase-browser";
import { fmtTime } from "@/lib/event-format";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";

interface AgentRow {
  agent_id: string;
  total: number;
  completed: number;
  failed: number;
  blocked: number;
  pending: number;
  sessions: number;
  last_active: string;
  integrity: { state: "verified" | "tampered" | "checking"; checked: number; tampered: number };
}

const POLL_MS = 8000;
const GRID =
  "grid grid-cols-[48px_minmax(160px,1.2fr)_180px_90px_minmax(220px,1fr)_150px_40px]";
const COLS = ["agent_id", "last_active", "actions", "status", "integrity", ""];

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
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border bg-surface px-2">
        <CollapseButton />
        <span className="h-4 w-px bg-border" />
        <Bot className="h-4 w-4 text-muted" strokeWidth={2} />
        <span className="text-[12.5px] font-medium">Agents</span>
        <span className="rounded-full bg-foreground/[0.06] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-muted">
          {agents.length}
        </span>
        <button
          onClick={() => void load()}
          aria-label="Refresh"
          className="ml-auto grid h-[26px] w-[26px] place-items-center rounded-md border border-border bg-card text-muted outline-none transition-colors duration-150 hover:border-border-strong hover:text-foreground"
        >
          <RefreshCw className="h-3.5 w-3.5" strokeWidth={2} />
        </button>
      </div>

      {/* Table */}
      <div className="min-h-0 flex-1 overflow-auto">
        <div className="min-w-[920px]">
          <div className={cn(GRID, "h-9 bg-surface")}>
            <div className="border-b border-r border-border" />
            {COLS.map((c, i) => (
              <div
                key={c || `c${i}`}
                className="flex items-center border-b border-r border-border px-3 last:border-r-0"
              >
                <span className="truncate font-mono text-[12px] font-medium text-foreground">
                  {c}
                </span>
              </div>
            ))}
          </div>

          {loading && agents.length === 0 ? (
            <SkeletonRows grid={GRID} cols={6} rows={8} rowClassName="h-11" />
          ) : agents.length === 0 ? (
            <EmptyState />
          ) : (
            agents.map((a, i) => (
              <Link
                key={a.agent_id}
                href={`/console/agents/${encodeURIComponent(a.agent_id)}`}
                className={cn(
                  GRID,
                  "h-11 cursor-pointer transition-colors duration-100",
                  "[@media(hover:hover)and(pointer:fine)]:hover:bg-foreground/[0.03]",
                )}
              >
                <div className="flex items-center justify-center border-b border-r border-border text-[11px] tabular-nums text-faint">
                  {i + 1}
                </div>
                <div className="flex items-center gap-2 overflow-hidden border-b border-r border-border px-3">
                  <span className="truncate font-mono text-[12.5px] text-foreground">{a.agent_id}</span>
                  <span className="shrink-0 text-[11px] text-faint">
                    {a.sessions} run{a.sessions === 1 ? "" : "s"}
                  </span>
                </div>
                <div className="flex items-center overflow-hidden border-b border-r border-border px-3">
                  <span className="truncate font-mono text-[12px] text-faint">
                    {fmtTime(a.last_active)}
                  </span>
                </div>
                <div className="flex items-center border-b border-r border-border px-3 text-[12.5px] tabular-nums">
                  {a.total}
                </div>
                <div className="flex items-center gap-2.5 overflow-hidden border-b border-r border-border px-3">
                  <StatusCounts a={a} />
                </div>
                <div className="flex items-center border-b border-r border-border px-3">
                  <IntegrityRollup integrity={a.integrity} />
                </div>
                <div className="flex items-center justify-center border-b border-border">
                  <ChevronRight className="h-4 w-4 text-muted" strokeWidth={2} />
                </div>
              </Link>
            ))
          )}
        </div>
      </div>

      {/* Footer */}
      <div className="flex h-9 shrink-0 items-center justify-between border-t border-border bg-surface px-3 text-[12px] text-muted">
        <span className="tabular-nums">
          {agents.length} agent{agents.length === 1 ? "" : "s"}
        </span>
        {agents.length > 0 &&
          (tampered === 0 ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-verified">
              <ShieldCheck className="h-3.5 w-3.5" strokeWidth={2} />
              All agents verified
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-md bg-tampered/10 px-2 py-1 font-medium text-tampered">
              <ShieldAlert className="h-3.5 w-3.5" strokeWidth={2} />
              {tampered} agent{tampered === 1 ? "" : "s"} tampered
            </span>
          ))}
      </div>
    </div>
  );
}

/* Per-status counts as small dotted chips; zero-count statuses are omitted. */
function StatusCounts({ a }: { a: AgentRow }) {
  const items: { key: string; n: number; dot: string }[] = [
    { key: "completed", n: a.completed, dot: "bg-verified" },
    { key: "failed", n: a.failed, dot: "bg-failed" },
    { key: "blocked", n: a.blocked, dot: "bg-blocked" },
    { key: "pending", n: a.pending, dot: "bg-pending" },
  ].filter((x) => x.n > 0);

  if (items.length === 0) return <span className="text-[12px] text-muted">—</span>;

  return (
    <span className="flex items-center gap-2.5 truncate">
      {items.map((x) => (
        <span key={x.key} className="inline-flex items-center gap-1 text-[12px] text-muted">
          <span className={cn("h-1.5 w-1.5 rounded-full", x.dot)} />
          <span className="tabular-nums text-foreground">{x.n}</span>
          <span className="hidden lg:inline">{x.key}</span>
        </span>
      ))}
    </span>
  );
}

/* High-contrast integrity roll-up — never regress the hero badge. */
function IntegrityRollup({ integrity }: { integrity: AgentRow["integrity"] }) {
  if (integrity.state === "checking") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-1.5 py-0.5 text-[11px] font-medium text-muted">
        <span className="h-1.5 w-1.5 rounded-full bg-pending" />
        checking…
      </span>
    );
  }
  if (integrity.state === "tampered") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-tampered/40 bg-tampered/10 px-1.5 py-0.5 text-[11px] font-semibold text-tampered">
        <ShieldAlert className="h-3.5 w-3.5" strokeWidth={2.75} />
        {integrity.tampered} tampered
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-verified/30 bg-verified/10 px-1.5 py-0.5 text-[11px] font-semibold text-verified">
      <ShieldCheck className="h-3.5 w-3.5" strokeWidth={2.75} />
      All verified
    </span>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-20 text-center">
      <span className="grid h-10 w-10 place-items-center rounded-full border border-dashed border-border text-muted">
        <Bot className="h-5 w-5" strokeWidth={1.75} />
      </span>
      <p className="text-[14px] font-medium text-foreground">No agents yet</p>
      <p className="max-w-sm text-[13px] text-muted">
        Any agent that sends events under this account&apos;s key appears here — set a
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

"use client";

/*
 * AGENTS — page thesis (Linear "List + rail" archetype).
 *   JOB:      see each agent's standing at a glance.
 *   ANSWER:   its integrity (tampered count) and trust tier.
 *   NEXT:     inspect an agent (peek in the rail; "Open agent →" for its full home).
 *   SUPPRESS: per-status counts + cost detail until selected.
 *
 * An agent exists by sending ≥1 event (no registration); the list is derived
 * server-side and scales to any count. Composed from the console list/row grammar
 * — flowing rows on the page ground, no boxed grid / index / chevron, the whole-row
 * wash is the affordance. Integrity is the one rationed color (DESIGN §2): the
 * leading StatusGlyph carries clean-vs-broken, and a tampered agent adds the one
 * red property ("N tampered"). Trust tier + counts ride quiet in Inter tabular-nums.
 * Selecting an agent opens its peek in the 280px rail; selection is sticky via
 * ?agent=<id>. Live via Supabase Realtime with a slow poll fallback.
 */

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowsClockwise, Robot } from "@phosphor-icons/react";
import { Segmented } from "@/components/console/segmented";
import { StatusGlyph } from "@/components/console/status-glyph";
import { ListIdentity, ListProps, ListRow, ListView, Prop } from "@/components/console/list";
import { ConsoleRail, useConsoleRail } from "@/components/console/rail";
import { Skeleton } from "@/components/ui/skeleton";
import { getBrowserSupabase } from "@/lib/supabase-browser";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import type { AgentRow } from "./agent-table";
import {
  AgentRail,
  AgentsIdleRail,
  agentGlyph,
  tierLabel,
  type AgentTrust,
  type AgentsSummary,
} from "./agent-rail";

const POLL_MS = 8000;

const VIEWS = [
  { value: "all", label: "All" },
  { value: "tampered", label: "Tampered" },
] as const;
type View = (typeof VIEWS)[number]["value"];

/** Stable DOM id for an agent row (so a returning selection can scroll into view). */
function rowDomId(agentId: string): string {
  return `agent-row-${agentId}`;
}

/** Compact relative age: "just now" / "5m" / "3h" / "2 days". */
function relTime(iso: string): string {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.round(h / 24);
  return `${d} day${d === 1 ? "" : "s"}`;
}

// useSearchParams (the sticky-selection ?agent=<id> state) needs a Suspense
// boundary so the route can prerender without a CSR bailout (Next 14).
export function AgentsList() {
  return (
    <Suspense fallback={<div className="flex h-full flex-col" />}>
      <AgentsView />
    </Suspense>
  );
}

function AgentsView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  // URL is the source of truth for selection, so it survives the drill-in to
  // /agents/[id] and the BACK trip home (master-detail: sticky until changed).
  const selectedId = searchParams.get("agent");

  const [view, setView] = useState<View>("all");
  const [agents, setAgents] = useState<AgentRow[]>([]);
  const [trust, setTrust] = useState<Record<string, AgentTrust>>({});
  const [loading, setLoading] = useState(true);

  const { openRail } = useConsoleRail();
  const openRef = useRef(openRail);
  openRef.current = openRail;

  const load = useCallback(async () => {
    try {
      const [agentsRes, trustRes] = await Promise.all([
        fetch(`/api/agents?account_id=${encodeURIComponent(ACCOUNT)}`, { cache: "no-store" }),
        fetch(`/api/governance/trust?account_id=${encodeURIComponent(ACCOUNT)}`, {
          cache: "no-store",
        }),
      ]);
      const agentsData = await agentsRes.json();
      setAgents(agentsData.agents ?? []);

      const trustData = await trustRes.json();
      const map: Record<string, AgentTrust> = {};
      for (const t of (trustData.agents ?? []) as AgentTrust[]) map[t.agent_id] = t;
      setTrust(map);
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

  const tamperedCount = useMemo(
    () => agents.filter((a) => a.integrity.state === "tampered").length,
    [agents],
  );

  const shown = useMemo(
    () => (view === "tampered" ? agents.filter((a) => a.integrity.state === "tampered") : agents),
    [agents, view],
  );

  const summary = useMemo<AgentsSummary>(
    () => ({
      count: agents.length,
      tampered: tamperedCount,
      events: agents.reduce((n, a) => n + a.total, 0),
      runs: agents.reduce((n, a) => n + a.sessions, 0),
    }),
    [agents, tamperedCount],
  );

  const selectedAgent = useMemo(
    () => (selectedId ? agents.find((a) => a.agent_id === selectedId) ?? null : null),
    [agents, selectedId],
  );

  const select = useCallback(
    (id: string) => {
      if (id !== selectedId) {
        router.replace(`${pathname}?agent=${encodeURIComponent(id)}`, { scroll: false });
      }
      openRef.current();
    },
    [router, pathname, selectedId],
  );

  // On return from the agent home (?agent=<id>), scroll the row into view.
  useEffect(() => {
    if (!selectedId || loading) return;
    document.getElementById(rowDomId(selectedId))?.scrollIntoView({ block: "nearest" });
  }, [selectedId, loading, agents]);

  const railInner = useMemo(() => {
    if (selectedAgent)
      return <AgentRail agent={selectedAgent} trust={trust[selectedAgent.agent_id] ?? null} />;
    if (agents.length > 0) return <AgentsIdleRail summary={summary} />;
    return null;
  }, [selectedAgent, trust, agents.length, summary]);

  return (
    <div className="flex h-full flex-col">
      {/* Toolbar — on the canvas (no fill), one hairline under it. */}
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-8">
        <span className="text-[13px] font-medium">Agents</span>
        {agents.length > 0 && (
          <span className="text-[12px] tabular-nums text-muted">
            {agents.length} agent{agents.length === 1 ? "" : "s"}
          </span>
        )}
        <div className="ml-auto flex items-center gap-2">
          <Segmented<View>
            value={view}
            onChange={setView}
            options={[...VIEWS]}
            ariaLabel="Filter agents"
          />
          <button
            onClick={() => void load()}
            aria-label="Refresh"
            className="grid h-7 w-7 place-items-center rounded-md text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.04] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
          >
            <ArrowsClockwise size={14} />
          </button>
        </div>
      </div>

      {/* The agent list (LIST archetype). The integrity glyph leads, the agent id
          flexes, and the quiet cluster (tier · runs · events · age) pins right; a
          tampered agent adds the one loud red property. */}
      <div className="min-h-0 flex-1 overflow-auto">
        <div className="w-full max-w-[1100px] px-8 py-6">
          {loading && agents.length === 0 ? (
            <div className="flex flex-col gap-2.5 px-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-6 w-full" />
              ))}
            </div>
          ) : shown.length === 0 ? (
            <EmptyState view={view} hasAgents={agents.length > 0} />
          ) : (
            <ListView>
              {shown.map((a) => {
                const isActive = a.agent_id === selectedId;
                const t = trust[a.agent_id];
                return (
                  <ListRow
                    key={a.agent_id}
                    id={rowDomId(a.agent_id)}
                    onClick={() => select(a.agent_id)}
                    selected={isActive}
                    ariaCurrent={isActive}
                  >
                    <ListIdentity className="gap-2.5">
                      <StatusGlyph state={agentGlyph(a.integrity.state)} dense />
                      <span className="min-w-0 flex-1 truncate font-mono text-[12.5px] text-foreground">
                        {a.agent_id}
                      </span>
                    </ListIdentity>
                    <ListProps>
                      {/* PRIMARY property — the one loud chip: integrity is broken. */}
                      {a.integrity.state === "tampered" && (
                        <Prop className="font-medium text-tampered">
                          {a.integrity.tampered} tampered
                        </Prop>
                      )}
                      <Prop priority="md" className="text-muted">
                        {tierLabel(t?.tier)}
                      </Prop>
                      <Prop priority="lg" className="tabular-nums text-muted">
                        {a.sessions} run{a.sessions === 1 ? "" : "s"}
                      </Prop>
                      <Prop priority="lg" className="tabular-nums text-muted">
                        {a.total} event{a.total === 1 ? "" : "s"}
                      </Prop>
                      {a.blocked > 0 && (
                        <Prop priority="lg" className="tabular-nums text-muted">
                          {a.blocked} blocked
                        </Prop>
                      )}
                      <Prop className="tabular-nums text-faint">{relTime(a.last_active)}</Prop>
                    </ListProps>
                  </ListRow>
                );
              })}
            </ListView>
          )}
        </div>
      </div>

      {/* Hand the agent peek / idle summary to the frame's rail slot. */}
      <ConsoleRail>{railInner}</ConsoleRail>
    </div>
  );
}

/** Authored empty state — quiet text on the page ground, naming what would be here. */
function EmptyState({ view, hasAgents }: { view: View; hasAgents: boolean }) {
  if (view === "tampered" && hasAgents) {
    return (
      <div className="px-2 py-12">
        <p className="flex items-center gap-2 text-[14px] font-medium text-foreground">
          <StatusGlyph state="verified" dense tooltip={false} />
          No tampered agents
        </p>
        <p className="mt-1 max-w-md text-[13px] text-muted">
          Every agent&apos;s recent hash chain verifies intact. An agent with an altered chain would
          surface here.
        </p>
      </div>
    );
  }
  return (
    <div className="px-2 py-12">
      <p className="flex items-center gap-2 text-[14px] font-medium text-foreground">
        <Robot size={16} className="text-faint" />
        No agents yet
      </p>
      <p className="mt-1 max-w-md text-[13px] text-muted">
        Any agent that sends events under this account&apos;s key appears here. Set a distinct{" "}
        <code className="font-mono text-secondary">x-warg-agent-id</code> per agent.
      </p>
    </div>
  );
}

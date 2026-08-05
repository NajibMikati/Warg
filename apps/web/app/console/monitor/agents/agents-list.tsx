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
import { ArrowsClockwise, CaretDown, CaretUp, Robot, ShieldWarning } from "@phosphor-icons/react";
import { Segmented } from "@/components/console/segmented";
import { StatusGlyph } from "@/components/console/status-glyph";
import { AgentMark } from "@/components/console/agent-mark";
import { Tag, type TagHue } from "@/components/console/tag";
import { ConsoleRail, useConsoleRail } from "@/components/console/rail";
import { Skeleton } from "@/components/ui/skeleton";
import { getBrowserSupabase } from "@/lib/supabase-browser";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";
import type { AgentRow } from "./agent-table";
import {
  AgentRail,
  AgentsIdleRail,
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

/* Sortable columns (the data-table register earns real sorting): each key maps
 * a row to its comparable value. Default (null) keeps the server's order. */
type SortKey = "runs" | "events" | "blocked" | "active";
const SORT_VALUE: Record<SortKey, (a: AgentRow) => number> = {
  runs: (a) => a.sessions,
  events: (a) => a.total,
  blocked: (a) => a.blocked,
  active: (a) => new Date(a.last_active).getTime(),
};

/** Stable DOM id for an agent row (so a returning selection can scroll into view). */
function rowDomId(agentId: string): string {
  return `agent-row-${agentId}`;
}

/* Tier → identity hue (explicit, not hashed — tiers are an ORDERED ladder, so
 * their colors are fixed: principal indigo, trusted mint, supervised sky,
 * untrusted rose). Cool pastel plates only — amber/beige is banned. */
function tierHue(tier: string | undefined | null): TagHue {
  switch (tier) {
    case "principal":
      return "indigo";
    case "trusted":
      return "mint";
    case "supervised":
      return "sky";
    case "untrusted":
      return "rose";
    default:
      return "indigo";
  }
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
  // Column sort: click a numeric header → desc, again → asc, again → off.
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" } | null>(null);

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

  const shown = useMemo(() => {
    const base = view === "tampered" ? agents.filter((a) => a.integrity.state === "tampered") : agents;
    if (!sort) return base;
    const val = SORT_VALUE[sort.key];
    return [...base].sort((a, b) => (sort.dir === "desc" ? val(b) - val(a) : val(a) - val(b)));
  }, [agents, view, sort]);

  const toggleSort = useCallback((key: SortKey) => {
    setSort((prev) => {
      if (prev?.key !== key) return { key, dir: "desc" };
      if (prev.dir === "desc") return { key, dir: "asc" };
      return null;
    });
  }, []);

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

      {/* The agent TABLE (the numbered data-table register from the references):
          # / identity (mark + name) / tier tag / integrity / runs / events /
          blocked / age. Column headers are quiet landmarks; the row is the
          selection affordance (opens the peek rail). */}
      <div className="min-h-0 flex-1 overflow-auto">
        {loading && agents.length === 0 ? (
          <div className="flex flex-col gap-2.5 px-8 py-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-8 w-full" />
            ))}
          </div>
        ) : shown.length === 0 ? (
          <div className="px-8 py-2">
            <EmptyState view={view} hasAgents={agents.length > 0} />
          </div>
        ) : (
          <div role="table" aria-label="Agents" className="min-w-[760px]">
            <div
              role="row"
              className="sticky top-0 z-10 grid h-9 grid-cols-[56px_minmax(220px,1fr)_130px_130px_80px_90px_90px_100px] items-center border-b border-border bg-surface pr-4 text-[11.5px] font-medium text-muted"
            >
              <span role="columnheader" className="pl-6 text-faint">
                #
              </span>
              <span role="columnheader">Agent</span>
              <span role="columnheader">Trust tier</span>
              <span role="columnheader">Integrity</span>
              <SortHeader label="Runs" k="runs" sort={sort} onToggle={toggleSort} />
              <SortHeader label="Events" k="events" sort={sort} onToggle={toggleSort} />
              <SortHeader label="Blocked" k="blocked" sort={sort} onToggle={toggleSort} />
              <SortHeader label="Last active" k="active" sort={sort} onToggle={toggleSort} />
            </div>
            {shown.map((a, i) => {
              const isActive = a.agent_id === selectedId;
              const t = trust[a.agent_id];
              return (
                <button
                  key={a.agent_id}
                  type="button"
                  role="row"
                  id={rowDomId(a.agent_id)}
                  onClick={() => select(a.agent_id)}
                  aria-current={isActive || undefined}
                  className={cn(
                    "ui-tap grid h-11 w-full grid-cols-[56px_minmax(220px,1fr)_130px_130px_80px_90px_90px_100px] items-center border-b border-border pr-4 text-left outline-none focus-visible:bg-foreground/[0.04]",
                    isActive ? "bg-foreground/[0.045]" : "hover:bg-foreground/[0.025]",
                  )}
                >
                  <span role="cell" className="pl-6 text-[11.5px] tabular-nums text-faint">
                    {i + 1}
                  </span>
                  <span role="cell" className="flex min-w-0 items-center gap-2.5 pr-4">
                    <AgentMark id={a.agent_id} />
                    {/* An agent name is an identity, not code — sans (DESIGN §3). */}
                    <span className="min-w-0 truncate text-[13px] font-medium text-foreground">
                      {a.agent_id}
                    </span>
                  </span>
                  <span role="cell" className="pr-3">
                    <Tag hue={tierHue(t?.tier)}>{tierLabel(t?.tier)}</Tag>
                  </span>
                  <span role="cell" className="pr-3">
                    {a.integrity.state === "tampered" ? (
                      <span className="inline-flex items-center gap-1 text-[12px] font-medium tabular-nums text-tampered">
                        <ShieldWarning size={13} weight="fill" />
                        {a.integrity.tampered} tampered
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-[12px] text-muted">
                        <StatusGlyph
                          state={a.integrity.state === "checking" ? "neutral" : "verified"}
                          dense
                          tooltip={false}
                        />
                        {a.integrity.state === "checking" ? "checking…" : "verified"}
                      </span>
                    )}
                  </span>
                  <span role="cell" className="text-right text-[12.5px] tabular-nums text-secondary">
                    {a.sessions}
                  </span>
                  <span role="cell" className="text-right text-[12.5px] tabular-nums text-secondary">
                    {a.total}
                  </span>
                  <span
                    role="cell"
                    className={cn(
                      "text-right text-[12.5px] tabular-nums",
                      a.blocked > 0 ? "text-secondary" : "text-faint",
                    )}
                  >
                    {a.blocked > 0 ? a.blocked : "—"}
                  </span>
                  <span role="cell" className="text-right text-[12px] tabular-nums text-muted">
                    {relTime(a.last_active)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Hand the agent peek / idle summary to the frame's rail slot. */}
      <ConsoleRail>{railInner}</ConsoleRail>
    </div>
  );
}

/** A sortable numeric column header: click cycles desc → asc → off. The caret
 *  appears only while the column drives the order (quiet landmarks otherwise). */
function SortHeader({
  label,
  k,
  sort,
  onToggle,
}: {
  label: string;
  k: SortKey;
  sort: { key: SortKey; dir: "asc" | "desc" } | null;
  onToggle: (k: SortKey) => void;
}) {
  const active = sort?.key === k;
  return (
    <button
      type="button"
      role="columnheader"
      aria-sort={active ? (sort!.dir === "desc" ? "descending" : "ascending") : undefined}
      onClick={() => onToggle(k)}
      className={cn(
        "ui-tap inline-flex items-center justify-end gap-1 rounded-control px-1 py-0.5 text-right outline-none focus-visible:ring-2 focus-visible:ring-accent/50",
        active ? "text-foreground" : "text-muted hover:text-foreground",
      )}
    >
      {label}
      {active &&
        (sort!.dir === "desc" ? (
          <CaretDown size={10} weight="bold" className="shrink-0" />
        ) : (
          <CaretUp size={10} weight="bold" className="shrink-0" />
        ))}
    </button>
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

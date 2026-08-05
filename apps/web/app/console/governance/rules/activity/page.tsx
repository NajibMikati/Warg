"use client";

/*
 * GOVERNANCE > RULES > ACTIVITY. The second view of the merged Rules surface
 * (a toolbar tab beside the rule list, not its own nav destination). Read-only
 * log on the page ground, detail in the rail (the same third tier as Runs /
 * Reversals).
 *   JOB:      prove the rules work, see every time a guardrail CAUGHT a real event.
 *   ANSWER:   a filterable log; each row is the rule that fired plus the agent,
 *             action, verdict, and time.
 *   NEXT:     select a firing to inspect it in the rail (the matched condition, the
 *             observed value) and open the triggering event from there.
 *   SUPPRESS: the matcher mechanics down to one quiet footer line, these are
 *             replayed over real evidence with the gateway's own matcher.
 *
 * Flowing ListRows on the page ground, a quiet Segmented verdict filter, sticky
 * ?firing= selection into the rail. The shared firing cells (firing-row.tsx) are
 * left untouched for the marketing product page; the console builds its own rows.
 */

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowsClockwise } from "@phosphor-icons/react";
import { Skeleton } from "@/components/ui/skeleton";
import { Segmented } from "@/components/console/segmented";
import { ListProps, ListRow, ListView, Prop } from "@/components/console/list";
import { ConsoleRail, useConsoleRail } from "@/components/console/rail";
import { useListNav } from "@/components/console/use-list-nav";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";
import { GovTabs, OUTCOME_META, OUTCOME_ORDER, OP_GLYPH, OutcomeBadge, type Outcome } from "../shared";
import { fmtFiring, type Firing } from "./firing-row";
import { ActivityIdleRail, FiringRail, type ActivitySummary } from "./firing-rail";

function firingId(f: Firing): string {
  return `${f.rule_id}:${f.event_id}`;
}
function rowDomId(id: string): string {
  return `firing-row-${id}`;
}

function spanLabel(items: { timestamp: string }[]): string {
  const ds = items.map((i) => new Date(i.timestamp).getTime()).filter((n) => !Number.isNaN(n));
  if (ds.length === 0) return "none";
  const fmt = (t: number) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const lo = fmt(Math.min(...ds));
  const hi = fmt(Math.max(...ds));
  return lo === hi ? lo : `${lo} to ${hi}`;
}

export default function ActivityPage() {
  return (
    <Suspense fallback={<div className="h-full bg-background" />}>
      <ActivityInner />
    </Suspense>
  );
}

function ActivityInner() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();

  const [firings, setFirings] = useState<Firing[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Outcome | "all">("all");

  const selectedId = sp?.get("firing") ?? null;
  const { openRail } = useConsoleRail();

  const load = useCallback(() => {
    fetch(`/api/governance/activity?account_id=${ACCOUNT}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setFirings((d.firings ?? []) as Firing[]))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 12000);
    return () => clearInterval(t);
  }, [load]);

  const select = useCallback(
    (id: string) => {
      if (id !== selectedId) {
        const p = new URLSearchParams(sp?.toString() ?? "");
        p.set("firing", id);
        router.replace(`${pathname}?${p.toString()}`, { scroll: false });
      }
      openRail();
    },
    [router, pathname, sp, selectedId, openRail],
  );

  const shown = useMemo(
    () => (filter === "all" ? firings : firings.filter((f) => f.outcome === filter)),
    [firings, filter],
  );

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const f of firings) c[f.outcome] = (c[f.outcome] ?? 0) + 1;
    return c;
  }, [firings]);

  const selected = useMemo(
    () => (selectedId ? firings.find((f) => firingId(f) === selectedId) ?? null : null),
    [firings, selectedId],
  );

  useEffect(() => {
    if (!selectedId || loading) return;
    document.getElementById(rowDomId(selectedId))?.scrollIntoView({ block: "nearest" });
  }, [selectedId, loading]);

  const summary = useMemo<ActivitySummary>(() => {
    const byRule = new Map<string, number>();
    for (const f of firings) byRule.set(f.rule_label, (byRule.get(f.rule_label) ?? 0) + 1);
    let topRule: ActivitySummary["topRule"] = null;
    for (const [label, count] of byRule) {
      if (!topRule || count > topRule.count) topRule = { label, count };
    }
    return { count: firings.length, counts, span: spanLabel(firings), topRule };
  }, [firings, counts]);

  // Keyboard triage — the shared inbox gesture, over the FILTERED list so the
  // walk matches what's on screen.
  useListNav({
    ids: useMemo(() => shown.map(firingId), [shown]),
    selectedId,
    onSelect: select,
    onClear: useCallback(() => {
      const p = new URLSearchParams(sp?.toString() ?? "");
      p.delete("firing");
      router.replace(`${pathname}${p.toString() ? `?${p.toString()}` : ""}`, { scroll: false });
    }, [sp, router, pathname]),
  });

  // Memoized so ConsoleRail receives a stable node (its effect is keyed on the
  // node); a fresh element every render would loop the shell.
  const railInner = useMemo(
    () => (selected ? <FiringRail f={selected} /> : <ActivityIdleRail summary={summary} />),
    [selected, summary],
  );

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-8">
        <GovTabs active="activity" />
        {!loading && firings.length > 0 && (
          <span className="text-[12px] tabular-nums text-muted">{firings.length} caught</span>
        )}
        <button
          onClick={load}
          aria-label="Refresh"
          className="ml-auto grid h-7 w-7 place-items-center rounded-md text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.04] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          <ArrowsClockwise size={14} />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
        <div className="w-full px-8 py-7">
          {/* Outcome view filter: a quiet Segmented (inset wash), not loud filled
              chips. Only outcomes that have actually fired appear. Client-side only. */}
          {firings.length > 0 && (
            <div className="mb-3 px-1">
              <Segmented<Outcome | "all">
                value={filter}
                onChange={setFilter}
                ariaLabel="Filter by verdict"
                options={[
                  {
                    value: "all",
                    label: (
                      <span className="inline-flex items-center gap-1.5">
                        All <span className="tabular-nums text-faint">{firings.length}</span>
                      </span>
                    ),
                  },
                  ...OUTCOME_ORDER.filter((o) => (counts[o] ?? 0) > 0).map((o) => ({
                    value: o,
                    label: (
                      <span className="inline-flex items-center gap-1.5">
                        <span className={cn("h-1.5 w-1.5 rounded-full", OUTCOME_META[o].dot)} />
                        {OUTCOME_META[o].label}
                        <span className="tabular-nums text-faint">{counts[o] ?? 0}</span>
                      </span>
                    ),
                  })),
                ]}
              />
            </div>
          )}

          {loading ? (
            <div className="flex flex-col gap-2.5 px-2 py-1">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-6 w-full" />
              ))}
            </div>
          ) : shown.length === 0 ? (
            <p className="max-w-2xl px-2 py-16 text-[13px] leading-relaxed text-muted">
              No rule firings yet. When a rule matches real traffic it shows up here, linked to the
              triggering event.
            </p>
          ) : (
            <ListView>
              {shown.map((f) => {
                const id = firingId(f);
                return (
                  <ListRow
                    key={id}
                    id={rowDomId(id)}
                    onClick={() => select(id)}
                    selected={id === selectedId}
                    ariaCurrent={id === selectedId}
                  >
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="flex min-h-[24px] min-w-0 items-center">
                        <span className="truncate text-[13px] text-foreground">{f.rule_label}</span>
                      </span>
                      {f.field && (
                        <span className="truncate font-mono text-[11.5px] text-faint">
                          {f.field} {f.operator ? OP_GLYPH[f.operator] : ""} {f.threshold}
                          {f.observed !== undefined ? ` · obs ${f.observed}` : ""}
                        </span>
                      )}
                    </div>
                    <ListProps>
                      {/* Agent name is identity (sans); the action token is code (mono). */}
                      <Prop priority="md" className="text-muted">
                        {f.agent_id}
                      </Prop>
                      <Prop mono priority="md" className="text-foreground">
                        {f.action}
                      </Prop>
                      <OutcomeBadge outcome={f.outcome} />
                      <Prop className="tabular-nums text-faint">{fmtFiring(f.timestamp)}</Prop>
                    </ListProps>
                  </ListRow>
                );
              })}
            </ListView>
          )}
        </div>
      </div>

      <div className="flex h-9 shrink-0 items-center justify-between border-t border-border px-8 text-[12px] text-muted">
        <span className="tabular-nums">{shown.length} firing{shown.length === 1 ? "" : "s"}</span>
        <span className="text-[11px] text-faint">replayed over recent evidence</span>
      </div>

      <ConsoleRail>{railInner}</ConsoleRail>
    </div>
  );
}

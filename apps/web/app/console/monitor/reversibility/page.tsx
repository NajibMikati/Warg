"use client";

/*
 * REVERSIBILITY — the discoverable home for saga-based undo.
 *
 * Reversibility itself lives where the actions are (the evidence panel's Undo,
 * the run timeline's Reverse run). This page makes the capability visible and
 * legible: the saga classification of every action type, and a live log of the
 * reversals that have actually run. Rules are edited in Settings → Reversibility.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowsClockwise, GearSix, ArrowBendUpLeft } from "@phosphor-icons/react";
import { Skeleton } from "@/components/ui/skeleton";
import { ReversibilityBadge, StatusBadge, type Reversibility, type Status } from "@/components/badges";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";

interface Rule {
  action_type: string;
  classification: Reversibility;
  inverse_action: string | null;
  note: string | null;
}
interface Reversal {
  id: string;
  timestamp: string;
  tool_name: string | null;
  status: string;
  agent_id: string;
  outcome?: { reverses?: string; reverses_action?: string };
}

const ORDER: Reversibility[] = ["idempotent", "reversible", "compensable", "pivot", "irreversible"];
const COPY: Record<Reversibility, string> = {
  idempotent: "Read-only or commutative — nothing to undo (the safest class).",
  reversible: "Exact inverse restores the prior state (create ↔ delete).",
  compensable: "Externally observable — undo runs a forward compensating action.",
  pivot: "Point of no return — committed; undo is no longer meaningful.",
  irreversible: "Cannot be undone — handled honestly, no automatic inverse.",
};
/** Idempotent + Reversible are the "free to undo" classes (I ∪ R). */
const FREE: Reversibility[] = ["idempotent", "reversible"];

export default function ReversibilityPage() {
  const [rules, setRules] = useState<Rule[]>([]);
  const [reversals, setReversals] = useState<Reversal[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([
      fetch(`/api/reversibility/rules?account_id=${ACCOUNT}`, { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => setRules(d.rules ?? [])),
      fetch(`/api/events?account_id=${ACCOUNT}&action_type=compensation&limit=100`, {
        cache: "no-store",
      })
        .then((r) => r.json())
        .then((d) => setReversals((d.events ?? []) as Reversal[])),
    ])
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);
  useEffect(load, [load]);

  const grouped = useMemo(() => {
    const g: Record<Reversibility, Rule[]> = {
      idempotent: [],
      reversible: [],
      compensable: [],
      pivot: [],
      irreversible: [],
    };
    for (const r of rules) g[r.classification]?.push(r);
    return g;
  }, [rules]);

  // Reversibility ratio ρ(T) = |I ∪ R| / |T| over the classified action space —
  // a structural property that lower-bounds adaptation cost (Revisable by Design).
  const rho = useMemo(() => {
    if (rules.length === 0) return null;
    const free = rules.filter((r) => FREE.includes(r.classification)).length;
    return free / rules.length;
  }, [rules]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-surface px-4">
        <span className="text-[13px] font-medium">Reversibility</span>
        <Link
          href="/console/settings/reversibility"
          className="ml-auto flex h-[26px] items-center gap-1.5 rounded-md border border-border bg-card px-2.5 text-[12px] font-medium text-muted outline-none transition-colors duration-150 hover:border-border-strong hover:text-foreground"
        >
          <GearSix size={14} /> Edit rules
        </Link>
        <button
          onClick={load}
          aria-label="Refresh"
          className="grid h-[26px] w-[26px] place-items-center rounded-md border border-border bg-card text-muted outline-none transition-colors duration-150 hover:border-border-strong hover:text-foreground"
        >
          <ArrowsClockwise size={14} />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        <div className="mx-auto max-w-4xl px-6 py-6">
          {/* Model explainer */}
          <p className="max-w-2xl text-[13px] leading-relaxed text-muted">
            Undo for agent actions is a <span className="font-medium text-foreground">compensating
            transaction</span>, not a rollback: the logical inverse runs through the gateway as a new,
            accountable event linked to the original. Every action type is classified with the{" "}
            <span className="font-medium text-foreground">I/R/K/X taxonomy</span> below.
          </p>

          {/* Reversibility ratio ρ — the headline, math-backed metric. */}
          <div className="mt-5 flex flex-col gap-4 rounded-lg border border-border bg-card p-4 sm:flex-row sm:items-center">
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-[34px] font-semibold leading-none tabular-nums text-foreground">
                {rho === null ? "—" : `${Math.round(rho * 100)}%`}
              </span>
              <span className="font-mono text-[15px] text-accent">ρ</span>
            </div>
            <div className="min-w-0 sm:border-l sm:border-border sm:pl-4">
              <div className="text-[12.5px] font-medium text-foreground">Reversibility ratio</div>
              <p className="mt-0.5 max-w-xl text-[12px] leading-snug text-muted">
                <code className="font-mono text-secondary">ρ = |I ∪ R| / |T|</code> — the share of the
                action space that is idempotent or reversible. An agent&apos;s ability to adapt to
                mid-run changes is bounded by ρ; a higher ratio means cheaper, safer corrections.
              </p>
            </div>
          </div>

          {/* Classification summary */}
          <h2 className="mb-2 mt-7 text-[11px] font-semibold uppercase tracking-wider text-faint">
            Action space by class
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {ORDER.map((c) => (
              <div key={c} className="rounded-lg border border-border bg-card p-3.5">
                <div className="flex items-center justify-between">
                  <ReversibilityBadge kind={c} />
                  <span className="font-mono text-[15px] tabular-nums text-foreground">
                    {loading ? "—" : grouped[c].length}
                  </span>
                </div>
                <p className="mt-2 text-[12px] leading-snug text-muted">{COPY[c]}</p>
                {grouped[c].length > 0 && (
                  <div className="mt-2.5 flex flex-col gap-1 border-t border-border pt-2.5">
                    {grouped[c].slice(0, 6).map((r) => (
                      <div key={r.action_type} className="flex items-center gap-1.5 text-[11.5px]">
                        <code className="font-mono text-foreground">{r.action_type}</code>
                        {r.inverse_action && (
                          <>
                            <ArrowBendUpLeft size={11} className="text-faint" />
                            <code className="font-mono text-muted">{r.inverse_action}</code>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Reversal log */}
          <h2 className="mb-2 mt-7 text-[11px] font-semibold uppercase tracking-wider text-faint">
            Recent reversals
          </h2>
          <div className="overflow-hidden rounded-lg border border-border">
            <div className="grid grid-cols-[140px_minmax(150px,1fr)_minmax(150px,1fr)_110px] bg-surface text-[11px] font-medium uppercase tracking-wide text-faint">
              <div className="border-b border-r border-border px-3 py-2">when</div>
              <div className="border-b border-r border-border px-3 py-2">compensating call</div>
              <div className="border-b border-r border-border px-3 py-2">reverses</div>
              <div className="border-b border-border px-3 py-2">status</div>
            </div>
            {loading ? (
              <div className="p-3">
                <Skeleton className="h-8 w-full" />
              </div>
            ) : reversals.length === 0 ? (
              <div className="px-4 py-10 text-center text-[13px] text-muted">
                No reversals yet. Open an event and use{" "}
                <span className="font-medium text-foreground">Undo</span>, or reverse a whole run from
                the run timeline.
              </div>
            ) : (
              reversals.map((rv) => (
                <Link
                  key={rv.id}
                  href={`/console/monitor/events?event=${encodeURIComponent(rv.id)}`}
                  className="grid grid-cols-[140px_minmax(150px,1fr)_minmax(150px,1fr)_110px] transition-colors hover:bg-foreground/[0.03]"
                >
                  <div className="border-b border-r border-border px-3 py-2 font-mono text-[11.5px] tabular-nums text-muted">
                    {fmt(rv.timestamp)}
                  </div>
                  <div className="overflow-hidden border-b border-r border-border px-3 py-2">
                    <code className="truncate font-mono text-[12px] text-foreground">
                      {rv.tool_name ?? "compensation"}
                    </code>
                  </div>
                  <div className="overflow-hidden border-b border-r border-border px-3 py-2">
                    <code className="truncate font-mono text-[11.5px] text-muted">
                      {rv.outcome?.reverses_action ?? rv.outcome?.reverses ?? "—"}
                    </code>
                  </div>
                  <div className="border-b border-border px-3 py-2">
                    <StatusBadge status={rv.status as Status} />
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function fmt(ts: string): string {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return ts;
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

"use client";

/*
 * REVERSIBILITY. A core pillar, its own top-level area. Leads with proof, not
 * theory.
 *
 *   1. Recent reversals: a live log of every undo that actually fired (the
 *      original action and the compensating call, status, links to both events).
 *   2. Action space by class: which actions can be undone and the reversible
 *      share.
 *   3. Action classification stays editable here (inline "Edit classification" drawer).
 *
 * The undo action lives where it is triggered: the evidence panel's Undo and the
 * run timeline's Reverse run. This page makes the capability legible.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowsClockwise, SlidersHorizontal } from "@phosphor-icons/react";
import { Skeleton } from "@/components/ui/skeleton";
import { type Reversibility } from "@/components/badges";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { RevRulesDrawer } from "./rules-drawer";
import {
  ClassCard,
  ExecutionCoverage,
  ReversalRow,
  ReversibilityRatioCard,
  ORDER,
  FREE,
  type Rule,
  type Reversal,
} from "./rev-bits";

export default function ReversibilityPage() {
  const [rules, setRules] = useState<Rule[]>([]);
  const [reversals, setReversals] = useState<Reversal[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);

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
      idempotent: [], reversible: [], compensable: [], pivot: [], irreversible: [],
    };
    for (const r of rules) g[r.classification]?.push(r);
    return g;
  }, [rules]);

  const rho = useMemo(() => {
    if (rules.length === 0) return null;
    const free = rules.filter((r) => FREE.includes(r.classification)).length;
    return free / rules.length;
  }, [rules]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-surface px-4">
        <span className="text-[13px] font-medium">Reversibility</span>
        <button
          onClick={() => setEditing(true)}
          className="ml-auto flex h-[26px] items-center gap-1.5 rounded-md border border-border bg-card px-2.5 text-[12px] font-medium text-muted outline-none transition-colors duration-150 hover:border-border-strong hover:text-foreground"
        >
          <SlidersHorizontal size={14} /> Edit classification
        </button>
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
          {/* ── 1. THE ANSWER — what can I undo, and is it wired up ───────── */}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <ReversibilityRatioCard rho={rho} />
            <ExecutionCoverage rules={rules} />
          </div>

          <h2 className="mb-2 mt-7 text-[11px] font-semibold uppercase tracking-wider text-faint">
            Action space by class
          </h2>
          {!loading && rules.length === 0 ? (
            <div className="rounded-lg border border-border bg-card px-4 py-10 text-center text-[13px] text-muted">
              No action types classified yet. Use <span className="font-medium text-foreground">Edit classification</span> to
              classify the actions your agents take.
            </div>
          ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {ORDER.map((c) => (
              <ClassCard key={c} c={c} count={grouped[c].length} rules={grouped[c]} loading={loading} />
            ))}
          </div>
          )}

          {/* ── 2. RECENT REVERSALS — the proof, below the capability ─────── */}
          <div className="mb-2 mt-9 flex items-center justify-between">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-faint">
              Recent reversals
            </h2>
            <span className="text-[11px] text-muted">
              live · {reversals.length} recorded
            </span>
          </div>
          <p className="mb-3 max-w-2xl text-[12.5px] leading-relaxed text-muted">
            Each reversal runs through the policy engine, applies the inverse against warg&apos;s
            derived world state, and is recorded as a new hash-chained event.
          </p>

          <div className="overflow-hidden rounded-lg border border-border">
            <div className="grid grid-cols-[130px_minmax(0,1fr)_110px] bg-surface text-[11px] font-medium uppercase tracking-wide text-faint">
              <div className="border-b border-r border-border px-3 py-2">when</div>
              <div className="border-b border-r border-border px-3 py-2">reversal</div>
              <div className="border-b border-border px-3 py-2">status</div>
            </div>
            {loading ? (
              <div className="flex flex-col gap-2 p-3">
                <Skeleton className="h-6 w-full" />
                <Skeleton className="h-6 w-full" />
              </div>
            ) : reversals.length === 0 ? (
              <div className="px-4 py-10 text-center text-[13px] text-muted">
                No reversals yet. Open an event and use{" "}
                <span className="font-medium text-foreground">Undo</span>, or reverse a whole run from
                the run timeline. It appears here instantly.
              </div>
            ) : (
              reversals.map((rv) => <ReversalRow key={rv.id} rv={rv} />)
            )}
          </div>
        </div>
      </div>

      {editing && (
        <RevRulesDrawer
          account={ACCOUNT}
          onClose={() => setEditing(false)}
          onChanged={load}
        />
      )}
    </div>
  );
}

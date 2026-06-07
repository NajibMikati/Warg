"use client";

/*
 * REVERSIBILITY — a core pillar, its own top-level area. Leads with PROOF, not
 * theory:
 *
 *   1. Recent reversals (top) — a live log of every undo that actually fired:
 *      the original action ↩ the compensating call, status, links to both
 *      events. This is the feature made visible.
 *   2. Action space by class + ρ — the intelligence: which actions can even be
 *      undone (I/R/K/X + pivot) and the reversibility ratio.
 *   3. Classification rules stay editable HERE (inline "Edit rules" drawer).
 *
 * The undo ACTION lives where it's triggered — the evidence panel's Undo and the
 * run timeline's Reverse run. This page makes the capability legible.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowsClockwise,
  ArrowBendUpLeft,
  ArrowArcLeft,
  SlidersHorizontal,
} from "@phosphor-icons/react";
import { Skeleton } from "@/components/ui/skeleton";
import { ReversibilityBadge, StatusBadge, type Reversibility, type Status } from "@/components/badges";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";
import { RevRulesDrawer } from "./rules-drawer";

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
  inputs?: Record<string, unknown>;
  outcome?: { reverses?: string; reverses_action?: string; applied?: boolean };
  metadata?: { manual_note?: boolean };
}

const ORDER: Reversibility[] = ["idempotent", "reversible", "compensable", "pivot", "irreversible"];
const COPY: Record<Reversibility, string> = {
  idempotent: "Read-only or commutative — nothing to undo (the safest class).",
  reversible: "Exact inverse restores the prior state (create ↔ delete).",
  compensable: "Externally observable — undo runs a forward compensating action.",
  pivot: "Point of no return — committed; undo is no longer meaningful.",
  irreversible: "Cannot be undone — handled honestly, no automatic inverse.",
};
const FREE: Reversibility[] = ["idempotent", "reversible"];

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
          <SlidersHorizontal size={14} /> Edit rules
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
          {/* ── 1. RECENT REVERSALS — the proof, first ─────────────────────── */}
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-faint">
              Recent reversals
            </h2>
            <span className="text-[11px] text-muted">
              live · {reversals.length} recorded
            </span>
          </div>
          <p className="mb-3 max-w-2xl text-[12.5px] leading-relaxed text-muted">
            Every undo warg has actually run — the logical inverse executed through the gateway as a
            new, accountable, hash-chained event. Not a database rollback.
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
                the run timeline — it&apos;ll appear here instantly.
              </div>
            ) : (
              reversals.map((rv) => <ReversalRow key={rv.id} rv={rv} />)
            )}
          </div>

          {/* ── 2. ACTION SPACE BY CLASS + ρ — the intelligence ────────────── */}
          <div className="mt-9 flex flex-col gap-4 rounded-lg border border-border bg-card p-4 sm:flex-row sm:items-center">
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-[32px] font-semibold leading-none tabular-nums text-foreground">
                {rho === null ? "—" : `${Math.round(rho * 100)}%`}
              </span>
              <span className="font-mono text-[15px] text-accent">ρ</span>
            </div>
            <div className="min-w-0 sm:border-l sm:border-border sm:pl-4">
              <div className="text-[12.5px] font-medium text-foreground">Reversibility ratio</div>
              <p className="mt-0.5 max-w-xl text-[12px] leading-snug text-muted">
                <code className="font-mono text-secondary">ρ = |I ∪ R| / |T|</code> — the share of the
                action space that is idempotent or reversible. An agent&apos;s ability to adapt to
                mid-run changes is bounded by ρ; higher means cheaper, safer corrections.
              </p>
            </div>
          </div>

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

function ReversalRow({ rv }: { rv: Reversal }) {
  const isNote = rv.metadata?.manual_note || rv.tool_name === "manual_compensation_note";
  const original = rv.outcome?.reverses_action ?? "action";
  const compensating = isNote ? "manual note" : rv.tool_name ?? "compensation";
  const args = previewArgs(rv.inputs);
  return (
    <div className="grid grid-cols-[130px_minmax(0,1fr)_110px] transition-colors hover:bg-foreground/[0.03]">
      <div className="border-b border-r border-border px-3 py-2.5 font-mono text-[11.5px] tabular-nums text-muted">
        {fmt(rv.timestamp)}
      </div>
      <div className="flex min-w-0 items-center gap-2 overflow-hidden border-b border-r border-border px-3 py-2.5">
        {/* original ↩ compensating call, each linking to its event */}
        {rv.outcome?.reverses ? (
          <Link
            href={`/console/monitor/events?event=${encodeURIComponent(rv.outcome.reverses)}`}
            className="shrink-0 font-mono text-[12px] text-muted underline-offset-2 hover:text-foreground hover:underline"
          >
            {original}
          </Link>
        ) : (
          <span className="shrink-0 font-mono text-[12px] text-muted">{original}</span>
        )}
        <ArrowArcLeft size={13} className="shrink-0 text-accent" />
        <Link
          href={`/console/monitor/events?event=${encodeURIComponent(rv.id)}`}
          className="truncate font-mono text-[12px] text-foreground underline-offset-2 hover:text-accent hover:underline"
        >
          {compensating}
          {args ? <span className="text-muted">({args})</span> : null}
        </Link>
      </div>
      <div className="border-b border-border px-3 py-2.5">
        <StatusBadge status={rv.status as Status} />
      </div>
    </div>
  );
}

function previewArgs(inputs: Record<string, unknown> | undefined): string {
  if (!inputs) return "";
  return Object.entries(inputs)
    .filter(([k, v]) => v !== undefined && v !== null && k !== "note")
    .slice(0, 2)
    .map(([k, v]) => `${k}=${fmtArg(v)}`)
    .join(", ");
}
function fmtArg(v: unknown): string {
  if (typeof v === "string") return v.length > 16 ? `${v.slice(0, 15)}…` : v;
  if (typeof v === "object") return "…";
  return String(v);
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

"use client";

/*
 * REVERSALS — page thesis (List of the log + a reference section; sticky rail).
 *   JOB:      see what got reversed, and understand what CAN be reversed.
 *   ANSWER:   the reversals log (the activity) leads; the taxonomy (reference) supports.
 *   NEXT:     inspect a reversal (the rail) or jump to its original/compensating event.
 *   SUPPRESS: the reference taxonomy detail until wanted — it sits BELOW the log.
 *
 * Untangles the two jobs that were conflated: (a) the LOG — what actually got
 * reversed (activity, the headline) and (b) the TAXONOMY — action classes and their
 * inverses (reference, secondary). The log leads with flowing rows; each row keeps
 * its original↔compensating deep-links (the evidence trail) AND opens a detail rail
 * on select (sticky ?reversal=). Naming aligned: nav "Reversals" → page "Reversals".
 * Composed from primitives; `rev-bits.tsx` is shared with marketing and untouched
 * (its helpers/types are reused). Edit-classification drawer kept as-is.
 */

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowArcLeft, ArrowBendUpLeft, ArrowsClockwise, SlidersHorizontal } from "@phosphor-icons/react";
import Link from "next/link";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { SectionLabel } from "@/components/ui/typography";
import { StatusGlyph } from "@/components/console/status-glyph";
import {
  ListGroupHeader,
  ListIdentity,
  ListProps,
  ListRow,
  ListView,
  Prop,
} from "@/components/console/list";
import { ConsoleRail, useConsoleRail } from "@/components/console/rail";
import { useListNav } from "@/components/console/use-list-nav";
import { type Reversibility } from "@/components/badges";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";
import { RevRulesDrawer } from "./rules-drawer";
import { COPY, FREE, MODE_LABEL, ORDER, type Rule } from "./rev-bits";
import {
  ReversalRail,
  ReversalsIdleRail,
  statusGlyph,
  type LoggedReversal,
  type ReversalSummary,
} from "./reversal-rail";

function rowDomId(id: string): string {
  return `reversal-row-${id}`;
}

const CLASS_LABEL: Record<Reversibility, string> = {
  idempotent: "Idempotent",
  reversible: "Reversible",
  compensable: "Compensable",
  pivot: "Pivot",
  irreversible: "Irreversible",
};

/* Class → its fixed fill (same ladder as the run-detail pills): safe classes in
 * calm greens/greys, the accent for compensable, the danger end darkens. */
const CLASS_FILL: Record<Reversibility, string> = {
  idempotent: "bg-border-strong",
  reversible: "bg-verified",
  compensable: "bg-accent",
  pivot: "bg-pending",
  irreversible: "bg-foreground/60",
};

function fmtWhen(ts: string): string {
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

function spanLabel(items: { timestamp: string }[]): string {
  if (items.length === 0) return "—";
  const ds = items.map((i) => new Date(i.timestamp).getTime()).filter((n) => !Number.isNaN(n));
  if (ds.length === 0) return "—";
  const fmt = (t: number) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const lo = fmt(Math.min(...ds));
  const hi = fmt(Math.max(...ds));
  return lo === hi ? lo : `${lo} – ${hi}`;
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

export default function ReversalsPage() {
  return (
    <Suspense fallback={<div className="h-full bg-background" />}>
      <ReversalsInner />
    </Suspense>
  );
}

function ReversalsInner() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();

  const [rules, setRules] = useState<Rule[]>([]);
  const [reversals, setReversals] = useState<LoggedReversal[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);

  const selectedId = sp?.get("reversal") ?? null;
  const { openRail } = useConsoleRail();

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
        .then((d) => setReversals((d.events ?? []) as LoggedReversal[])),
    ])
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);
  useEffect(load, [load]);

  const select = useCallback(
    (id: string) => {
      if (id !== selectedId) {
        const p = new URLSearchParams(sp?.toString() ?? "");
        p.set("reversal", id);
        router.replace(`${pathname}?${p.toString()}`, { scroll: false });
      }
      openRail();
    },
    [router, pathname, sp, selectedId, openRail],
  );

  // The shared keyboard-triage gesture over the reversals log.
  useListNav({
    ids: useMemo(() => reversals.map((r) => r.id), [reversals]),
    selectedId,
    onSelect: select,
    onClear: useCallback(() => {
      const p = new URLSearchParams(sp?.toString() ?? "");
      p.delete("reversal");
      router.replace(`${pathname}${p.toString() ? `?${p.toString()}` : ""}`, { scroll: false });
    }, [sp, router, pathname]),
  });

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

  // Execution coverage: share of the undoable action space (reversible+compensable)
  // whose inverse a connector/runtime can execute.
  const coverage = useMemo(() => {
    const undoable = rules.filter((r) => r.classification === "reversible" || r.classification === "compensable");
    const covered = undoable.filter((r) => r.execution_mode).length;
    return { covered, total: undoable.length };
  }, [rules]);

  const selected = useMemo(
    () => (selectedId ? reversals.find((r) => r.id === selectedId) ?? null : null),
    [reversals, selectedId],
  );

  useEffect(() => {
    if (!selectedId || loading) return;
    document.getElementById(rowDomId(selectedId))?.scrollIntoView({ block: "nearest" });
  }, [selectedId, loading]);

  const summary = useMemo<ReversalSummary>(() => {
    const executed = reversals.filter((r) => r.metadata?.execution?.mode === "executed").length;
    return {
      count: reversals.length,
      executed,
      recorded: reversals.length - executed,
      span: spanLabel(reversals),
    };
  }, [reversals]);

  const railInner = useMemo(() => {
    if (selected) return <ReversalRail rv={selected} />;
    return <ReversalsIdleRail summary={summary} />;
  }, [selected, summary]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-8">
        <span className="text-[13px] font-medium">Reversals</span>
        {!loading && (
          <span className="text-[12px] tabular-nums text-muted">{reversals.length} recorded</span>
        )}
        <div className="ml-auto flex items-center gap-2">
          <Button onClick={() => setEditing(true)} variant="neutral" size="sm">
            <SlidersHorizontal size={14} /> Edit classification
          </Button>
          <button
            onClick={load}
            aria-label="Refresh"
            className="grid h-7 w-7 place-items-center rounded-md text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.04] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
          >
            <ArrowsClockwise size={14} />
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
        <div className="w-full px-8 py-7">
          {/* ── 1. THE LOG — what actually got reversed (the headline) ───────── */}
          <section className="flex flex-col gap-2.5">
            <SectionLabel>Recent reversals</SectionLabel>
            <p className="max-w-2xl text-[12.5px] leading-relaxed text-muted">
              Each reversal runs through the policy engine, applies the inverse against warg&apos;s
              derived world state, and is recorded as a new hash-chained event.
            </p>

            {loading ? (
              <div className="flex flex-col gap-2.5 px-2 py-1">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-6 w-full" />
                ))}
              </div>
            ) : reversals.length === 0 ? (
              <p className="px-2 py-6 max-w-2xl text-[13px] leading-relaxed text-muted">
                No reversals yet. Open an event and use{" "}
                <span className="font-medium text-foreground">Undo</span>, or reverse a whole run
                from the run timeline. It appears here instantly.
              </p>
            ) : (
              <ListView>
                {reversals.map((rv) => (
                  <RevLogRow
                    key={rv.id}
                    rv={rv}
                    selected={rv.id === selectedId}
                    onSelect={select}
                  />
                ))}
              </ListView>
            )}
          </section>

          {/* ── 2. THE TAXONOMY — reference: what CAN be reversed (secondary) ── */}
          <section className="mt-10 flex flex-col gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2">
              <SectionLabel>Action space by class</SectionLabel>
              {/* While loading, say nothing — a fabricated "0%" is a lie the
                  skeleton row below already avoids telling. */}
              {!loading && (
                <div className="flex items-baseline gap-6">
                  <Stat value={rho === null ? "—" : `${Math.round(rho * 100)}%`} label="reversible" />
                  <Stat
                    value={coverage.total === 0 ? "—" : `${Math.round((coverage.covered / coverage.total) * 100)}%`}
                    label="execution coverage"
                  />
                </div>
              )}
            </div>
            <p className="max-w-2xl text-[12.5px] leading-relaxed text-muted">
              How each action type your agents take is classified, and the inverse that undoes it.
            </p>

            {/* THE SHAPE — one stacked bar of the whole action space, safe end to
                dangerous end. The answer to "how much of what my agents do can I
                take back?" lands before a single row is read. */}
            {!loading && rules.length > 0 && <ActionSpaceBar grouped={grouped} total={rules.length} />}

            {!loading && rules.length === 0 ? (
              <p className="px-2 py-6 max-w-2xl text-[13px] leading-relaxed text-muted">
                No action types classified yet. Use{" "}
                <span className="font-medium text-foreground">Edit classification</span> to classify
                the actions your agents take.
              </p>
            ) : (
              <div className="flex flex-col gap-1.5">
                {ORDER.filter((c) => grouped[c].length > 0).map((c) => {
                  const inClass = grouped[c];
                  const isUndoable = c === "reversible" || c === "compensable";
                  const covered = inClass.filter((r) => r.execution_mode).length;
                  return (
                    <div key={c}>
                      <ListGroupHeader
                        label={CLASS_LABEL[c]}
                        count={inClass.length}
                        support={COPY[c]}
                      >
                        {isUndoable && (
                          <span className="tabular-nums text-[12px] text-faint">
                            {covered}/{inClass.length} executable
                          </span>
                        )}
                      </ListGroupHeader>
                      {inClass.map((r) => (
                        <ListRow key={r.action_type} dense>
                          <ListIdentity className="gap-2">
                            <code className="font-mono text-[12px] text-foreground [overflow-wrap:anywhere]">
                              {r.action_type}
                            </code>
                            {r.inverse_action && (
                              <>
                                <ArrowBendUpLeft size={12} className="shrink-0 text-faint" />
                                <code className="font-mono text-[12px] text-muted [overflow-wrap:anywhere]">
                                  {r.inverse_action}
                                </code>
                              </>
                            )}
                          </ListIdentity>
                          <ListProps>
                            {r.execution_mode && (
                              <Prop className="text-faint">{MODE_LABEL[r.execution_mode]}</Prop>
                            )}
                          </ListProps>
                        </ListRow>
                      ))}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>

      {editing && (
        <RevRulesDrawer account={ACCOUNT} onClose={() => setEditing(false)} onChanged={load} />
      )}

      <ConsoleRail>{railInner}</ConsoleRail>
    </div>
  );
}

/* The action-space composition bar: segments in ladder order (safe → dangerous),
 * widths proportional to the class counts, with a quiet dot legend beneath.
 * Grey/green carries safety; the red end is honest, not alarmist. */
function ActionSpaceBar({
  grouped,
  total,
}: {
  grouped: Record<Reversibility, Rule[]>;
  total: number;
}) {
  const present = ORDER.filter((c) => grouped[c].length > 0);
  return (
    <div className="flex max-w-2xl flex-col gap-2 py-1">
      <div className="flex h-2 w-full gap-px overflow-hidden rounded-full">
        {present.map((c) => (
          <span
            key={c}
            title={`${CLASS_LABEL[c]} · ${grouped[c].length}`}
            className={cn("h-full", CLASS_FILL[c])}
            style={{ width: `${(grouped[c].length / total) * 100}%`, minWidth: 8 }}
          />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {present.map((c) => (
          <span key={c} className="flex items-center gap-1.5 text-[11.5px] text-muted">
            <span className={cn("h-2 w-2 shrink-0 rounded-full", CLASS_FILL[c])} />
            {CLASS_LABEL[c]}
            <span className="tabular-nums text-faint">{grouped[c].length}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <span className="flex items-baseline gap-1.5">
      <span className="text-[16px] font-semibold tabular-nums text-foreground">{value}</span>
      <span className="text-[12px] text-muted">{label}</span>
    </span>
  );
}

/* A reversals-log row. The whole row selects (opens the rail); the original and
 * compensating tokens stay inline deep-links to their Activity events (the evidence
 * trail), so a direct jump is one click and stopPropagation keeps it from also
 * selecting. Same flowing/edge-anchored grammar as ListRow, but a clickable row
 * can't legally nest anchors, so it's a div selector with stop-propagation links. */
function RevLogRow({
  rv,
  selected,
  onSelect,
}: {
  rv: LoggedReversal;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const isNote = rv.metadata?.manual_note || rv.tool_name === "manual_compensation_note";
  const original = rv.outcome?.reverses_action ?? "action";
  const compensating = isNote ? "manual note" : rv.tool_name ?? "compensation";
  const args = previewArgs(rv.inputs);
  const exec = rv.metadata?.execution;
  const modeLabel = exec
    ? exec.mode === "executed" && exec.executor
      ? MODE_LABEL[exec.executor]
      : MODE_LABEL.recorded
    : null;
  const stop = (e: React.MouseEvent) => e.stopPropagation();

  return (
    <div
      id={rowDomId(rv.id)}
      role="button"
      tabIndex={0}
      aria-current={selected}
      onClick={() => onSelect(rv.id)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(rv.id);
        }
      }}
      className={cn(
        "flex w-full cursor-pointer flex-col gap-1.5 rounded-md px-2 py-2 text-[13px] outline-none transition-colors duration-100 ease-out lg:flex-row lg:items-center lg:gap-3",
        selected
          ? "bg-accent/[0.08] text-foreground"
          : "hover:bg-foreground/[0.04] focus-visible:bg-foreground/[0.04]",
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <StatusGlyph state={statusGlyph(rv.status)} dense />
        {rv.outcome?.reverses ? (
          <Link
            href={`/console/monitor/events?event=${encodeURIComponent(rv.outcome.reverses)}`}
            onClick={stop}
            className="min-w-0 truncate text-[13px] text-foreground underline-offset-2 hover:text-accent hover:underline"
          >
            {original}
          </Link>
        ) : (
          <span className="min-w-0 truncate text-[13px] text-foreground">{original}</span>
        )}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5">
        <Link
          href={`/console/monitor/events?event=${encodeURIComponent(rv.id)}`}
          onClick={stop}
          className="inline-flex items-center gap-1 font-mono text-[12px] text-muted underline-offset-2 hover:text-accent hover:underline"
        >
          <ArrowArcLeft size={12} className="shrink-0 text-accent" />
          {compensating}
          {args ? <span className="text-faint">({args})</span> : null}
        </Link>
        {modeLabel && <span className="text-[12px] text-faint">{modeLabel}</span>}
        {rv.status !== "completed" && <span className="text-[12px] text-muted">{rv.status}</span>}
        <span className="text-[12px] tabular-nums text-faint">{fmtWhen(rv.timestamp)}</span>
      </div>
    </div>
  );
}

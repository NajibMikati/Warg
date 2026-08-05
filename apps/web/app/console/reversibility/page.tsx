"use client";

/*
 * REVERSALS — two plain questions, answered in plain English.
 *   1. WHAT GOT UNDONE   — the undo history. Each row is a sentence:
 *      "<action> undone by <inverse>", how it ran, when. The row does ONE
 *      thing: select (opens the rail, which holds every deep-link).
 *   2. WHAT CAN BE UNDONE — the classification, collapsed from five academic
 *      classes into three human buckets: can be undone / nothing to undo /
 *      cannot be undone. One summary sentence instead of ratio stats.
 *
 * The five-class taxonomy (idempotent…irreversible) still exists in the data
 * and the edit drawer — it is a POLICY input. But the page reads in buckets,
 * because "compensable" answers a policy author and "can be undone" answers
 * everyone. No "execution coverage" percentages; executability is stated per
 * row ("runs via Stripe" / "recorded only") where it means something.
 */

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowBendUpLeft, ArrowsClockwise, SlidersHorizontal } from "@phosphor-icons/react";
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
import { MODE_LABEL, type Rule } from "./rev-bits";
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

/* ── The three human buckets ────────────────────────────────────────────────
 * The five policy classes fold into the three answers a person actually asks
 * for. Class detail stays visible per-row as quiet support text. */
type Bucket = "undoable" | "nothing" | "cannot";

const BUCKET_OF: Record<Reversibility, Bucket> = {
  reversible: "undoable",
  compensable: "undoable",
  idempotent: "nothing",
  pivot: "cannot",
  irreversible: "cannot",
};

const BUCKET_ORDER: Bucket[] = ["undoable", "nothing", "cannot"];

const BUCKET_LABEL: Record<Bucket, string> = {
  undoable: "Can be undone",
  nothing: "Nothing to undo",
  cannot: "Cannot be undone",
};

const BUCKET_COPY: Record<Bucket, string> = {
  undoable: "Each action has an inverse warg applies or records.",
  nothing: "Read-only. There is nothing to change back.",
  cannot: "Once done, it's done — warg holds or blocks these up front instead.",
};

const BUCKET_FILL: Record<Bucket, string> = {
  undoable: "bg-verified",
  nothing: "bg-border-strong",
  cannot: "bg-foreground/60",
};

/* Why a "cannot" row cannot be undone, in words instead of a class name. */
const CANNOT_REASON: Record<string, string> = {
  pivot: "already committed",
  irreversible: "no inverse exists",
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

  // The shared keyboard-triage gesture over the undo history.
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

  const buckets = useMemo(() => {
    const g: Record<Bucket, Rule[]> = { undoable: [], nothing: [], cannot: [] };
    for (const r of rules) g[BUCKET_OF[r.classification]]?.push(r);
    return g;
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
            <SlidersHorizontal size={14} /> Classify actions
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
          {/* ── 1. WHAT GOT UNDONE ───────────────────────────────────────────── */}
          <section className="flex flex-col gap-2.5">
            <SectionLabel>Undo history</SectionLabel>
            {loading ? (
              <div className="flex flex-col gap-2.5 px-2 py-1">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-6 w-full" />
                ))}
              </div>
            ) : reversals.length === 0 ? (
              <p className="max-w-2xl px-2 py-6 text-[13px] leading-relaxed text-muted">
                Nothing has been undone yet. When you reverse an action — from a run&apos;s
                timeline or an event&apos;s <span className="font-medium text-foreground">Undo</span>{" "}
                — it lands here as a new, hash-chained event.
              </p>
            ) : (
              <ListView>
                {reversals.map((rv) => (
                  <UndoRow key={rv.id} rv={rv} selected={rv.id === selectedId} onSelect={select} />
                ))}
              </ListView>
            )}
          </section>

          {/* ── 2. WHAT CAN BE UNDONE ────────────────────────────────────────── */}
          <section className="mt-10 flex flex-col gap-3">
            <SectionLabel>What can be undone</SectionLabel>
            {!loading && rules.length > 0 && (
              <PlainSummary buckets={buckets} total={rules.length} />
            )}

            {!loading && rules.length === 0 ? (
              <p className="max-w-2xl px-2 py-6 text-[13px] leading-relaxed text-muted">
                No action types classified yet. Use{" "}
                <span className="font-medium text-foreground">Classify actions</span> to declare
                what your agents do and how each action is undone.
              </p>
            ) : (
              <div className="flex flex-col gap-1.5">
                {BUCKET_ORDER.filter((b) => buckets[b].length > 0).map((b) => (
                  <div key={b}>
                    <ListGroupHeader
                      label={BUCKET_LABEL[b]}
                      count={buckets[b].length}
                      support={BUCKET_COPY[b]}
                    />
                    {b === "nothing" ? (
                      /* Read-only actions don't earn one row each — a single quiet
                         line lists them and moves on. */
                      <div className="px-2 py-1.5">
                        <p className="font-mono text-[12px] leading-relaxed text-muted [overflow-wrap:anywhere]">
                          {buckets[b].map((r) => r.action_type).join("  ·  ")}
                        </p>
                      </div>
                    ) : (
                      buckets[b].map((r) => (
                        <ListRow key={r.action_type} dense>
                          <ListIdentity className="gap-2">
                            <code className="font-mono text-[12px] text-foreground [overflow-wrap:anywhere]">
                              {r.action_type}
                            </code>
                            {b === "undoable" && r.inverse_action && (
                              <>
                                <ArrowBendUpLeft size={12} className="shrink-0 text-faint" />
                                <code className="font-mono text-[12px] text-muted [overflow-wrap:anywhere]">
                                  {r.inverse_action}
                                </code>
                              </>
                            )}
                          </ListIdentity>
                          <ListProps>
                            {b === "undoable" && (
                              /* The honest per-row answer: does the undo RUN, or is
                                 it recorded for a human to carry out? */
                              <Prop className={r.execution_mode ? "text-muted" : "text-faint"}>
                                {r.execution_mode
                                  ? `runs ${MODE_LABEL[r.execution_mode]}`
                                  : "recorded only"}
                              </Prop>
                            )}
                            {b === "cannot" && (
                              <Prop className="text-faint">
                                {CANNOT_REASON[r.classification] ?? "cannot be undone"}
                              </Prop>
                            )}
                          </ListProps>
                        </ListRow>
                      ))
                    )}
                  </div>
                ))}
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

/* One sentence + one three-segment bar. Replaces the "71% reversible · 0%
 * execution coverage" stat pair nobody could act on. */
function PlainSummary({ buckets, total }: { buckets: Record<Bucket, Rule[]>; total: number }) {
  const undoable = buckets.undoable.length;
  const executable = buckets.undoable.filter((r) => r.execution_mode).length;
  const cannot = buckets.cannot.length;

  return (
    <div className="flex max-w-2xl flex-col gap-2.5">
      <p className="text-[13px] leading-relaxed text-secondary">
        <span className="font-medium text-foreground">
          {undoable} of {total}
        </span>{" "}
        action types can be undone
        {executable > 0 && (
          <>
            {" "}
            — <span className="font-medium text-foreground">{executable}</span> automatically
          </>
        )}
        .{" "}
        {cannot > 0 && (
          <>
            <span className="font-medium text-foreground">{cannot}</span> cannot; warg holds or
            blocks those up front.
          </>
        )}
      </p>
      <div className="flex h-2 w-full gap-px overflow-hidden rounded-full">
        {BUCKET_ORDER.filter((b) => buckets[b].length > 0).map((b) => (
          <span
            key={b}
            title={`${BUCKET_LABEL[b]} · ${buckets[b].length}`}
            className={cn("h-full", BUCKET_FILL[b])}
            style={{ width: `${(buckets[b].length / total) * 100}%`, minWidth: 8 }}
          />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {BUCKET_ORDER.filter((b) => buckets[b].length > 0).map((b) => (
          <span key={b} className="flex items-center gap-1.5 text-[11.5px] text-muted">
            <span className={cn("h-2 w-2 shrink-0 rounded-full", BUCKET_FILL[b])} />
            {BUCKET_LABEL[b]}
            <span className="tabular-nums text-faint">{buckets[b].length}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/* An undo-history row that reads as a sentence and does ONE thing: select.
 * (The old row mixed inline deep-links with row-select — two behaviors on one
 * surface. Every link now lives in the rail the row opens.) */
function UndoRow({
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
      ? `ran ${MODE_LABEL[exec.executor]}`
      : "recorded only"
    : null;

  return (
    <ListRow
      id={rowDomId(rv.id)}
      onClick={() => onSelect(rv.id)}
      selected={selected}
      ariaCurrent={selected}
    >
      <ListIdentity className="gap-2.5">
        <StatusGlyph state={statusGlyph(rv.status)} dense />
        <span className="min-w-0 flex-1 truncate text-[13px]">
          <span className="font-medium text-foreground">{original}</span>
          <span className="text-muted"> undone by </span>
          <span className="text-foreground">{compensating}</span>
          {args && <span className="text-faint"> ({args})</span>}
        </span>
      </ListIdentity>
      <ListProps>
        {modeLabel && (
          <Prop priority="md" className="text-faint">
            {modeLabel}
          </Prop>
        )}
        {rv.status !== "completed" && (
          <Prop priority="md" className="text-muted">
            {rv.status}
          </Prop>
        )}
        <Prop className="tabular-nums text-faint">{fmtWhen(rv.timestamp)}</Prop>
      </ListProps>
    </ListRow>
  );
}

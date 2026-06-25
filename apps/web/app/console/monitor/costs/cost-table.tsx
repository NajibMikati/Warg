"use client";

/*
 * Cost presentational pieces — the metric Stat tile and the per-bucket CostTable
 * (by agent / model / run). Extracted so the console Costs page and the
 * marketing product page render the SAME tables. The console links rows to the
 * agent; the marketing surface renders them statically.
 *
 * Two console-doctrine details live here so every block stays consistent:
 *   - SectionHeader: ONE section-label treatment (an eyebrow on bg-surface with a
 *     single hairline under it) shared by the chart and every table — no filled
 *     caps-bars, no mix of header styles.
 *   - collapseSingle: a table with exactly one row is not a table. It renders a
 *     compact summary line (label · calls · tokens · cost) with no column-header
 *     chrome. Header chrome is earned only at 2+ rows.
 */

import Link from "next/link";
import { Skeleton } from "@/components/ui/skeleton";
import { SectionLabel } from "@/components/ui/typography";
import { fmtUsd, fmtTokens } from "@/lib/cost";
import { cn } from "@/lib/utils";

export interface Bucket {
  calls: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  costUsd: number;
}

export interface CostRow {
  key: string;
  label: React.ReactNode;
  href?: string;
  bucket: Bucket;
}

export const COST_GRID = "grid grid-cols-[minmax(160px,1fr)_90px_130px_120px]";

const ROW_HOVER =
  "ui-tap outline-none [@media(hover:hover)and(pointer:fine)]:hover:bg-foreground/[0.03] focus-visible:bg-foreground/[0.03]";

/* The single section-label treatment used across the page (chart + tables): a
 * quiet label sitting on the page ground, no filled bar. Optional right slot for
 * a window summary or action. The content it labels carries its own containment. */
export function SectionHeader({
  children,
  right,
}: {
  children: React.ReactNode;
  right?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <SectionLabel>{children}</SectionLabel>
      {right}
    </div>
  );
}

export function CostTable({
  title,
  head,
  rows,
  loading,
  empty,
  collapseSingle = false,
}: {
  title: string;
  head: string;
  rows: CostRow[];
  loading: boolean;
  empty: string;
  collapseSingle?: boolean;
}) {
  const single = collapseSingle && !loading && rows.length === 1;
  const isEmpty = !loading && rows.length === 0;

  // One block = a quiet label on the page ground. An EMPTY block is just a muted
  // line beneath that label — never a bordered box or centered float (the rest of
  // the console signals absence with quiet text, not chrome). Rows earn the
  // hairline container; emptiness does not.
  return (
    <section className="flex flex-col gap-2">
      <SectionHeader>{title}</SectionHeader>

      {isEmpty ? (
        <p className="text-[13px] text-muted">{empty}</p>
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          {loading ? (
            <div className="divide-y divide-border">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className={cn(COST_GRID, "min-h-10")}>
                  <div className="flex items-center px-3 py-2.5">
                    <Skeleton className="h-3 w-32" />
                  </div>
                </div>
              ))}
            </div>
          ) : single ? (
            <CompactSummary row={rows[0]} />
          ) : (
            <>
              <div className={cn(COST_GRID, "h-8 border-b border-border")}>
                {[head, "calls", "tokens", "cost"].map((c, i) => (
                  <div
                    key={c}
                    className={cn(
                      "flex items-center px-3 font-mono text-[11.5px] font-medium text-muted",
                      i > 0 && "justify-end",
                    )}
                  >
                    {c}
                  </div>
                ))}
              </div>

              <div className="divide-y divide-border">
                {rows.map((r) => {
                  const cells = (
                    <>
                      <div className="flex min-w-0 items-center px-3">{r.label}</div>
                      <div className="flex items-center justify-end px-3 font-mono text-[12px] tabular-nums text-muted">
                        {fmtInt(r.bucket.calls)}
                      </div>
                      <div className="flex items-center justify-end px-3 font-mono text-[12px] tabular-nums text-muted">
                        {fmtTokens(r.bucket.totalTokens)}
                      </div>
                      <div className="flex items-center justify-end px-3 font-mono text-[12px] tabular-nums text-foreground">
                        {fmtUsd(r.bucket.costUsd)}
                      </div>
                    </>
                  );
                  return r.href ? (
                    <Link key={r.key} href={r.href} className={cn(COST_GRID, "min-h-10", ROW_HOVER)}>
                      {cells}
                    </Link>
                  ) : (
                    <div key={r.key} className={cn(COST_GRID, "min-h-10")}>
                      {cells}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}

/* One-row breakdown → a summary line, not a table. Cost stays the story. */
function CompactSummary({ row }: { row: CostRow }) {
  const b = row.bucket;
  const inner = (
    <div className="flex items-center gap-4 px-4 py-3.5">
      <div className="min-w-0 flex-1">{row.label}</div>
      <div className="hidden font-mono text-[12px] tabular-nums text-muted sm:block">
        {fmtInt(b.calls)} calls · {fmtTokens(b.totalTokens)} tokens
      </div>
      <div className="font-mono text-[13px] tabular-nums text-foreground">{fmtUsd(b.costUsd)}</div>
    </div>
  );
  return row.href ? (
    <Link href={row.href} className={cn("block", ROW_HOVER)}>
      {inner}
    </Link>
  ) : (
    inner
  );
}

export function Stat({
  label,
  value,
  sub,
  loading,
}: {
  label: string;
  value: React.ReactNode;
  sub?: string;
  loading?: boolean;
}) {
  return (
    <div className="flex flex-col gap-2 bg-card px-4 py-3.5">
      <span className="text-[12px] text-muted">{label}</span>
      {loading ? (
        <Skeleton className="h-[26px] w-16" />
      ) : (
        <span className="text-[26px] font-medium leading-none tabular-nums tracking-[-0.01em] text-foreground">
          {value}
        </span>
      )}
      <span className="min-h-[15px] text-[11px] text-faint">{!loading && sub}</span>
    </div>
  );
}

export function fmtInt(n: number): string {
  return n.toLocaleString("en-US");
}

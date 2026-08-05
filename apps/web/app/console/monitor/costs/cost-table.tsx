"use client";

/*
 * Cost presentational pieces: the metric Stat tile and the per-bucket CostTable
 * (by agent / model / run). Extracted so the console Costs page and the
 * marketing product page render the SAME tables. The console links rows to the
 * agent; the marketing surface renders them statically.
 *
 * Two console-doctrine details live here so every block stays consistent:
 *   - SectionHeader: ONE quiet section-label treatment (sentence-case sans on the
 *     page ground) shared by the chart and every table, no filled caps-bars, no
 *     boxed cards. Hierarchy is type + spacing, not borders.
 *   - collapseSingle: a table with exactly one row is not a table. It renders a
 *     compact summary line (label · calls · tokens · cost) with no column header.
 *     Column labels are earned only at 2+ rows. All values are sans (one font);
 *     mono is reserved for literal code/keys, not amounts/ids/dates.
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

/* Fluid tracks, never fixed px: these tables render at HALF width (by agent /
 * by model side by side), where rigid 500–620px grids overflowed and columns
 * painted over each other. Small minimums + fr growth fit any container. */
export const COST_GRID =
  "grid grid-cols-[minmax(0,1.5fr)_minmax(48px,0.5fr)_minmax(64px,0.8fr)_minmax(76px,0.8fr)]";
const SHARE_GRID =
  "grid grid-cols-[minmax(0,1.5fr)_minmax(48px,0.5fr)_minmax(64px,0.8fr)_minmax(76px,0.8fr)_minmax(86px,0.9fr)]";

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
  share = false,
}: {
  title: string;
  head: string;
  rows: CostRow[];
  loading: boolean;
  empty: string;
  collapseSingle?: boolean;
  /** Adds a "share" column — each row's % of the table's total spend with a
   *  proportional bar (scaled to the largest row). The triage read: WHO is the
   *  money going to, at a glance, without doing division. */
  share?: boolean;
}) {
  const single = collapseSingle && !loading && rows.length === 1;
  const isEmpty = !loading && rows.length === 0;
  const withShare = share && !single && rows.length > 1;
  const totalCost = rows.reduce((s, r) => s + r.bucket.costUsd, 0);
  const maxCost = rows.reduce((m, r) => Math.max(m, r.bucket.costUsd), 0);
  const grid = withShare ? SHARE_GRID : COST_GRID;

  // A block is a quiet label + its content sitting on the page ground, no card,
  // no hairline container, no boxed cells. Hierarchy comes from type and spacing;
  // a whole-row hover wash is the only chrome. Absence is a single muted line.
  return (
    <section className="flex flex-col gap-2">
      <SectionHeader>{title}</SectionHeader>

      {isEmpty ? (
        <p className="text-[13px] text-muted">{empty}</p>
      ) : loading ? (
        <div className="flex flex-col gap-2.5 py-1">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-3.5 w-full max-w-[280px]" />
          ))}
        </div>
      ) : single ? (
        <CompactSummary row={rows[0]} />
      ) : (
        <div className="-mx-2">
          <div className={cn(grid, "px-2 pb-1")}>
            {[head, "calls", "tokens", "cost", ...(withShare ? ["share"] : [])].map((c, i) => (
              <div key={c} className={cn("text-[11.5px] text-faint", i > 0 && "text-right")}>
                {c}
              </div>
            ))}
          </div>
          {rows.map((r) => {
            const pct = withShare && totalCost > 0 ? (r.bucket.costUsd / totalCost) * 100 : 0;
            const cells = (
              <>
                <div className="min-w-0 truncate">{r.label}</div>
                <div className="text-right text-[12.5px] tabular-nums text-muted">
                  {fmtInt(r.bucket.calls)}
                </div>
                <div className="text-right text-[12.5px] tabular-nums text-muted">
                  {fmtTokens(r.bucket.totalTokens)}
                </div>
                <div className="text-right text-[12.5px] tabular-nums text-foreground">
                  {fmtUsd(r.bucket.costUsd)}
                </div>
                {withShare && (
                  <div className="flex items-center justify-end gap-2">
                    <span className="h-1 w-10 shrink-0 overflow-hidden rounded-full bg-foreground/[0.06]">
                      <span
                        className="block h-full rounded-full bg-foreground/25"
                        style={{
                          width: `${maxCost > 0 ? Math.max(4, (r.bucket.costUsd / maxCost) * 100) : 0}%`,
                        }}
                      />
                    </span>
                    <span className="w-9 text-right text-[12px] tabular-nums text-muted">
                      {pct >= 1 ? `${Math.round(pct)}%` : "<1%"}
                    </span>
                  </div>
                )}
              </>
            );
            return r.href ? (
              <Link
                key={r.key}
                href={r.href}
                className={cn(grid, "items-center rounded-md px-2 py-1.5", ROW_HOVER)}
              >
                {cells}
              </Link>
            ) : (
              <div key={r.key} className={cn(grid, "items-center px-2 py-1.5")}>
                {cells}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

/* One-row breakdown → a summary line on the page, not a table. */
function CompactSummary({ row }: { row: CostRow }) {
  const b = row.bucket;
  const inner = (
    <div className="flex items-center gap-4 py-1.5">
      <div className="min-w-0 flex-1">{row.label}</div>
      <div className="hidden text-[12.5px] tabular-nums text-muted sm:block">
        {fmtInt(b.calls)} calls · {fmtTokens(b.totalTokens)} tokens
      </div>
      <div className="text-[13px] tabular-nums text-foreground">{fmtUsd(b.costUsd)}</div>
    </div>
  );
  return row.href ? (
    <Link href={row.href} className={cn("-mx-2 block rounded-md px-2", ROW_HOVER)}>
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
    <div className="flex flex-col gap-1.5">
      <span className="text-[12px] text-muted">{label}</span>
      {loading ? (
        <Skeleton className="h-[28px] w-16" />
      ) : (
        <span className="text-[27px] font-medium leading-none tabular-nums tracking-[-0.01em] text-foreground">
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

"use client";

/*
 * Cost presentational pieces — the metric Stat tile and the per-bucket CostTable
 * (by agent / model / run). Extracted so the console Costs page and the
 * marketing product page render the SAME tables. The console links rows to the
 * agent; the marketing surface renders them statically.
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

export function CostTable({
  title,
  head,
  rows,
  loading,
  empty,
}: {
  title: string;
  head: string;
  rows: CostRow[];
  loading: boolean;
  empty: string;
}) {
  return (
    <section className="overflow-hidden rounded-lg border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border bg-surface px-4 py-2.5">
        <SectionLabel>{title}</SectionLabel>
      </div>

      <div className={cn(COST_GRID, "h-8 border-b border-border bg-surface")}>
        {[head, "calls", "tokens", "cost"].map((c, i) => (
          <div
            key={c}
            className={cn("flex items-center px-3 font-mono text-[11.5px] font-medium text-muted", i > 0 && "justify-end")}
          >
            {c}
          </div>
        ))}
      </div>

      {loading ? (
        <div className="divide-y divide-border">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className={cn(COST_GRID, "h-10")}>
              <div className="flex items-center px-3">
                <Skeleton className="h-3 w-32" />
              </div>
            </div>
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="px-4 py-10 text-center text-[13px] text-muted">{empty}</div>
      ) : (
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
              <Link
                key={r.key}
                href={r.href}
                className={cn(
                  COST_GRID,
                  "h-10 outline-none transition-colors duration-100",
                  "[@media(hover:hover)and(pointer:fine)]:hover:bg-foreground/[0.03] focus-visible:bg-foreground/[0.03]",
                )}
              >
                {cells}
              </Link>
            ) : (
              <div key={r.key} className={cn(COST_GRID, "h-10")}>
                {cells}
              </div>
            );
          })}
        </div>
      )}
    </section>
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

/*
 * Console data primitives — the reusable design language the Costs page seeds and
 * the other data pages (Agents / Trust tiers / Reversals…) inherit. Everything
 * here is STILL and FLAT: depth comes from surface tokens + hairlines, never
 * shadows; one accent; mono tabular numerics.
 *
 *   Panel        a raised surface (bg-card) with a hairline border + a light
 *                label header (not a heavy filled caps-bar) — figure-ground L3.
 *   Metric       a single figure with emphasis tiers (hero vs supporting).
 *   Glyph        a small monogram tile so a row reads by shape before text.
 *   MeterBar     a quiet relative-magnitude bar (accent = magnitude meaning).
 *   Breakdown    the "right-size to the data" pattern: collapses to compact
 *                summary rows when there are few entries, becomes a scannable
 *                table only when there are enough rows to earn header chrome.
 */

import type { ReactNode } from "react";
import { SectionLabel } from "@/components/ui/typography";
import { fmtUsd, fmtTokens } from "@/lib/cost";
import { cn } from "@/lib/utils";

/* ── Surface ──────────────────────────────────────────────────────────────── */

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <section className={cn("overflow-hidden rounded-xl border border-border bg-card", className)}>
      {children}
    </section>
  );
}

export function PanelHeader({
  children,
  right,
  className,
}: {
  children: ReactNode;
  right?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex h-10 items-center justify-between gap-3 border-b border-border px-4", className)}>
      <SectionLabel>{children}</SectionLabel>
      {right}
    </div>
  );
}

/* ── Metric ───────────────────────────────────────────────────────────────── */

export function Metric({
  label,
  value,
  sub,
  hero,
  align = "left",
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  sub?: ReactNode;
  hero?: boolean;
  align?: "left" | "right";
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-1.5", align === "right" && "items-end text-right", className)}>
      <span className="text-[12px] text-muted">{label}</span>
      <span
        className={cn(
          "font-mono font-medium leading-none tabular-nums tracking-[-0.01em] text-foreground",
          hero ? "text-[26px] sm:text-[32px]" : "text-[18px]",
        )}
      >
        {value}
      </span>
      <span className="min-h-[14px] text-[11px] leading-tight text-faint">{sub}</span>
    </div>
  );
}

/* ── Glyph ────────────────────────────────────────────────────────────────── */

export function Glyph({ name, className }: { name: string; className?: string }) {
  const initials = name.replace(/[^a-zA-Z0-9]/g, "").slice(0, 2).toUpperCase() || "··";
  return (
    <span
      aria-hidden
      className={cn(
        "grid h-6 w-6 shrink-0 place-items-center rounded-md border border-border bg-inset font-mono text-[10px] font-medium text-secondary",
        className,
      )}
    >
      {initials}
    </span>
  );
}

/* ── MeterBar ─────────────────────────────────────────────────────────────── */

export function MeterBar({
  value,
  max,
  className,
}: {
  value: number;
  max: number;
  className?: string;
}) {
  const pct = max > 0 ? Math.max(3, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-inset", className)} aria-hidden>
      <div className="h-full rounded-full bg-accent/55" style={{ width: `${pct}%` }} />
    </div>
  );
}

/* ── Breakdown: right-size to the data ────────────────────────────────────── */

export interface BreakdownEntry {
  key: string;
  name: string;
  calls: number;
  totalTokens: number;
  costUsd: number;
  href?: string;
}

const COMPACT_AT = 2; // ≤ this many rows reads as a summary, not a table.

export function Breakdown({
  title,
  head,
  entries,
  total,
  showGlyph = true,
  empty = "No data yet.",
}: {
  title: string;
  head: string;
  entries: BreakdownEntry[];
  total: number;
  showGlyph?: boolean;
  empty?: string;
}) {
  const compact = entries.length <= COMPACT_AT;
  return (
    <Panel className="flex h-full flex-col">
      <PanelHeader
        right={
          entries.length > 0 ? (
            <span className="font-mono text-[11px] tabular-nums text-faint">{entries.length}</span>
          ) : undefined
        }
      >
        {title}
      </PanelHeader>

      {entries.length === 0 ? (
        <div className="px-4 py-8 text-center text-[13px] text-muted">{empty}</div>
      ) : compact ? (
        // Few entries → summary rows (no column chrome). Cost is the emphasis.
        <div className="flex flex-1 flex-col divide-y divide-border">
          {entries.map((e) => {
            const share = total > 0 ? (e.costUsd / total) * 100 : 0;
            return (
              <div key={e.key} className="flex items-center gap-3 px-4 py-3">
                {showGlyph && <Glyph name={e.name} />}
                <div className="flex min-w-0 flex-col">
                  <span className="truncate font-mono text-[12.5px] text-foreground">{e.name}</span>
                  <span className="mt-0.5 font-mono text-[11px] tabular-nums text-faint">
                    {e.calls.toLocaleString("en-US")} calls · {fmtTokens(e.totalTokens)} tokens
                  </span>
                </div>
                <div className="ml-auto flex flex-col items-end">
                  <span className="font-mono text-[13px] font-medium tabular-nums text-foreground">
                    {fmtUsd(e.costUsd)}
                  </span>
                  {entries.length > 1 && (
                    <span className="mt-0.5 font-mono text-[11px] tabular-nums text-faint">
                      {share.toFixed(0)}%
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        // Enough rows to scan → a table earns its header.
        <div className="flex flex-1 flex-col">
          <div className="grid grid-cols-[minmax(120px,1fr)_70px_92px_92px] border-b border-border px-4 py-1.5">
            {[head, "calls", "tokens", "cost"].map((h, i) => (
              <span
                key={h}
                className={cn("font-mono text-[11px] text-muted", i > 0 && "text-right")}
              >
                {h}
              </span>
            ))}
          </div>
          <div className="divide-y divide-border">
            {entries.map((e) => {
              const max = entries[0]?.costUsd ?? 0;
              return (
                <div
                  key={e.key}
                  className="grid grid-cols-[minmax(120px,1fr)_70px_92px_92px] items-center px-4 py-2"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    {showGlyph && <Glyph name={e.name} />}
                    <span className="truncate font-mono text-[12.5px] text-foreground">{e.name}</span>
                  </span>
                  <span className="text-right font-mono text-[12px] tabular-nums text-muted">
                    {e.calls.toLocaleString("en-US")}
                  </span>
                  <span className="text-right font-mono text-[12px] tabular-nums text-muted">
                    {fmtTokens(e.totalTokens)}
                  </span>
                  <span className="relative text-right font-mono text-[12px] font-medium tabular-nums text-foreground">
                    {fmtUsd(e.costUsd)}
                    <span className="sr-only">{max > 0 ? `${((e.costUsd / max) * 100).toFixed(0)}% of top` : ""}</span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </Panel>
  );
}

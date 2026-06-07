"use client";

/*
 * COSTS — step-level cost + token attribution rolled up per agent, per model and
 * per run. Mirrors Supabase's reports style: a calm metric strip over dense,
 * hairline-bordered tables. All figures are DERIVED from recorded llm_completion
 * usage (see lib/cost.ts), so the agent request path is never touched.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowsClockwise, CurrencyDollar } from "@phosphor-icons/react";
import { Skeleton } from "@/components/ui/skeleton";
import { SectionLabel } from "@/components/ui/typography";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { fmtUsd, fmtTokens } from "@/lib/cost";
import { fmtTime } from "@/lib/event-format";
import { cn } from "@/lib/utils";

const POLL_MS = 10000;

interface Bucket {
  calls: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  costUsd: number;
}
interface CostData {
  totals: Bucket;
  agents: (Bucket & { agent_id: string })[];
  models: (Bucket & { model: string })[];
  runs: (Bucket & { session_id: string; agent_id: string; started: string })[];
  scanned: number;
}

export default function CostsPage() {
  const [data, setData] = useState<CostData | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/costs?account_id=${encodeURIComponent(ACCOUNT)}`, {
        cache: "no-store",
      });
      const d = (await res.json()) as CostData;
      setData(d);
    } catch {
      /* keep last good */
    }
  }, []);

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(id);
  }, [load]);

  const loading = data === null;
  const t = data?.totals;
  const avg = t && t.calls > 0 ? t.costUsd / t.calls : 0;

  return (
    <div className="flex h-full flex-col">
      {/* Toolbar */}
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-surface px-4">
        <span className="text-[13px] font-medium">Costs</span>
        <button
          onClick={() => void load()}
          aria-label="Refresh"
          className="ml-auto grid h-[26px] w-[26px] place-items-center rounded-md border border-border bg-card text-muted outline-none transition-colors duration-150 hover:border-border-strong hover:text-foreground"
        >
          <ArrowsClockwise size={14} />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        <div className="mx-auto flex w-full max-w-[1080px] flex-col gap-6 px-6 py-6">
          {/* Metric strip */}
          <div className="overflow-hidden rounded-lg border border-border bg-border">
            <div className="grid grid-cols-2 gap-px sm:grid-cols-4">
              <Stat label="Total cost" value={t ? fmtUsd(t.costUsd) : ""} loading={loading} />
              <Stat label="Tokens" value={t ? fmtTokens(t.totalTokens) : ""} loading={loading} sub={t ? `${fmtTokens(t.inputTokens)} in · ${fmtTokens(t.outputTokens)} out` : undefined} />
              <Stat label="LLM calls" value={t ? fmtInt(t.calls) : ""} loading={loading} />
              <Stat label="Avg cost / call" value={t ? fmtUsd(avg) : ""} loading={loading} />
            </div>
          </div>

          <CostTable
            title="By agent"
            head="agent_id"
            loading={loading}
            empty="No attributable LLM cost yet."
            rows={(data?.agents ?? []).map((a) => ({
              key: a.agent_id,
              label: <span className="truncate font-mono text-[12.5px] text-foreground">{a.agent_id}</span>,
              href: `/console/monitor/agents/${encodeURIComponent(a.agent_id)}`,
              bucket: a,
            }))}
          />

          <CostTable
            title="By model"
            head="model"
            loading={loading}
            empty="No model usage yet."
            rows={(data?.models ?? []).map((m) => ({
              key: m.model,
              label: <span className="truncate font-mono text-[12.5px] text-foreground">{m.model}</span>,
              bucket: m,
            }))}
          />

          <CostTable
            title="Top runs by cost"
            head="run"
            loading={loading}
            empty="No runs with cost yet."
            rows={(data?.runs ?? []).map((r) => ({
              key: r.session_id,
              label: (
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-mono text-[12px] text-secondary">{r.agent_id}</span>
                  <span className="truncate font-mono text-[11px] text-faint">
                    {r.session_id.slice(0, 8)} · {fmtTime(r.started)}
                  </span>
                </span>
              ),
              href: `/console/monitor/agents/${encodeURIComponent(r.agent_id)}`,
              bucket: r,
            }))}
          />
        </div>
      </div>

      {/* Status bar */}
      <div className="flex h-9 shrink-0 items-center gap-2.5 border-t border-border bg-surface px-3 text-[12px] text-muted">
        <CurrencyDollar size={14} className="text-muted" />
        <span className="font-mono text-[11px] text-faint">derived from llm_completion usage</span>
        {data && (
          <>
            <span className="text-border-strong">·</span>
            <span className="tabular-nums">{fmtInt(data.scanned)} events scanned</span>
          </>
        )}
      </div>
    </div>
  );
}

interface Row {
  key: string;
  label: React.ReactNode;
  href?: string;
  bucket: Bucket;
}

const GRID = "grid grid-cols-[minmax(160px,1fr)_90px_130px_120px]";

function CostTable({
  title,
  head,
  rows,
  loading,
  empty,
}: {
  title: string;
  head: string;
  rows: Row[];
  loading: boolean;
  empty: string;
}) {
  return (
    <section className="overflow-hidden rounded-lg border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border bg-surface px-4 py-2.5">
        <SectionLabel>{title}</SectionLabel>
      </div>

      {/* Column header */}
      <div className={cn(GRID, "h-8 border-b border-border bg-surface")}>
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

      {loading ? (
        <div className="divide-y divide-border">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className={cn(GRID, "h-10")}>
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
                  GRID,
                  "h-10 outline-none transition-colors duration-100",
                  "[@media(hover:hover)and(pointer:fine)]:hover:bg-foreground/[0.03] focus-visible:bg-foreground/[0.03]",
                )}
              >
                {cells}
              </Link>
            ) : (
              <div key={r.key} className={cn(GRID, "h-10")}>
                {cells}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function Stat({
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

function fmtInt(n: number): string {
  return n.toLocaleString("en-US");
}

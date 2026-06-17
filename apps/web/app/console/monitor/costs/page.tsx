"use client";

/*
 * COSTS — step-level cost + token attribution rolled up per agent, per model and
 * per run. Mirrors Supabase's reports style: a calm metric strip over dense,
 * hairline-bordered tables. All figures are DERIVED from recorded llm_completion
 * usage (see lib/cost.ts), so the agent request path is never touched.
 */

import { useCallback, useEffect, useState } from "react";
import { ArrowsClockwise, CurrencyDollar } from "@phosphor-icons/react";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { fmtUsd, fmtTokens } from "@/lib/cost";
import { fmtTime } from "@/lib/event-format";
import { CostTable, Stat, fmtInt, type Bucket } from "./cost-table";

const POLL_MS = 10000;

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


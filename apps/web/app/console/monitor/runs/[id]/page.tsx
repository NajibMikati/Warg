"use client";

/*
 * MONITOR ▸ RUNS ▸ [id] — one run on its own URL (the deep-dive).
 *
 * Fetches /api/runs/[id] (the run summary + its ordered events + the recomputed
 * verify verdicts) and renders the recomposed RunDetail (./run-detail): the
 * integrity verdict as plain text, the Goal line, the flowing step timeline with
 * the causal graph / replay / reverse-run actions — plus the shared Evidence panel
 * for a selected step. Nothing here is a second source of truth; the run is derived
 * and integrity is recomputed, never a stored flag. Returning to the list carries
 * ?run=<id> so the run stays selected (sticky-selection rule).
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { computeHash } from "@accountability/core/integrity";
import { CaretLeft, CircleNotch, Path } from "@phosphor-icons/react";
import { RunDetail } from "./run-detail";
import { EvidencePanel } from "../../../evidence-panel";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import type { AgentEvent } from "../../../types";
import type { Run, RunSummary } from "@/lib/run";

interface RunResponse {
  run: RunSummary;
  events: AgentEvent[];
  verify: {
    valid: boolean;
    brokenAt: number | null;
    count: number;
    byId: Record<string, { valid: boolean; reason?: string }>;
  };
  error?: string;
  message?: string;
}

export default function RunPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = decodeURIComponent(String(params?.id ?? ""));

  const [data, setData] = useState<RunResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [cache, setCache] = useState<Record<string, AgentEvent>>({});

  const load = useCallback(async () => {
    const res = await fetch(
      `/api/runs/${encodeURIComponent(id)}?account_id=${encodeURIComponent(ACCOUNT)}`,
      { cache: "no-store" },
    );
    const d = (await res.json()) as RunResponse;
    if (!res.ok) {
      setError(d.message ?? "Run not found.");
      setData(null);
      return;
    }
    setError(null);
    setData(d);
    setCache((c) => {
      const next = { ...c };
      for (const e of d.events) next[e.id] = e;
      return next;
    });
  }, [id]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    load()
      .catch(() => alive && setError("Run not found."))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [load]);

  const integrityOf = useCallback(
    (e: AgentEvent): boolean | null => data?.verify.byId[e.id]?.valid ?? null,
    [data],
  );

  const cacheSiblings = useCallback((evs: AgentEvent[]) => {
    if (!evs.length) return;
    setCache((c) => {
      const next = { ...c };
      for (const ev of evs) next[ev.id] = ev;
      return next;
    });
  }, []);

  const run: Run | null = data ? { ...data.run, events: data.events } : null;
  const selected = selectedId ? cache[selectedId] ?? null : null;

  return (
    <div className="flex h-full flex-col">
      {/* Toolbar — calm, no fill, one hairline (matches Runs/Approvals). The back
          link carries ?run=<id> so returning to the list re-selects this run (the
          row wash + rail), per the sticky-selection rule. */}
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-8">
        <Link
          href={`/console/monitor/runs?run=${encodeURIComponent(id)}`}
          className="-ml-2 flex h-7 items-center gap-1 rounded-md pl-1.5 pr-2.5 text-[12px] text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.04] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          <CaretLeft size={14} weight="bold" />
          Runs
        </Link>
        <Path size={14} className="text-faint" />
        {run ? (
          <span className="truncate text-[13px] font-medium text-foreground">{run.agent_id}</span>
        ) : (
          <span className="truncate text-[13px] text-muted">{id}</span>
        )}
      </div>

      {loading ? (
        <div className="flex flex-1 items-center justify-center gap-2 text-[13px] text-muted">
          <CircleNotch size={16} className="animate-spin" /> Loading run…
        </div>
      ) : error || !run ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 text-center">
          <span className="grid h-9 w-9 place-items-center rounded-md border border-border text-faint">
            <Path size={16} />
          </span>
          <p className="text-[14px] font-medium">{error ?? "Run not found."}</p>
          <button
            type="button"
            onClick={() => router.push("/console/monitor/runs")}
            className="rounded text-[12.5px] text-accent outline-none hover:underline focus-visible:ring-2 focus-visible:ring-accent/50"
          >
            Back to all runs
          </button>
        </div>
      ) : (
        <RunDetail
          run={run}
          integrityOf={integrityOf}
          intent={run.intent}
          selectedId={selectedId}
          onSelectEvent={setSelectedId}
          onReversed={() => void load()}
        />
      )}

      <EvidencePanel
        event={selected}
        valid={selected ? integrityOf(selected) : null}
        reason={selected ? data?.verify.byId[selected.id]?.reason : undefined}
        onClose={() => setSelectedId(null)}
        computeHash={computeHash}
        onReversed={() => void load()}
        onSelectEvent={setSelectedId}
        onViewRun={(sid) => router.push(`/console/monitor/runs/${encodeURIComponent(sid)}`)}
        onViewAgent={(aid) => router.push(`/console/monitor/agents/${encodeURIComponent(aid)}`)}
        onOpenRule={(ruleId) =>
          router.push(`/console/governance/rules?rule=${encodeURIComponent(ruleId)}`)
        }
        onSiblingsLoaded={cacheSiblings}
      />
    </div>
  );
}

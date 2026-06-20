"use client";

/*
 * MONITOR ▸ RUNS ▸ [id] — one run on its own URL.
 *
 * Fetches /api/runs/[id] (the run summary + its ordered events + the recomputed
 * verify verdicts) and renders the EXISTING run timeline (app/console/runs.tsx):
 * the rolled-up integrity verdict, the Goal line from intent when present, the
 * stepped timeline with the causal graph, replay, and reverse-run — plus the
 * shared Evidence panel for a selected step. Nothing here is a second source of
 * truth; the run is derived and integrity is recomputed, never a stored flag.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { computeHash } from "@accountability/core/integrity";
import { CaretLeft, CircleNotch, Path } from "@phosphor-icons/react";
import { RunTimeline } from "../../../runs";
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
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-surface px-4">
        <Link
          href="/console/monitor/runs"
          className="flex h-[26px] items-center gap-1 rounded-md border border-border bg-card pl-1.5 pr-2.5 text-[12px] text-muted outline-none transition-colors duration-150 hover:border-border-strong hover:text-foreground focus-visible:border-accent"
        >
          <CaretLeft size={14} weight="bold" />
          Runs
        </Link>
        <Path size={14} className="text-muted" />
        {run ? (
          <>
            <span className="truncate font-mono text-[12.5px]">{run.agent_id}</span>
            <span className="text-[12px] text-muted">
              · {run.event_count} event{run.event_count === 1 ? "" : "s"}
            </span>
          </>
        ) : (
          <span className="truncate font-mono text-[12.5px] text-muted">{id}</span>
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
        <RunTimeline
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

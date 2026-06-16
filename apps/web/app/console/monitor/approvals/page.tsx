"use client";

/*
 * APPROVALS — human-in-the-loop queue for require_approval rules. Lists actions
 * the SDK HELD (status='pending') and lets a reviewer Approve or Deny. The
 * decision is recorded server-side as a new hash-chained event (approve →
 * completed, deny → blocked); the held event itself is never rewritten.
 *
 * Live: polls + Supabase Realtime so newly-held actions appear without refresh.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, X, Tray } from "@phosphor-icons/react";
import { Skeleton } from "@/components/ui/skeleton";
import { AgentFilter } from "../../agent-filter";
import { getBrowserSupabase } from "@/lib/supabase-browser";
import { fmtTime } from "@/lib/event-format";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";

const POLL_MS = 5000;

interface Approval {
  id: string;
  timestamp: string;
  agent_id: string;
  session_id: string;
  action_type: string;
  tool_name: string | null;
  inputs: Record<string, unknown>;
  reasoning: string | null;
  authority: string;
  rule: {
    field?: string;
    operator?: string;
    threshold?: number;
    mode?: string;
    observed?: number;
  };
}

/* A row the reviewer just decided: kept on screen with its retry-grant state
   (approval arms a one-shot retry; it never re-executes the action). */
interface Decided {
  item: Approval;
  decision: "approved" | "denied";
  grant: { status: "armed" | "consumed" | "expired"; expires_at: string } | null;
  /** Surface the decision came through: "console" (default) or "slack". */
  via?: string;
}

/* Decision rows the server reports (decisions made elsewhere, e.g. Slack). */
interface ServerDecided {
  id: string;
  decision: "approved" | "denied";
  via: string;
  grant: Decided["grant"];
}

export default function ApprovalsPage() {
  const [items, setItems] = useState<Approval[]>([]);
  const [decided, setDecided] = useState<Decided[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [agent, setAgent] = useState("");

  // Pending items scoped to the selected agent (empty = all agents).
  const shown = useMemo(
    () => (agent ? items.filter((i) => i.agent_id === agent) : items),
    [items, agent],
  );

  // Oldest waiting item, so the queue leads with "N waiting · oldest X ago".
  const oldestAge = useMemo(() => {
    if (shown.length === 0) return null;
    const oldest = Math.min(...shown.map((i) => new Date(i.timestamp).getTime()));
    return ageSince(oldest);
  }, [shown]);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/approvals?account_id=${ACCOUNT}`, { cache: "no-store" });
      const data = await res.json();
      const serverDecided: ServerDecided[] = data.decided ?? [];
      // A pending row that vanished because someone decided it elsewhere
      // (e.g. one click in Slack) moves to the decided strip with its source.
      setItems((prev) => {
        const next: Approval[] = data.approvals ?? [];
        const nextIds = new Set(next.map((a) => a.id));
        const byId = new Map(serverDecided.map((d) => [d.id, d]));
        const moved = prev
          .filter((p) => !nextIds.has(p.id))
          .flatMap((item) => {
            const sd = byId.get(item.id);
            return sd ? [{ item, decision: sd.decision, grant: sd.grant, via: sd.via }] : [];
          });
        if (moved.length > 0) {
          setDecided((prevD) => [
            ...moved.filter((m) => !prevD.some((x) => x.item.id === m.item.id)),
            ...prevD,
          ]);
        }
        return next;
      });
    } catch {
      /* keep last good */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(id);
  }, [load]);

  useEffect(() => {
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    const channel = supabase
      .channel("approvals-feed")
      .on("postgres_changes", { event: "*", schema: "public", table: "events" }, () => void load())
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [load]);

  const decide = async (item: Approval, decision: "approve" | "deny") => {
    setBusyId(item.id);
    setItems((prev) => prev.filter((x) => x.id !== item.id));
    try {
      const res = await fetch("/api/approvals", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ event_id: item.id, decision, account_id: ACCOUNT }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setDecided((prev) => [
          {
            item,
            decision: decision === "approve" ? "approved" : "denied",
            grant: data.grant ?? null,
          },
          ...prev.filter((d) => d.item.id !== item.id),
        ]);
      } else {
        void load();
      }
    } catch {
      void load();
    } finally {
      setBusyId(null);
    }
  };

  // Track armed grants until they are consumed (the agent retried) or expire.
  useEffect(() => {
    const armed = decided.filter((d) => d.grant?.status === "armed");
    if (armed.length === 0) return;
    const id = setInterval(async () => {
      for (const d of armed) {
        try {
          const res = await fetch(`/api/approvals/status?event_id=${d.item.id}`, {
            cache: "no-store",
          });
          const data = await res.json();
          if (data.grant && data.grant.status !== "armed") {
            setDecided((prev) =>
              prev.map((x) => (x.item.id === d.item.id ? { ...x, grant: data.grant } : x)),
            );
          }
        } catch {
          /* keep last known state */
        }
      }
    }, POLL_MS);
    return () => clearInterval(id);
  }, [decided]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-surface px-4">
        <span className="text-[13px] font-medium">Approvals</span>
        {shown.length > 0 && (
          <span className="rounded-full bg-blocked/15 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-blocked">
            {shown.length} pending
          </span>
        )}
        <div className="ml-auto">
          <AgentFilter value={agent} onChange={setAgent} />
        </div>
      </div>

      {/* Honest expectation: approval never re-executes the action; it arms a
          one-shot retry grant the agent consumes on its next identical call. */}
      <div className="flex shrink-0 items-center gap-2 border-b border-border bg-surface px-4 py-2 text-[12px] text-muted">
        Approving records the decision and arms a one-shot retry: when the agent retries the same
        call within 10 minutes, it executes once. warg never re-executes it for you.
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        <div className="mx-auto max-w-3xl px-6 py-6">
          {shown.length > 0 && (
            <div className="mb-4 flex items-baseline gap-2">
              <span className="text-[15px] font-semibold tabular-nums text-foreground">
                {shown.length} action{shown.length === 1 ? "" : "s"} waiting
              </span>
              {oldestAge && (
                <span className="text-[12.5px] text-muted">· oldest {oldestAge} ago</span>
              )}
            </div>
          )}
          {decided.length > 0 && (
            <div className="mb-5 flex flex-col gap-2">
              {decided.map((d) => (
                <DecidedRow key={d.item.id} d={d} />
              ))}
            </div>
          )}
          {loading && shown.length === 0 ? (
            <div className="flex flex-col gap-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="rounded-lg border border-border bg-card p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex flex-col gap-2">
                      <Skeleton className="h-4 w-40" />
                      <Skeleton className="h-3 w-28" />
                    </div>
                    <div className="flex gap-2">
                      <Skeleton className="h-8 w-20" />
                      <Skeleton className="h-8 w-24" />
                    </div>
                  </div>
                  <Skeleton className="mt-3 h-9 w-full" />
                </div>
              ))}
            </div>
          ) : shown.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-20 text-center">
              <span className="grid h-10 w-10 place-items-center rounded-md border border-border text-muted">
                <Tray size={20} />
              </span>
              <p className="text-[14px] font-medium">
                {agent ? "Nothing awaiting approval for this agent" : "Nothing awaiting approval"}
              </p>
              <p className="max-w-sm text-[13px] text-muted">
                Actions matching a <span className="font-medium">require approval</span> rule are held
                here for a human decision.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {shown.map((item) => (
                <div key={item.id} className="rounded-lg border border-border bg-card p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center rounded-md bg-foreground/5 px-1.5 py-0.5 font-mono text-[11.5px]">
                          {item.action_type}
                        </span>
                        <span className="font-mono text-[12px] text-muted">{item.agent_id}</span>
                      </div>
                      <div className="mt-1 font-mono text-[11.5px] text-muted">
                        {fmtTime(item.timestamp)}
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <button
                        onClick={() => decide(item, "deny")}
                        disabled={busyId === item.id}
                        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-3 text-[13px] font-medium text-muted outline-none transition-colors duration-150 hover:border-tampered/40 hover:bg-tampered/10 hover:text-tampered focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50"
                      >
                        <X size={16} weight="bold" /> Deny
                      </button>
                      <button
                        onClick={() => decide(item, "approve")}
                        disabled={busyId === item.id}
                        className="inline-flex h-8 items-center gap-1.5 rounded-md bg-verified px-3 text-[13px] font-medium text-white outline-none transition-colors duration-150 hover:bg-verified/90 focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50"
                      >
                        <Check size={16} weight="bold" /> Approve
                      </button>
                    </div>
                  </div>

                  {/* Matched rule */}
                  <div className="mt-3 flex flex-wrap items-center gap-2 rounded-md border border-blocked/30 bg-blocked/[0.08] px-2.5 py-2">
                    <span className="text-[11px] font-medium uppercase tracking-wide text-blocked">
                      Matched rule
                    </span>
                    <code className="font-mono text-[12px] text-foreground">
                      {item.rule.field} {item.rule.operator} {item.rule.threshold}
                    </code>
                    {item.rule.observed !== undefined && (
                      <span className="text-[12px] text-muted">observed {item.rule.observed}</span>
                    )}
                  </div>

                  {item.reasoning && (
                    <p className="mt-3 text-[13px] leading-relaxed">{item.reasoning}</p>
                  )}

                  <div className="mt-3">
                    <div className="mb-1 text-[11px] font-medium uppercase tracking-wide text-muted">
                      Inputs
                    </div>
                    <pre className="overflow-x-auto rounded-md border border-border bg-background p-2.5 font-mono text-[11.5px] leading-relaxed">
                      {JSON.stringify(item.inputs, null, 2)}
                    </pre>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* Compact relative age: "just now" / "5m" / "3h" / "2 days". */
function ageSince(ms: number): string {
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.round(h / 24);
  return `${d} day${d === 1 ? "" : "s"}`;
}

/* One just-decided row: decision plus the retry-grant state. */
function DecidedRow({ d }: { d: Decided }) {
  const expired = d.grant?.status === "armed" && new Date(d.grant.expires_at).getTime() < Date.now();
  const grantText =
    d.decision === "denied"
      ? "denied · nothing armed"
      : !d.grant
        ? "approved · recorded"
        : d.grant.status === "consumed"
          ? "consumed · agent retried"
          : expired || d.grant.status === "expired"
            ? "retry window expired"
            : `armed for retry until ${fmtTime(d.grant.expires_at)}`;
  const viaText = d.via === "slack" ? " · via Slack" : "";
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-2.5">
      <div className="flex min-w-0 items-center gap-2">
        <span className="inline-flex items-center rounded-md bg-foreground/5 px-1.5 py-0.5 font-mono text-[11.5px]">
          {d.item.action_type}
        </span>
        <span className="truncate font-mono text-[12px] text-muted">{d.item.agent_id}</span>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <span
          className={
            d.decision === "approved"
              ? "inline-flex items-center gap-1 text-[12px] font-medium text-verified"
              : "inline-flex items-center gap-1 text-[12px] font-medium text-tampered"
          }
        >
          {d.decision === "approved" ? <Check size={13} weight="bold" /> : <X size={13} weight="bold" />}
          {d.decision === "approved" ? "Approved" : "Denied"}
        </span>
        <span className="font-mono text-[11px] text-faint">{grantText}{viaText}</span>
      </div>
    </div>
  );
}

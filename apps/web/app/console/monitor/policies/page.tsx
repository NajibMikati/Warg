"use client";

/*
 * POLICIES (read-only). Governance owns rule creation and editing. This view is
 * a read-only mirror of the same public.policies table so operators can see what
 * is enforced from inside Monitor, with a link to edit in Governance. There is
 * one editor for these rules, and it lives in Governance > Rules.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowsClockwise, ArrowUpRight } from "@phosphor-icons/react";
import { Skeleton } from "@/components/ui/skeleton";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";
import { RuleSentence, relTime, type GuardRule } from "@/app/console/governance/rules/shared";

export default function PoliciesPage() {
  const [policies, setPolicies] = useState<GuardRule[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    fetch(`/api/policies?account_id=${ACCOUNT}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setPolicies(d.policies ?? []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);
  useEffect(load, [load]);

  const active = policies.filter((p) => p.enabled).length;

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-surface px-4">
        <span className="text-[13px] font-medium">Policies</span>
        <Link
          href="/console/governance/rules"
          className="ml-auto flex h-[26px] items-center gap-1.5 rounded-md border border-border bg-card px-2.5 text-[12px] font-medium text-foreground outline-none transition-colors duration-150 hover:border-border-strong focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          Edit in Governance <ArrowUpRight size={13} />
        </Link>
        <button
          onClick={load}
          aria-label="Refresh"
          className="grid h-[26px] w-[26px] place-items-center rounded-md border border-border bg-card text-muted outline-none transition-colors duration-150 hover:border-border-strong hover:text-foreground"
        >
          <ArrowsClockwise size={14} />
        </button>
      </div>

      <div className="flex shrink-0 items-center gap-2 border-b border-border bg-surface px-4 py-2 text-[12px] text-muted">
        Read-only view of the enforced ruleset. Create and edit rules in{" "}
        <Link
          href="/console/governance/rules"
          className="font-medium text-accent outline-none hover:underline focus-visible:underline"
        >
          Governance
        </Link>
        .
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        <div className="min-w-[640px]">
          <div className="grid grid-cols-[minmax(280px,1fr)_160px_84px_88px] border-b border-border bg-surface text-[11px] font-medium uppercase tracking-wide text-muted">
            <div className="px-4 py-2.5">Rule</div>
            <div className="px-4 py-2.5">Scope</div>
            <div className="px-4 py-2.5">Status</div>
            <div className="px-4 py-2.5 text-right">Updated</div>
          </div>

          {loading ? (
            Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="grid h-[45px] grid-cols-[minmax(280px,1fr)_160px_84px_88px] items-center border-b border-border"
              >
                <div className="px-4"><Skeleton className="h-3 w-64" /></div>
                <div className="px-4"><Skeleton className="h-3 w-20" /></div>
                <div className="px-4"><Skeleton className="h-4 w-14" /></div>
                <div className="flex justify-end px-4"><Skeleton className="h-3 w-8" /></div>
              </div>
            ))
          ) : policies.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-4 py-16 text-center">
              <p className="text-[14px] font-medium text-foreground">No rules yet</p>
              <p className="text-[13px] text-muted">
                Create your first guardrail rule in Governance.
              </p>
              <Link
                href="/console/governance/rules"
                className="mt-1 flex h-8 items-center gap-1.5 rounded-md bg-accent px-3 text-[12px] font-medium text-white outline-none transition-colors duration-150 hover:bg-accent/90 focus-visible:ring-2 focus-visible:ring-accent/50"
              >
                Open Governance <ArrowUpRight size={13} />
              </Link>
            </div>
          ) : (
            policies.map((p) => (
              <div
                key={p.id}
                className={cn(
                  "grid grid-cols-[minmax(280px,1fr)_160px_84px_88px] items-center border-b border-border",
                  !p.enabled && "bg-foreground/[0.015]",
                )}
              >
                <div className="px-4 py-2.5">
                  <RuleSentence rule={p} />
                </div>
                <div className="px-4 py-2.5">
                  <span className="font-mono text-[12px] text-muted">
                    {p.agent_id ?? "all agents"}
                  </span>
                </div>
                <div className="px-4 py-2.5">
                  <StatusDot enabled={p.enabled} />
                </div>
                <div className="px-4 py-2.5 text-right">
                  <span className="font-mono text-[12px] tabular-nums text-muted">
                    {relTime((p as { updated_at?: string }).updated_at ?? null)}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="flex h-9 shrink-0 items-center justify-between border-t border-border bg-surface px-3 text-[12px] text-muted">
        <span className="tabular-nums">
          {active} of {policies.length} active
        </span>
        <span className="font-mono text-[11px] text-foreground/60">public.policies</span>
      </div>
    </div>
  );
}

function StatusDot({ enabled }: { enabled: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] text-foreground">
      <span className={cn("h-1.5 w-1.5 rounded-full", enabled ? "bg-verified" : "bg-muted")} />
      {enabled ? "Active" : "Off"}
    </span>
  );
}

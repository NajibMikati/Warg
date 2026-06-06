"use client";

/*
 * POLICIES — active interception rules for the account, as a dense table. Each
 * rule blocks (or holds) a tool when a numeric input crosses a threshold. Data
 * wiring unchanged: rules are read from GET /api/policies.
 */

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

interface Policy {
  id: string;
  account_id: string;
  action_type: string;
  field: string;
  operator: string;
  threshold: number;
  mode: "block" | "require_approval";
  enabled: boolean;
}

const ACCOUNT = "default";

export default function PoliciesPage() {
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/policies?account_id=${ACCOUNT}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setPolicies(d.policies ?? []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="flex flex-col gap-5">
      <header className="flex items-end justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Policies</h1>
          <p className="text-[13px] text-muted">
            Synchronous interception rules — checked before a tool runs
          </p>
        </div>
        <span className="text-[12px] text-muted">
          {policies.length} rule{policies.length === 1 ? "" : "s"}
        </span>
      </header>

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <table className="w-full border-collapse text-left text-[13px]">
          <thead>
            <tr className="border-b border-border">
              {["Action", "Condition", "Mode", "Enabled", "Account"].map((h) => (
                <th
                  key={h}
                  className="px-4 py-2.5 text-[11px] font-medium uppercase tracking-wider text-muted"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-muted">
                  Loading…
                </td>
              </tr>
            ) : policies.length === 0 ? (
              <tr>
                <td colSpan={5}>
                  <div className="flex flex-col items-center gap-3 px-4 py-14 text-center">
                    <p className="text-[14px] font-medium">No policies yet</p>
                    <p className="text-[13px] text-muted">
                      Create one with a POST to{" "}
                      <code className="font-mono text-foreground">/api/policies</code>.
                    </p>
                  </div>
                </td>
              </tr>
            ) : (
              policies.map((p, i) => (
                <PolicyRow key={p.id} policy={p} index={i} />
              ))
            )}
          </tbody>
        </table>
      </div>

      {policies.length > 0 && (
        <div className="rounded-lg border border-border bg-card p-4">
          <div className="mb-2 text-[11px] font-medium uppercase tracking-wider text-muted">
            Add a rule via API
          </div>
          <pre className="overflow-x-auto rounded-md border border-border bg-background p-3 font-mono text-[11.5px] leading-relaxed">
            {POST_EXAMPLE}
          </pre>
        </div>
      )}
    </div>
  );
}

function PolicyRow({ policy: p, index }: { policy: Policy; index: number }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const r = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(r);
  }, []);
  return (
    <tr
      style={{ transitionDelay: `${Math.min(index, 10) * 35}ms` }}
      className={cn(
        "border-b border-border/60 transition-[opacity,transform] duration-300 ease-out last:border-0 hover:bg-foreground/[0.03] motion-reduce:translate-y-0",
        shown ? "translate-y-0 opacity-100" : "translate-y-1.5 opacity-0",
      )}
    >
      <td className="px-4 py-2.5">
        <span className="inline-flex items-center rounded-md bg-foreground/5 px-1.5 py-0.5 font-mono text-[11px]">
          {p.action_type}
        </span>
      </td>
      <td className="px-4 py-2.5 font-mono text-[12px]">
        {p.field} {p.operator} {p.threshold}
      </td>
      <td className="px-4 py-2.5">
        <span
          className={cn(
            "rounded-full px-2 py-0.5 text-[11px] font-medium",
            p.mode === "block"
              ? "bg-tampered/10 text-tampered"
              : "bg-blocked/10 text-blocked",
          )}
        >
          {p.mode === "block" ? "block" : "require approval"}
        </span>
      </td>
      <td className="px-4 py-2.5">
        <span className="inline-flex items-center gap-1.5 text-[12px] text-muted">
          <span
            className={cn(
              "h-1.5 w-1.5 rounded-full",
              p.enabled ? "bg-verified" : "bg-pending",
            )}
          />
          {p.enabled ? "enabled" : "disabled"}
        </span>
      </td>
      <td className="px-4 py-2.5 font-mono text-[12px] text-muted">{p.account_id}</td>
    </tr>
  );
}

const POST_EXAMPLE = `curl -X POST $ACCOUNTABILITY_API_URL/../policies \\
  -H 'authorization: Bearer $INGEST_SECRET' \\
  -H 'content-type: application/json' \\
  -d '{"action_type":"issue_refund","field":"amount_usd",
       "operator":">","threshold":4000,"mode":"block"}'`;

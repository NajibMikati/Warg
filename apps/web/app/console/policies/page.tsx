"use client";

/*
 * POLICIES — the second "table" in the Table Editor shell: active interception
 * rules, rendered in the same dense grid (row-number gutter, grid lines, type
 * tags, footer). Data wiring unchanged: GET /api/policies.
 */

import { useEffect, useState } from "react";
import { ListFilter, RefreshCw } from "lucide-react";
import { CollapseButton } from "@/components/sidebar-state";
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
const GRID =
  "grid grid-cols-[48px_160px_180px_minmax(140px,1fr)_150px_130px_140px]";
const COLUMNS: { key: keyof Policy | "condition"; type: string }[] = [
  { key: "action_type", type: "text" },
  { key: "condition", type: "text" },
  { key: "mode", type: "text" },
  { key: "enabled", type: "bool" },
  { key: "account_id", type: "text" },
];

export default function PoliciesPage() {
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    fetch(`/api/policies?account_id=${ACCOUNT}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setPolicies(d.policies ?? []))
      .catch(() => {})
      .finally(() => setLoading(false));
  };
  useEffect(load, []);

  const cell = (p: Policy, key: string) => {
    switch (key) {
      case "action_type":
        return <span className="truncate font-mono text-[12px]">{p.action_type}</span>;
      case "condition":
        return (
          <span className="truncate font-mono text-[12px] text-muted">
            {p.field} {p.operator} {p.threshold}
          </span>
        );
      case "mode":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-1.5 py-0.5 text-[11px] font-medium text-muted">
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                p.mode === "block" ? "bg-tampered" : "bg-blocked",
              )}
            />
            {p.mode === "block" ? "block" : "require approval"}
          </span>
        );
      case "enabled":
        return (
          <span className="inline-flex items-center gap-1.5 text-[12px] text-muted">
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                p.enabled ? "bg-verified" : "bg-pending",
              )}
            />
            {String(p.enabled)}
          </span>
        );
      case "account_id":
        return <span className="truncate font-mono text-[12px] text-muted">{p.account_id}</span>;
      default:
        return null;
    }
  };

  return (
    <div className="flex h-full flex-col">
      {/* Toolbar */}
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border bg-surface px-2">
        <CollapseButton />
        <span className="h-4 w-px bg-border" />
        <span className="flex h-[26px] items-center gap-1.5 rounded-md border border-border bg-card px-2 text-[12px] text-muted">
          <ListFilter className="h-3.5 w-3.5" strokeWidth={2} /> Filter
        </span>
        <button
          onClick={load}
          aria-label="Refresh"
          className="ml-auto grid h-[26px] w-[26px] place-items-center rounded-md border border-border bg-card text-muted outline-none transition-colors hover:border-border-strong hover:text-foreground active:scale-[0.97] motion-reduce:active:scale-100"
        >
          <RefreshCw className="h-3.5 w-3.5" strokeWidth={2} />
        </button>
      </div>

      {/* Grid */}
      <div className="min-h-0 flex-1 overflow-auto">
        <div className="min-w-[820px]">
          <div className={cn(GRID, "h-9 bg-surface")}>
            <div className="border-b border-r border-border" />
            {COLUMNS.map((c) => (
              <div
                key={String(c.key)}
                className="flex items-center gap-1.5 border-b border-r border-border px-3 last:border-r-0"
              >
                <span className="truncate font-mono text-[12px] font-medium text-foreground">
                  {c.key}
                </span>
                <span className="truncate text-[11px] lowercase text-muted">{c.type}</span>
              </div>
            ))}
          </div>

          {loading ? (
            <div className="px-4 py-10 text-center text-[13px] text-muted">Loading…</div>
          ) : policies.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-4 py-16 text-center">
              <p className="text-[14px] font-medium">No policies yet</p>
              <p className="text-[13px] text-muted">
                Create one with a POST to{" "}
                <code className="font-mono text-foreground">/api/policies</code>.
              </p>
            </div>
          ) : (
            policies.map((p, i) => (
              <div
                key={p.id}
                className={cn(
                  GRID,
                  "h-10 transition-colors duration-100 [@media(hover:hover)and(pointer:fine)]:hover:bg-foreground/[0.03]",
                )}
              >
                <div className="flex items-center justify-center border-b border-r border-border text-[11px] tabular-nums text-muted">
                  {i + 1}
                </div>
                {COLUMNS.map((c) => (
                  <div
                    key={String(c.key)}
                    className="flex items-center overflow-hidden border-b border-r border-border px-3 last:border-r-0"
                  >
                    {cell(p, String(c.key))}
                  </div>
                ))}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Footer */}
      <div className="flex h-9 shrink-0 items-center justify-between border-t border-border bg-surface px-3 text-[12px] text-muted">
        <span className="tabular-nums">
          {policies.length} record{policies.length === 1 ? "" : "s"}
        </span>
        <span className="font-mono text-[11px]">public.policies</span>
      </div>
    </div>
  );
}

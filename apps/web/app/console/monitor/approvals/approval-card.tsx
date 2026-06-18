"use client";

/*
 * Approval card + decided row — the human-in-the-loop queue items. Extracted so
 * the console Approvals page and the marketing product page render the SAME
 * card. Behavior arrives via callbacks; the marketing surface passes a no-op
 * decide handler inside a non-interactive frame.
 */

import { Check, X } from "@phosphor-icons/react";
import { fmtTime } from "@/lib/event-format";

export interface Approval {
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

export interface Decided {
  item: Approval;
  decision: "approved" | "denied";
  grant: { status: "armed" | "consumed" | "expired"; expires_at: string } | null;
  via?: string;
}

export function ApprovalCard({
  item,
  busy,
  onDecide,
  decided,
}: {
  item: Approval;
  busy: boolean;
  onDecide: (decision: "approve" | "deny") => void;
  /** When set, the action buttons are replaced by the resolved decision in
   *  place — the card keeps its size and context instead of collapsing. */
  decided?: Decided;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-md bg-foreground/5 px-1.5 py-0.5 font-mono text-[11.5px]">
              {item.action_type}
            </span>
            <span className="font-mono text-[12px] text-muted">{item.agent_id}</span>
          </div>
          <div className="mt-1 font-mono text-[11.5px] text-muted">{fmtTime(item.timestamp)}</div>
        </div>
        {decided ? (
          <div className="flex h-8 shrink-0 items-center">
            <DecisionPill d={decided} />
          </div>
        ) : (
          <div className="flex shrink-0 gap-2">
            <button
              onClick={() => onDecide("deny")}
              disabled={busy}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-3 text-[13px] font-medium text-muted outline-none transition-colors duration-150 hover:border-tampered/40 hover:bg-tampered/10 hover:text-tampered focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50"
            >
              <X size={16} weight="bold" /> Deny
            </button>
            <button
              onClick={() => onDecide("approve")}
              disabled={busy}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-verified px-3 text-[13px] font-medium text-white outline-none transition-colors duration-150 hover:bg-verified/90 focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50"
            >
              <Check size={16} weight="bold" /> Approve
            </button>
          </div>
        )}
      </div>

      {/* Matched rule */}
      <div className="mt-3 flex flex-wrap items-center gap-2 rounded-md border border-blocked/30 bg-blocked/[0.08] px-2.5 py-2">
        <span className="text-[11px] font-medium uppercase tracking-wide text-blocked">Matched rule</span>
        <code className="font-mono text-[12px] text-foreground">
          {item.rule.field} {item.rule.operator} {item.rule.threshold}
        </code>
        {item.rule.observed !== undefined && (
          <span className="text-[12px] text-muted">observed {item.rule.observed}</span>
        )}
      </div>

      {item.reasoning && <p className="mt-3 text-[13px] leading-relaxed">{item.reasoning}</p>}

      <div className="mt-3">
        <div className="mb-1 text-[11px] font-medium uppercase tracking-wide text-muted">Inputs</div>
        <pre className="overflow-x-auto rounded-md border border-border bg-background p-2.5 font-mono text-[11.5px] leading-relaxed">
          {JSON.stringify(item.inputs, null, 2)}
        </pre>
      </div>
    </div>
  );
}

/** Compact relative age: "just now" / "5m" / "3h" / "2 days". */
export function ageSince(ms: number): string {
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.round(h / 24);
  return `${d} day${d === 1 ? "" : "s"}`;
}

/** Grant-state caption shared by the decided row and the in-place pill. */
function grantCaption(d: Decided): string {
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
  return `${grantText}${d.via === "slack" ? " · via Slack" : ""}`;
}

/* The resolved decision, rendered in place of the action buttons. */
function DecisionPill({ d }: { d: Decided }) {
  return (
    <span className="inline-flex items-center gap-2">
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
      <span className="font-mono text-[11px] text-faint">{grantCaption(d)}</span>
    </span>
  );
}

/* One just-decided row: decision plus the retry-grant state. */
export function DecidedRow({ d }: { d: Decided }) {
  const grantText = grantCaption(d);
  const viaText = "";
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

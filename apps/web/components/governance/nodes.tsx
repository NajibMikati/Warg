"use client";

/*
 * Governance Canvas node components. Clean cards — white surface, 1px hairline,
 * 10px radius, small Phosphor icon + label, ~180px wide. No gradients, glow or
 * shadows. Outcome color lives on a small dot + label, never the whole card.
 */

import { Handle, Position, type NodeProps } from "@xyflow/react";
import {
  Lightning,
  Funnel,
  CheckCircle,
  Prohibit,
  Hourglass,
  Bell,
  Note,
  type Icon as PhosphorIcon,
} from "@phosphor-icons/react";
import type { Outcome, PolicyOperator } from "@/lib/governance-compile";
import { cn } from "@/lib/utils";

export const OUTCOME_META: Record<
  Outcome,
  { label: string; tone: string; dot: string; icon: PhosphorIcon; enforced: boolean }
> = {
  allow: { label: "Allow", tone: "text-verified", dot: "bg-verified", icon: CheckCircle, enforced: true },
  block: { label: "Block", tone: "text-blocked", dot: "bg-blocked", icon: Prohibit, enforced: true },
  require_approval: {
    label: "Require approval",
    tone: "text-pending",
    dot: "bg-pending",
    icon: Hourglass,
    enforced: true,
  },
  alert: { label: "Alert", tone: "text-accent", dot: "bg-accent", icon: Bell, enforced: false },
  log: { label: "Log", tone: "text-muted", dot: "bg-muted", icon: Note, enforced: false },
};

const HANDLE =
  "!h-2 !w-2 !rounded-full !border !border-card !bg-border-strong transition-colors";

const CARD_BASE =
  "w-[168px] rounded-[10px] border bg-card px-2.5 py-2 text-foreground transition-colors";

/* ── Trigger ─────────────────────────────────────────────────────────────── */
export function TriggerNode({ data, selected }: NodeProps) {
  const d = data as { agentId?: string; actionType?: string };
  const scope = [d.actionType && `action: ${d.actionType}`, d.agentId && `agent: ${d.agentId}`]
    .filter(Boolean)
    .join(" · ");
  return (
    <div
      className={cn(
        CARD_BASE,
        "relative rounded-l-[20px] pl-4",
        selected ? "border-accent" : "border-border",
      )}
    >
      <span className="absolute inset-y-2 left-1.5 w-[3px] rounded-full bg-border-strong" />
      <div className="flex items-center gap-1.5">
        <Lightning size={13} weight="fill" className="text-muted" />
        <span className="text-[10px] font-semibold uppercase tracking-wider text-faint">
          Trigger
        </span>
      </div>
      <div className="mt-1 text-[12px] font-medium leading-tight">Incoming agent action</div>
      <div className="mt-0.5 truncate font-mono text-[10.5px] text-muted">
        {scope || "any action · any agent"}
      </div>
      <Handle type="source" position={Position.Bottom} className={HANDLE} />
    </div>
  );
}

/* ── Condition ───────────────────────────────────────────────────────────── */
export function ConditionNode({ data, selected }: NodeProps) {
  const d = data as { field?: string; operator?: PolicyOperator; value?: number };
  const value = Number.isFinite(d.value) ? d.value : 0;
  return (
    <div className={cn(CARD_BASE, "relative pb-5", selected ? "border-accent" : "border-border")}>
      <Handle type="target" position={Position.Top} className={HANDLE} />
      <div className="flex items-center gap-1.5">
        <Funnel size={13} weight={selected ? "fill" : "regular"} className="text-accent" />
        <span className="text-[10px] font-semibold uppercase tracking-wider text-faint">
          Condition
        </span>
      </div>
      <div className="mt-1 font-mono text-[12px] font-medium leading-tight text-foreground">
        {d.field || "field"} <span className="text-muted">{d.operator || ">="}</span>{" "}
        <span className="tabular-nums">{value}</span>
      </div>

      {/* Two labelled outputs: match (left) / no-match (right). */}
      <div className="pointer-events-none absolute -bottom-px left-0 right-0 flex justify-between px-3 text-[9px] font-medium uppercase tracking-wide">
        <span className="text-verified">match</span>
        <span className="text-muted">no&#8209;match</span>
      </div>
      <Handle
        id="match"
        type="source"
        position={Position.Bottom}
        style={{ left: "26%" }}
        className={cn(HANDLE, "!bg-verified")}
      />
      <Handle
        id="nomatch"
        type="source"
        position={Position.Bottom}
        style={{ left: "74%" }}
        className={cn(HANDLE, "!bg-muted")}
      />
    </div>
  );
}

/* ── Outcome (terminal) ──────────────────────────────────────────────────── */
export function OutcomeNode({ data, selected }: NodeProps) {
  const d = data as { outcome?: Outcome };
  const meta = OUTCOME_META[d.outcome ?? "allow"];
  const Icon = meta.icon;
  return (
    <div className={cn(CARD_BASE, "relative", selected ? "border-accent" : "border-border")}>
      <Handle type="target" position={Position.Top} className={HANDLE} />
      <div className="flex items-center gap-1.5">
        <Icon size={13} className={meta.tone} weight="regular" />
        <span className="text-[10px] font-semibold uppercase tracking-wider text-faint">
          Outcome
        </span>
      </div>
      <div className="mt-1 flex items-center gap-1.5">
        <span className={cn("h-2 w-2 shrink-0 rounded-full", meta.dot)} />
        <span className={cn("text-[12px] font-semibold leading-tight", meta.tone)}>
          {meta.label}
        </span>
      </div>
      {!meta.enforced && (
        <div className="mt-0.5 text-[10px] text-faint">observational — records, doesn’t block</div>
      )}
    </div>
  );
}

export const nodeTypes = {
  trigger: TriggerNode,
  condition: ConditionNode,
  outcome: OutcomeNode,
};

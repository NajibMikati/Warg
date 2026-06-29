"use client";

/*
 * RULES rail. The detail panel that opens when a rule is selected, the same
 * third tier as the Runs / Reversals / Checkpoints rails. The list row stays a
 * clean selectable sentence; everything heavier (the conditions, the scope, the
 * enforcement trend, and the actions) lives here in the locked 280px rail.
 *
 * Idle (nothing selected): a quiet rules summary (count, active, fired this week)
 * plus "Select a rule to inspect it."
 */

import { CopySimple, PencilSimple, Trash } from "@phosphor-icons/react";
import { Toggle } from "@/components/console/toggle";
import { cn } from "@/lib/utils";
import { OutcomeBadge, relTime, ruleConditions, type GuardRule } from "./shared";
import { Sparkline, type RuleStats } from "./rule-row";

export interface RulesSummary {
  total: number;
  active: number;
  firedThisWeek: number;
}

/* The selected-rule detail panel. */
export function RuleRail({
  rule,
  index,
  stats,
  busy,
  onToggle,
  onEdit,
  onDuplicate,
  onDelete,
}: {
  rule: GuardRule;
  index: number;
  stats?: RuleStats;
  busy: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const conds = ruleConditions(rule);
  const anyAction = rule.action_type === "*";
  const week = stats?.week ?? 0;

  return (
    <RailFrame title="Rule">
      {/* Header: the verdict leads, the enabled toggle sits opposite it. */}
      <div className="flex flex-col gap-2.5 px-4 py-3.5">
        {rule.label && (
          <span className="text-[11px] font-medium text-faint">{rule.label}</span>
        )}
        <div className="flex items-center justify-between gap-3">
          <OutcomeBadge outcome={rule.outcome} />
          <Toggle
            checked={rule.enabled}
            disabled={busy}
            onChange={onToggle}
            ariaLabel={rule.enabled ? "Disable rule" : "Enable rule"}
          />
        </div>
        <span className={cn("text-[12px]", rule.enabled ? "text-secondary" : "text-faint")}>
          {rule.enabled ? "Active" : "Disabled"}
        </span>
      </div>

      {/* The rule, spelled out: the conditions, then the action it judges. */}
      <div className="border-t border-border px-4 py-3.5">
        <div className="mb-1.5 text-[12px] text-muted">When</div>
        <div className="flex flex-col gap-1">
          {conds.length > 0 ? (
            conds.map((c, i) => (
              <span
                key={i}
                className="font-mono text-[12.5px] text-foreground [overflow-wrap:anywhere]"
              >
                {c}
              </span>
            ))
          ) : (
            <span className="text-[12.5px] text-muted">any matching call</span>
          )}
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[12px] text-muted">
          <span>On</span>
          {anyAction ? (
            <span>any action</span>
          ) : (
            <span className="font-mono text-foreground [overflow-wrap:anywhere]">
              {rule.action_type}
            </span>
          )}
        </div>
      </div>

      {/* Quiet facts. */}
      <dl className="flex flex-col gap-2.5 border-t border-border px-4 py-3.5">
        <Fact
          label="Scope"
          value={rule.agent_id ?? "All agents"}
          valueClassName={rule.agent_id ? "font-mono text-[12px]" : undefined}
        />
        <Fact label="Priority" value={`#${index + 1}`} />
        <Fact label="This week" value={`${week}`} />
        <Fact label="Total fired" value={`${stats?.total ?? 0}`} />
        <Fact
          label="Last fired"
          value={stats?.last_fired ? `${relTime(stats.last_fired)} ago` : "never"}
          valueClassName={stats?.last_fired ? undefined : "text-faint"}
        />
      </dl>

      {/* Enforcement trend. The sparkline belongs here in the detail, never on
          every list row. */}
      {week > 0 && (
        <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-3.5">
          <span className="text-[12px] text-muted">Last 7 days</span>
          <Sparkline data={stats?.spark ?? []} />
        </div>
      )}

      {/* Actions, co-located with the thing they act on. */}
      <div className="mt-auto flex flex-col gap-2 border-t border-border px-4 py-3.5">
        <RailButton onClick={onEdit}>
          <PencilSimple size={14} /> Edit rule
        </RailButton>
        <div className="flex gap-2">
          <RailButton onClick={onDuplicate} className="flex-1">
            <CopySimple size={14} /> Duplicate
          </RailButton>
          <RailButton onClick={onDelete} tone="danger" className="flex-1">
            <Trash size={14} /> Delete
          </RailButton>
        </div>
      </div>
    </RailFrame>
  );
}

/* The idle rules summary. */
export function RulesIdleRail({ summary }: { summary: RulesSummary }) {
  return (
    <RailFrame title="Rules">
      <div className="flex flex-col gap-6 p-4">
        <p className="text-[13px] text-secondary">
          {summary.total === 0
            ? "No rules yet."
            : `${summary.total} rule${summary.total === 1 ? "" : "s"} judging your agents.`}
        </p>

        <dl className="flex flex-col gap-2.5">
          <Fact label="Rules" value={`${summary.total}`} />
          <Fact label="Active" value={`${summary.active}`} />
          <Fact label="Disabled" value={`${summary.total - summary.active}`} valueClassName="text-faint" />
          <Fact label="Fired this week" value={`${summary.firedThisWeek}`} />
        </dl>

        <p className="text-[12px] leading-relaxed text-muted">Select a rule to inspect it.</p>
      </div>
    </RailFrame>
  );
}

/* Shared rail chrome (mirrors the Reversals / Checkpoints rails). */

function RailFrame({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-full flex-col">
      <div className="flex h-12 shrink-0 items-center border-b border-border px-4 text-[13px] font-medium">
        {title}
      </div>
      {children}
    </div>
  );
}

function Fact({
  label,
  value,
  valueClassName,
}: {
  label: string;
  value: string;
  valueClassName?: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="shrink-0 text-[12.5px] text-muted">{label}</dt>
      <dd className={cn("min-w-0 truncate text-[13px] text-foreground", valueClassName)}>{value}</dd>
    </div>
  );
}

function RailButton({
  onClick,
  children,
  tone,
  className,
}: {
  onClick: () => void;
  children: React.ReactNode;
  tone?: "danger";
  className?: string;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "inline-flex h-8 items-center justify-center gap-1.5 rounded-md border px-2.5 text-[12.5px] font-medium outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-accent/50",
        tone === "danger"
          ? "border-tampered/30 bg-tampered/[0.06] text-tampered hover:bg-tampered/10"
          : "border-border bg-card text-foreground hover:border-border-strong hover:bg-foreground/[0.04]",
        className,
      )}
    >
      {children}
    </button>
  );
}

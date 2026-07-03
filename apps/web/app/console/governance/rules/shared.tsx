"use client";

/*
 * Shared guardrail-rule primitives: the plain-language sentence renderer and
 * the outcome badge, reused by the Rules list, the rule builder drawer and the
 * Activity log. A rule reads as ONE legible sentence + a colored verdict, the
 * Stripe-Radar mental model: warg JUDGES actions, it does not orchestrate them.
 */

import Link from "next/link";
import { cn } from "@/lib/utils";
import { PillLabel } from "@/components/console/pill";

export type Operator = ">" | ">=" | "<" | "<=" | "==" | "!=";
export type Outcome = "block" | "require_approval" | "alert" | "log" | "allow";

export interface Condition {
  field: string;
  operator: Operator;
  threshold: number;
  /** String comparand for the reserved `reversibility_class` field. */
  value?: string;
}

/** Reserved condition field: matches the action's reversibility class (string). */
export const REVERSIBILITY_CLASS_FIELD = "reversibility_class";

/** Reserved condition field: matches the action's intent-drift score (0..1). */
export const INTENT_DRIFT_FIELD = "intent_drift";

export interface GuardRule {
  id: string;
  account_id: string;
  action_type: string;
  field: string;
  operator: Operator;
  threshold: number;
  outcome: Outcome;
  enabled: boolean;
  agent_id: string | null;
  all?: Condition[];
  priority: number;
  label: string | null;
  /** String comparand for a reserved-field primary condition. */
  value?: string;
  /** Per-rule failure mode: "closed" blocks if this rule's eval throws. */
  on_error?: "open" | "closed";
}

/** Pretty math glyphs for the operators (the "fonts for numbers" detail). */
export const OP_GLYPH: Record<Operator, string> = {
  ">": ">",
  ">=": "≥",
  "<": "<",
  "<=": "≤",
  "==": "=",
  "!=": "≠",
};

export const OUTCOME_META: Record<
  Outcome,
  { label: string; dot: string; text: string; ring: string }
> = {
  block: { label: "Block", dot: "bg-tampered", text: "text-tampered", ring: "border-tampered/30 bg-tampered/10" },
  // Amber dot (not grey): keeps it distinct from the grey "Log" dot now that the
  // badge is an unfilled PillLabel and the fill no longer carries the color.
  require_approval: { label: "Require approval", dot: "bg-blocked", text: "text-blocked", ring: "border-blocked/30 bg-blocked/10" },
  alert: { label: "Alert", dot: "bg-accent", text: "text-accent", ring: "border-accent/30 bg-accent/10" },
  allow: { label: "Allow", dot: "bg-verified", text: "text-verified", ring: "border-verified/30 bg-verified/10" },
  log: { label: "Log", dot: "bg-muted", text: "text-muted", ring: "border-border bg-foreground/[0.05]" },
};

export const OUTCOME_ORDER: Outcome[] = ["block", "require_approval", "alert", "log", "allow"];

/* Toolbar view tabs for the merged Rules surface: Rules (author the guardrails)
 * and Activity (prove they fire). One sidebar destination, two views — the same
 * quiet text-tab grammar as the rail items: active reads foreground on a soft
 * wash, inactive reads muted. Links, not state, so each view keeps its own URL
 * (?rule= / ?firing= selection survives refresh and sharing). */
export function GovTabs({ active }: { active: "rules" | "activity" }) {
  const tab = (href: string, key: "rules" | "activity", label: string) => (
    <Link
      href={href}
      aria-current={active === key ? "page" : undefined}
      className={cn(
        "flex h-7 items-center rounded-md px-2 text-[13px] outline-none transition-colors duration-100",
        active === key
          ? "bg-foreground/[0.05] font-medium text-foreground"
          : "text-muted hover:bg-foreground/[0.04] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50",
      )}
    >
      {label}
    </Link>
  );
  return (
    <div className="flex items-center gap-0.5">
      {tab("/console/governance/rules", "rules", "Rules")}
      {tab("/console/governance/rules/activity", "activity", "Activity")}
    </div>
  );
}

/* The verdict as a quiet display chip: a status DOT + neutral text, no filled
 * background (the system's PillLabel grammar, which "REPLACES filled-background
 * status pills"). The dot color carries the outcome; the text stays neutral. */
export function OutcomeBadge({ outcome, className }: { outcome: Outcome; className?: string }) {
  const m = OUTCOME_META[outcome];
  return <PillLabel label={m.label} dotClassName={m.dot} className={cn("shrink-0", className)} />;
}

function Mono({ children }: { children: React.ReactNode }) {
  return (
    <code className="rounded bg-foreground/[0.06] px-1 py-px font-mono text-[12px] text-foreground">
      {children}
    </code>
  );
}

function condText(c: { field: string; operator: Operator; threshold: number; value?: string }): string {
  // Reserved class condition reads as plain English: "class is irreversible".
  if (c.field === REVERSIBILITY_CLASS_FIELD) {
    return `class ${c.operator === "!=" ? "is not" : "is"} ${c.value ?? "?"}`;
  }
  // Reserved drift condition reads as "intent drift > 0.7".
  if (c.field === INTENT_DRIFT_FIELD) {
    return `intent drift ${OP_GLYPH[c.operator]} ${c.threshold}`;
  }
  return `${c.field} ${OP_GLYPH[c.operator]} ${c.threshold}`;
}

/** All conditions of a rule (primary + ANDed), skipping the empty primary. */
export function ruleConditions(rule: {
  field: string;
  operator: Operator;
  threshold: number;
  value?: string;
  all?: Condition[];
}): string[] {
  const out: string[] = [];
  if (rule.field && rule.field.length > 0) out.push(condText(rule));
  for (const c of rule.all ?? []) out.push(condText(c));
  return out;
}

/**
 * Render the rule as a readable sentence: condition(s) + action + verdict.
 * "When amount_usd ≥ 1000 on issue_refund → Require approval"
 * "When agent finance-agent runs delete_record → Block"
 * "When send_email is called → Alert"
 */
export function RuleSentence({
  rule,
  withOutcome = true,
}: {
  rule: GuardRule;
  withOutcome?: boolean;
}) {
  const conds = ruleConditions(rule);
  const agent = rule.agent_id;
  const anyAction = rule.action_type === "*";
  return (
    <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] leading-relaxed text-foreground">
      <span className="text-muted">When</span>
      {agent && (
        <>
          <span className="text-muted">agent</span>
          <Mono>{agent}</Mono>
        </>
      )}
      {conds.length > 0 ? (
        <>
          {conds.map((c, i) => (
            <span key={i} className="flex items-center gap-1.5">
              {i > 0 && <span className="text-muted">and</span>}
              <Mono>{c}</Mono>
            </span>
          ))}
          {anyAction ? (
            <span className="text-muted">on any action</span>
          ) : (
            <>
              <span className="text-muted">on</span>
              <Mono>{rule.action_type}</Mono>
            </>
          )}
        </>
      ) : (
        <>
          {agent ? <span className="text-muted">runs</span> : null}
          <Mono>{rule.action_type}</Mono>
          {!agent && <span className="text-muted">is called</span>}
        </>
      )}
      {withOutcome && (
        <>
          <span className="text-faint">→</span>
          <OutcomeBadge outcome={rule.outcome} />
        </>
      )}
    </span>
  );
}

/** Compact relative time ("3m", "2h", "4d", "never"). */
export function relTime(ts: string | null): string {
  if (!ts) return "never";
  const d = new Date(ts).getTime();
  if (Number.isNaN(d)) return "never";
  const s = Math.max(0, Math.floor((Date.now() - d) / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

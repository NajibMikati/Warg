"use client";

/*
 * Approvals queue pieces — shared so the console Approvals page and the
 * marketing product showcase render the SAME decision card.
 *
 *   • ApprovalRow   — one compact, scannable triage row (age · agent · action ·
 *     trigger value · rule · trust). Console-only, but lives here next to the card.
 *   • ApprovalCard  — the "decide with context" surface: matched rule, blast
 *     radius (readable key/value; raw JSON behind a disclosure), reversibility /
 *     irreversibility callout, agent trust, reasoning, and the Approve/Deny
 *     actions. Reused non-interactively by the marketing showcase.
 *   • DecidedRow    — a resolved decision with its one-shot retry-grant state.
 *
 * Behavior arrives via callbacks; the marketing surface passes a no-op decide
 * handler and omits the optional enrichment (trust / reversibility degrade away).
 */

import { Fragment } from "react";
import { ArrowUUpLeft, Check, Warning, X } from "@phosphor-icons/react";
import { fmtTime } from "@/lib/event-format";
import { cn } from "@/lib/utils";

type ReversibilityClass =
  | "idempotent"
  | "reversible"
  | "compensable"
  | "pivot"
  | "irreversible";

export interface Reversibility {
  classification: ReversibilityClass;
  inverse_action: string | null;
  inverse_preview: string | null;
  note: string | null;
}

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
  /** Read-only enrichment from /api/approvals (cost of being wrong). Optional so
   *  the marketing showcase can render without it. */
  reversibility?: Reversibility;
}

/** Agent trust context, joined client-side from /api/governance/trust. */
export interface TrustContext {
  tier: string;
  tampered: number;
  checked?: number;
  suspended?: boolean;
}

export interface Decided {
  item: Approval;
  decision: "approved" | "denied";
  grant: { status: "armed" | "consumed" | "expired"; expires_at: string } | null;
  via?: string;
}

/* ── shared derivations (row + card) ─────────────────────────────────────── */

const TRIGGER_KEYS = ["amount_usd", "amount", "total", "value", "recipients", "quantity", "count"];
const MONEY = /usd|amount|total|price|value|spend|cost/i;

/** The one number that tripped the rule: the observed value, else a salient
 *  numeric input. Returns the field it came from for formatting + labelling. */
export function triggerValue(item: Approval): { field: string; value: number } | null {
  if (typeof item.rule.observed === "number") {
    return { field: item.rule.field ?? "value", value: item.rule.observed };
  }
  for (const k of TRIGGER_KEYS) {
    const raw = item.inputs?.[k];
    const n = typeof raw === "number" ? raw : typeof raw === "string" ? Number(raw) : NaN;
    if (Number.isFinite(n)) return { field: k, value: n };
  }
  return null;
}

export function fmtTrigger(t: { field: string; value: number }): string {
  if (MONEY.test(t.field)) {
    return t.value.toLocaleString("en-US", { style: "currency", currency: "USD" });
  }
  return t.value.toLocaleString("en-US");
}

/** "amount_usd > 50" — the matched rule as a compact machine string. */
export function ruleSummary(item: Approval): string | null {
  const r = item.rule;
  if (!r.field || !r.operator) return null;
  return `${r.field} ${r.operator}${r.threshold !== undefined ? ` ${r.threshold}` : ""}`;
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

/* ── instance row ────────────────────────────────────────────────────────────
 * A tiny, dense, single-line row: ONLY what varies between siblings in a group —
 * the trigger figure + age. The repeated globals (agent, action, rule, trust)
 * live once in the group header, never per row ("say global facts once"). Linear
 * issue-list density: thin rows on the page, hairline-separated, wash + left edge
 * on select. No card, no boxed cell. */

export function ApprovalRow({
  item,
  count,
  selected,
  onSelect,
}: {
  item: Approval;
  count?: number;
  selected: boolean;
  onSelect: () => void;
}) {
  const trig = triggerValue(item);
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={selected}
      className={cn(
        "flex w-full items-center justify-between gap-3 border-l-2 py-2 pl-2.5 pr-3 text-left outline-none transition-colors duration-100 ease-out",
        selected
          ? "border-l-accent bg-accent/[0.06]"
          : "border-l-transparent hover:bg-foreground/[0.04] focus-visible:bg-foreground/[0.05]",
      )}
    >
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="font-mono text-[13px] tabular-nums text-foreground">
          {trig ? fmtTrigger(trig) : (item.tool_name ?? item.action_type)}
        </span>
        {count && count > 1 && (
          <span className="shrink-0 rounded-full border border-border px-1 text-[10px] tabular-nums text-muted">
            ×{count}
          </span>
        )}
      </span>
      <span className="shrink-0 font-mono text-[12px] tabular-nums text-faint">
        {ageSince(new Date(item.timestamp).getTime())}
      </span>
    </button>
  );
}

export function TrustChip({ trust, className }: { trust: TrustContext; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px]",
        trust.suspended
          ? "border-tampered/40 text-tampered"
          : trust.tampered > 0
            ? "border-border text-tampered"
            : "border-border text-muted",
        className,
      )}
    >
      {trust.tier}
      {trust.tampered > 0 && <span className="tabular-nums">· {trust.tampered} tampered</span>}
    </span>
  );
}

/* ── decide-with-context card ────────────────────────────────────────────── */

export function ApprovalCard({
  item,
  busy,
  onDecide,
  decided,
  trust,
  groupCount,
}: {
  item: Approval;
  busy: boolean;
  onDecide: (decision: "approve" | "deny") => void;
  /** When set, the action buttons are replaced by the resolved decision in
   *  place — the card keeps its size and context instead of collapsing. */
  decided?: Decided;
  /** Agent trust context (optional; omitted by the marketing showcase). */
  trust?: TrustContext;
  /** When >1, this decision applies to a group of identical held actions. */
  groupCount?: number;
}) {
  const n = groupCount && groupCount > 1 ? groupCount : 1;
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-md bg-foreground/5 px-1.5 py-0.5 font-mono text-[11.5px]">
              {item.tool_name ?? item.action_type}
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
              <X size={16} weight="bold" /> Deny{n > 1 ? ` ${n}` : ""}
            </button>
            <button
              onClick={() => onDecide("approve")}
              disabled={busy}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-accent px-3 text-[13px] font-medium text-white outline-none transition-colors duration-150 hover:bg-accent-hover focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50"
            >
              <Check size={16} weight="bold" /> Approve{n > 1 ? ` ${n}` : ""}
            </button>
          </div>
        )}
      </div>

      {n > 1 && !decided && (
        <p className="mt-3 text-[12px] text-muted">
          One decision applies to <span className="font-medium text-foreground">{n} identical</span>{" "}
          held actions from this agent.
        </p>
      )}

      {/* Matched rule — plain consequence leads; the machine condition supports. */}
      <Section label="Why it stopped">
        <p className="text-[13px] leading-relaxed text-foreground">{ruleLead(item)}</p>
        {ruleSupport(item) && (
          <p className="mt-0.5 font-mono text-[11.5px] tabular-nums text-muted">{ruleSupport(item)}</p>
        )}
      </Section>

      {/* Blast radius — what executes if approved, in plain language first. */}
      <Section label="If approved">
        <p className="text-[13px] leading-relaxed text-foreground">{blastLead(item)}</p>
        <div className="mt-2 rounded-md border border-border bg-background p-2.5">
          <InputsSummary inputs={item.inputs} />
          <details className="group mt-2">
            <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-[11px] text-muted outline-none hover:text-foreground">
              <span className="transition-transform group-open:rotate-90">›</span> view raw
            </summary>
            <pre className="mt-1.5 overflow-x-auto rounded-md border border-border bg-card p-2.5 font-mono text-[11px] leading-relaxed">
              {JSON.stringify(item.inputs, null, 2)}
            </pre>
          </details>
        </div>
        <p className="mt-1 text-[11px] text-faint">
          Executes once if the agent retries the same call within the grant window.
        </p>
      </Section>

      {/* Reversibility — the cost of being wrong, branched on consequence. */}
      {item.reversibility && <ReversibilityCallout r={item.reversibility} />}

      {/* Agent trust context — plain sentence. */}
      {trust && (
        <Section label="Agent trust">
          <p className="text-[13px] leading-relaxed text-foreground">{trustLead(trust)}</p>
        </Section>
      )}

      {item.reasoning && (
        <Section label="Reasoning">
          <p className="text-[13px] leading-relaxed text-foreground">{item.reasoning}</p>
        </Section>
      )}
    </div>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mt-3">
      <div className="mb-1 text-[11px] font-medium text-muted">{label}</div>
      {children}
    </div>
  );
}

function InputsSummary({ inputs }: { inputs: Record<string, unknown> }) {
  const entries = Object.entries(inputs ?? {}).filter(([k]) => k !== "account_id");
  if (entries.length === 0) return <p className="mt-1.5 text-[12px] text-muted">No inputs.</p>;
  return (
    <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
      {entries.map(([k, v]) => (
        <Fragment key={k}>
          <dt className="font-mono text-[11.5px] text-muted">{k}</dt>
          <dd className="truncate font-mono text-[11.5px] tabular-nums text-foreground">{fmtValue(v)}</dd>
        </Fragment>
      ))}
    </dl>
  );
}

function fmtValue(v: unknown): string {
  if (v === null || v === undefined) return "—";
  if (typeof v === "object") return Array.isArray(v) ? `[${v.length} items]` : JSON.stringify(v);
  return String(v);
}

/* ── plain-language decision copy (dual register: Inter leads, mono supports) ──
 * Decision moments use no taxonomy vocabulary (no Compensable/Pivot/Idempotent)
 * and no cross-links: each line is self-contained consequence in plain English. */

/** Matched rule, plain: the observed figure measured against the human's limit. */
function ruleLead(item: Approval): string {
  const r = item.rule;
  const obs = typeof r.observed === "number" ? r.observed : triggerValue(item)?.value;
  const thr = r.threshold;
  const money = MONEY.test(r.field ?? "");
  const fmt = (n: number) =>
    money ? n.toLocaleString("en-US", { style: "currency", currency: "USD" }) : n.toLocaleString("en-US");
  const rel = r.operator?.startsWith(">")
    ? "above"
    : r.operator?.startsWith("<")
      ? "below"
      : "outside";
  if (typeof obs === "number" && typeof thr === "number") {
    return `${fmt(obs)} is ${rel} your ${fmt(thr)} approval limit.`;
  }
  return "This action matched a rule that requires your approval.";
}

/** The machine condition, kept as quiet mono support beneath the plain lead. */
function ruleSupport(item: Approval): string | null {
  const rs = ruleSummary(item);
  if (!rs) return null;
  return item.rule.observed !== undefined ? `${rs} · observed ${item.rule.observed}` : rs;
}

/** Blast radius, plain: what the agent does if you approve. */
function blastLead(item: Approval): string {
  const tool = item.tool_name ?? item.action_type;
  const trig = triggerValue(item);
  const amount =
    trig && MONEY.test(trig.field)
      ? trig.value.toLocaleString("en-US", { style: "currency", currency: "USD" })
      : null;
  return amount
    ? `If approved, the agent runs ${tool} for ${amount}.`
    : `If approved, the agent runs ${tool} once.`;
}

/** Agent trust, plain: the tier and whether its recent record is clean. */
function trustLead(t: TrustContext): string {
  const base = `This agent is ${t.tier}`;
  if (t.suspended) return `${base}, but it is currently suspended.`;
  if (t.tampered > 0) {
    return `${base}, but ${t.tampered} of its recent events failed verification.`;
  }
  return `${base}, with a clean recent verification record.`;
}

function ReversibilityCallout({ r }: { r: Reversibility }) {
  const undoable = r.classification === "reversible" || r.classification === "compensable";
  const hardStop = r.classification === "irreversible" || r.classification === "pivot";
  const lead = hardStop
    ? "This can't be undone."
    : undoable
      ? "If this is wrong, it's fixable."
      : "Re-running this changes nothing.";
  const support = hardStop
    ? "Once it runs, there's no automatic reversal."
    : undoable
      ? "warg can automatically reverse it."
      : "It's a read-only action with no lasting effect.";
  return (
    <Section label="If it's wrong">
      <div
        className={cn(
          "flex items-start gap-2 rounded-md border px-2.5 py-2",
          hardStop ? "border-tampered/30 bg-tampered/[0.06]" : "border-border bg-background",
        )}
      >
        {hardStop ? (
          <Warning size={15} className="mt-0.5 shrink-0 text-tampered" weight="fill" />
        ) : (
          <ArrowUUpLeft size={15} className="mt-0.5 shrink-0 text-muted" />
        )}
        <div className="min-w-0">
          <p className={cn("text-[13px] font-medium", hardStop ? "text-tampered" : "text-foreground")}>
            {lead}
          </p>
          <p className="mt-0.5 text-[12px] leading-relaxed text-muted">{support}</p>
          {undoable && r.inverse_preview && (
            <p className="mt-0.5 font-mono text-[11.5px] text-faint">{r.inverse_preview}</p>
          )}
        </div>
      </div>
    </Section>
  );
}

/* ── decided strip + in-place pill ───────────────────────────────────────── */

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
        <span className="font-mono text-[11px] text-faint">{grantText}</span>
      </div>
    </div>
  );
}

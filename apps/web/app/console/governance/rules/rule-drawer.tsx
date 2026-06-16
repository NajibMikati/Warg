"use client";

/*
 * RULE BUILDER — a guided slide-in (same 480px drawer as the evidence panel),
 * NOT a canvas. You compose ONE sentence:
 *
 *   WHEN  [agent?]  [action_type]  [+ numeric conditions]
 *   THEN  [Block / Require approval / Alert / Log / Allow]
 *
 * A live preview renders the exact sentence as you build it. On save it composes
 * to the SAME `Policy` shape the gateway enforces (first condition = primary
 * field/op/threshold, the rest = all[]), so the rule is immediately enforceable.
 */

import { useEffect, useMemo, useState } from "react";
import { Plus, Trash, X, CircleNotch } from "@phosphor-icons/react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import {
  OP_GLYPH,
  OUTCOME_META,
  OUTCOME_ORDER,
  REVERSIBILITY_CLASS_FIELD,
  INTENT_DRIFT_FIELD,
  RuleSentence,
  type Condition,
  type GuardRule,
  type Operator,
  type Outcome,
} from "./shared";

const OPERATORS: Operator[] = [">", ">=", "<", "<=", "==", "!="];

/**
 * One-click starting templates. These compose to the same Policy shape the
 * gateway enforces; the reversibility template keys on the action's class
 * (any action), the edge only warg can see.
 */
interface RuleTemplate {
  id: string;
  label: string;
  blurb: string;
  body: Record<string, unknown>;
}

const TEMPLATES: RuleTemplate[] = [
  {
    id: "irreversible-approval",
    label: "Require approval for irreversible actions",
    blurb: "Any action classified irreversible is held for a human.",
    body: {
      action_type: "*",
      field: "",
      outcome: "require_approval",
      label: "Require approval for irreversible actions",
      all: [{ field: REVERSIBILITY_CLASS_FIELD, operator: "==", threshold: 0, value: "irreversible" }],
    },
  },
  {
    id: "intent-drift-approval",
    label: "Hold actions that drift from the session goal",
    blurb: "Any action that strays far from the declared goal is held for a human.",
    body: {
      action_type: "*",
      field: INTENT_DRIFT_FIELD,
      operator: ">",
      threshold: 0.7,
      outcome: "require_approval",
      label: "Hold actions that drift from the session goal",
    },
  },
];

interface DraftCondition {
  field: string;
  operator: Operator;
  threshold: string;
}

interface Draft {
  label: string;
  action_type: string;
  agent_id: string;
  outcome: Outcome;
  conditions: DraftCondition[];
  /** Reserved class conditions carried through edits (not numerically editable). */
  classConds: Condition[];
  /** Behaviour if THIS rule's evaluation throws. Default fail-open. */
  onError: "open" | "closed";
}

const OUTCOME_DESC: Record<Outcome, string> = {
  block: "Stop the action before it runs.",
  require_approval: "Hold the action for a human to approve.",
  alert: "Let it run, but flag it in Activity.",
  log: "Let it run, record it quietly.",
  allow: "Explicitly allow it. Short-circuits lower block rules.",
};

function toDraft(rule: GuardRule | null): Draft {
  if (!rule) {
    return { label: "", action_type: "", agent_id: "", outcome: "block", conditions: [], classConds: [], onError: "open" };
  }
  const conditions: DraftCondition[] = [];
  const classConds: Condition[] = [];
  if (rule.field && rule.field !== REVERSIBILITY_CLASS_FIELD)
    conditions.push({ field: rule.field, operator: rule.operator, threshold: String(rule.threshold) });
  for (const c of rule.all ?? []) {
    if (c.field === REVERSIBILITY_CLASS_FIELD) classConds.push(c);
    else conditions.push({ field: c.field, operator: c.operator, threshold: String(c.threshold) });
  }
  return {
    label: rule.label ?? "",
    action_type: rule.action_type,
    agent_id: rule.agent_id ?? "",
    outcome: rule.outcome,
    conditions,
    classConds,
    onError: rule.on_error === "closed" ? "closed" : "open",
  };
}

/** Build a preview GuardRule from the draft so we can reuse <RuleSentence/>. */
function previewRule(draft: Draft): GuardRule {
  const valid = draft.conditions.filter((c) => c.field.trim() && c.threshold.trim() !== "");
  const [primary, ...rest] = valid;
  return {
    id: "preview",
    account_id: "default",
    action_type: draft.action_type.trim() || "action",
    field: primary?.field.trim() ?? "",
    operator: primary?.operator ?? ">",
    threshold: primary ? Number(primary.threshold) : 0,
    outcome: draft.outcome,
    enabled: true,
    agent_id: draft.agent_id.trim() || null,
    all: [
      ...rest.map((c) => ({ field: c.field.trim(), operator: c.operator, threshold: Number(c.threshold) })),
      ...draft.classConds,
    ],
    priority: 0,
    label: draft.label.trim() || null,
  };
}

export function RuleDrawer({
  rule,
  account,
  onClose,
  onSaved,
}: {
  rule: GuardRule | null;
  account: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = Boolean(rule);
  const [draft, setDraft] = useState<Draft>(() => toDraft(rule));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [facets, setFacets] = useState<{ agents: string[]; actionTypes: string[] }>({
    agents: [],
    actionTypes: [],
  });

  useEffect(() => {
    fetch(`/api/events/facets?account_id=${account}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setFacets({ agents: d.agents ?? [], actionTypes: d.actionTypes ?? [] }))
      .catch(() => {});
  }, [account]);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));

  const preview = useMemo(() => previewRule(draft), [draft]);
  const valid =
    draft.action_type.trim().length > 0 &&
    draft.conditions.every((c) => c.field.trim() && c.threshold.trim() !== "" && Number.isFinite(Number(c.threshold)));

  const save = async () => {
    if (!valid) return;
    setSaving(true);
    setError(null);
    const conds = draft.conditions
      .filter((c) => c.field.trim())
      .map((c) => ({ field: c.field.trim(), operator: c.operator, threshold: Number(c.threshold) }));
    const [primary, ...rest] = conds;
    const body: Record<string, unknown> = {
      account_id: account,
      action_type: draft.action_type.trim(),
      field: primary?.field ?? "",
      operator: primary?.operator ?? ">",
      threshold: primary?.threshold ?? 0,
      outcome: draft.outcome,
      agent_id: draft.agent_id.trim() || null,
      // Re-append any reserved class conditions so editing a class rule never
      // silently drops them.
      all: [...(rest as Condition[]), ...draft.classConds],
      label: draft.label.trim() || undefined,
      on_error: draft.onError,
    };
    if (isEdit && rule) body.id = rule.id;
    try {
      const res = await fetch("/api/policies", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.message ?? "Save failed");
      }
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  // One-click template: create the composed rule directly (no numeric draft).
  const applyTemplate = async (t: RuleTemplate) => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/policies", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ account_id: account, ...t.body }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.message ?? "Could not add template");
      }
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not add template");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent>
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div>
            <SheetTitle className="text-[14px] font-semibold text-foreground">
              {isEdit ? "Edit rule" : "New rule"}
            </SheetTitle>
            <p className="mt-0.5 text-[12px] text-muted">
              Compose the sentence below.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted outline-none transition-colors duration-150 hover:bg-foreground/5 hover:text-foreground"
          >
            <X size={16} />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {/* Templates — one-click starting points (new rule only). */}
          {!isEdit && (
            <div className="mb-4">
              <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-faint">
                Start from a template
              </div>
              <div className="flex flex-col gap-1.5">
                {TEMPLATES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => void applyTemplate(t)}
                    disabled={saving}
                    className="flex items-center gap-2.5 rounded-lg border border-border bg-card px-3 py-2 text-left outline-none transition-colors duration-150 hover:border-border-strong focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50"
                  >
                    <span className="h-2 w-2 shrink-0 rounded-full bg-pending" />
                    <span className="min-w-0">
                      <span className="block text-[12.5px] font-medium text-foreground">{t.label}</span>
                      <span className="block truncate text-[11.5px] text-muted">{t.blurb}</span>
                    </span>
                    <Plus size={13} weight="bold" className="ml-auto shrink-0 text-muted" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Live preview */}
          <div className="rounded-lg border border-border bg-background px-3.5 py-3">
            <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-faint">
              Preview
            </div>
            <RuleSentence rule={preview} />
          </div>

          {/* Name */}
          <Field label="Name" hint="optional">
            <TextInput value={draft.label} onChange={(v) => set("label", v)} placeholder="Large refunds need a human" />
          </Field>

          {/* WHEN */}
          <SectionLabel>When</SectionLabel>
          <Field label="Action">
            <ComboInput
              value={draft.action_type}
              onChange={(v) => set("action_type", v)}
              placeholder="issue_refund"
              options={facets.actionTypes}
              listId="rule-actions"
              mono
            />
          </Field>
          <Field label="Agent scope" hint="blank = all agents">
            <ComboInput
              value={draft.agent_id}
              onChange={(v) => set("agent_id", v)}
              placeholder="All agents"
              options={facets.agents}
              listId="rule-agents"
              mono
            />
          </Field>

          {/* Conditions */}
          <div className="mt-4 mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-wide text-muted">Conditions</span>
            <button
              type="button"
              onClick={() =>
                set("conditions", [...draft.conditions, { field: "", operator: ">", threshold: "" }])
              }
              className="inline-flex h-6 items-center gap-1 rounded-md border border-border bg-card px-2 text-[11.5px] text-muted outline-none transition-colors hover:border-border-strong hover:text-foreground"
            >
              <Plus size={12} weight="bold" /> Add
            </button>
          </div>
          {draft.conditions.length === 0 ? (
            <p className="rounded-md border border-dashed border-border px-3 py-2.5 text-[12px] text-faint">
              No conditions. The rule fires on every <span className="font-mono">{draft.action_type || "action"}</span>.
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              {draft.conditions.map((c, i) => (
                <div key={i} className="grid grid-cols-[1fr_64px_1fr_28px] items-center gap-1.5">
                  <ComboInput
                    value={c.field}
                    onChange={(v) => updateCond(setDraft, i, "field", v)}
                    placeholder="amount_usd"
                    options={["amount_usd", "amount", "quantity", "count", INTENT_DRIFT_FIELD]}
                    listId="rule-fields"
                    mono
                  />
                  <select
                    value={c.operator}
                    onChange={(e) => updateCond(setDraft, i, "operator", e.target.value as Operator)}
                    className="h-8 w-full rounded-md border border-border bg-background text-center font-mono text-[13px] outline-none focus-visible:border-accent"
                  >
                    {OPERATORS.map((o) => (
                      <option key={o} value={o}>
                        {OP_GLYPH[o]}
                      </option>
                    ))}
                  </select>
                  <TextInput
                    value={c.threshold}
                    onChange={(v) => updateCond(setDraft, i, "threshold", v)}
                    placeholder="1000"
                    mono
                    inputMode="decimal"
                  />
                  <button
                    type="button"
                    onClick={() => set("conditions", draft.conditions.filter((_, j) => j !== i))}
                    aria-label="Remove condition"
                    className="grid h-8 w-7 place-items-center rounded-md text-faint outline-none transition-colors hover:bg-tampered/10 hover:text-tampered"
                  >
                    <Trash size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}

          {draft.conditions.some((c) => c.field.trim() === INTENT_DRIFT_FIELD) && (
            <p className="mt-2 rounded-md border border-border bg-background px-3 py-2 text-[11.5px] leading-relaxed text-muted">
              <span className="font-mono text-foreground">intent_drift</span> is how far this action
              strays from the session&apos;s stated goal (0 = on goal, 1 = unrelated). warg scores it
              with a quick model judge only when this rule is enabled. A common threshold is 0.7. If no
              goal is set or the score cannot be read, the rule does not fire.
            </p>
          )}

          {/* THEN */}
          <SectionLabel>Then</SectionLabel>
          <div className="flex flex-col gap-1.5">
            {OUTCOME_ORDER.map((o) => {
              const active = draft.outcome === o;
              const m = OUTCOME_META[o];
              return (
                <button
                  key={o}
                  type="button"
                  onClick={() => set("outcome", o)}
                  className={cn(
                    "flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left outline-none transition-colors duration-150",
                    active ? "border-accent bg-accent/[0.06]" : "border-border bg-card hover:border-border-strong",
                  )}
                >
                  <span className={cn("h-2 w-2 shrink-0 rounded-full", m.dot)} />
                  <span className={cn("text-[13px] font-medium", active ? m.text : "text-foreground")}>
                    {m.label}
                  </span>
                  <span className="ml-auto truncate text-[11.5px] text-muted">{OUTCOME_DESC[o]}</span>
                </button>
              );
            })}
          </div>

          {/* On evaluation error — per-rule fail-closed opt-in. */}
          <SectionLabel>On evaluation error</SectionLabel>
          <select
            value={draft.onError}
            onChange={(e) => set("onError", e.target.value as "open" | "closed")}
            aria-label="Behaviour if this rule's evaluation errors"
            className="h-9 w-full rounded-md border border-border bg-background px-2.5 text-[12.5px] text-foreground outline-none focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30"
          >
            <option value="open">Allow through (default)</option>
            <option value="closed">Block</option>
          </select>
          <p className="mt-1.5 text-[11.5px] text-muted">
            {draft.onError === "closed"
              ? "Fail closed blocks the action if warg cannot evaluate this rule. Safer for high-risk rules, but it can interrupt the agent during a warg outage."
              : "Fail open lets the action through if this rule errors. This is the default and never interrupts the agent."}
          </p>

          {error && <p className="mt-3 text-[12px] text-tampered">{error}</p>}
        </div>

        <footer className="flex shrink-0 items-center justify-end gap-2 border-t border-border px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="inline-flex h-8 items-center rounded-md border border-border bg-card px-3.5 text-[12.5px] text-muted outline-none transition-colors hover:border-border-strong hover:text-foreground disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={save}
            disabled={!valid || saving}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-accent px-3.5 text-[12.5px] font-medium text-white outline-none transition-colors hover:bg-accent-hover focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50"
          >
            {saving ? <><CircleNotch size={14} weight="bold" className="animate-spin" /> Saving…</> : isEdit ? "Save changes" : "Create rule"}
          </button>
        </footer>
      </SheetContent>
    </Sheet>
  );
}

function updateCond(
  setDraft: React.Dispatch<React.SetStateAction<Draft>>,
  i: number,
  key: keyof DraftCondition,
  v: string,
) {
  setDraft((d) => ({
    ...d,
    conditions: d.conditions.map((c, j) => (j === i ? { ...c, [key]: v } : c)),
  }));
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="mt-5 mb-2 text-[11px] font-semibold uppercase tracking-wider text-faint">
      {children}
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="mt-3 flex flex-col gap-1.5">
      <div className="flex items-center gap-1.5">
        <span className="text-[11px] font-medium uppercase tracking-wide text-muted">{label}</span>
        {hint && <span className="text-[10.5px] text-faint">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

function TextInput({
  value,
  onChange,
  placeholder,
  mono,
  inputMode,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  mono?: boolean;
  inputMode?: "decimal" | "text";
}) {
  return (
    <input
      value={value}
      inputMode={inputMode}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className={cn(
        "h-8 w-full rounded-md border border-border bg-background px-2.5 text-[13px] outline-none transition-colors placeholder:text-faint focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30",
        mono && "font-mono text-[12.5px]",
      )}
    />
  );
}

function ComboInput({
  value,
  onChange,
  placeholder,
  options,
  listId,
  mono,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  options: string[];
  listId: string;
  mono?: boolean;
}) {
  return (
    <>
      <input
        value={value}
        list={listId}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={cn(
          "h-8 w-full rounded-md border border-border bg-background px-2.5 text-[13px] outline-none transition-colors placeholder:text-faint focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30",
          mono && "font-mono text-[12.5px]",
        )}
      />
      <datalist id={listId}>
        {options.map((o) => (
          <option key={o} value={o} />
        ))}
      </datalist>
    </>
  );
}

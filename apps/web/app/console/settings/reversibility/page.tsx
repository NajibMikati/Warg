"use client";

/*
 * SETTINGS · REVERSIBILITY
 *
 * The editable reversibility table: every action_type → its I/R/K/X class
 * (idempotent / reversible / compensable / pivot / irreversible), plus the
 * inverse (compensating) action for the undoable classes. These rules drive the
 * Undo affordance on the evidence panel and the reverse-causal-order run
 * reversal. Defaults are seeded; edits override.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, Trash, CircleNotch, FloppyDisk } from "@phosphor-icons/react";
import { Section } from "../ui";
import { type Reversibility } from "@/components/badges";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";

interface Rule {
  action_type: string;
  classification: Reversibility;
  inverse_action: string | null;
  note: string | null;
}

const CLASSES: { value: Reversibility; label: string }[] = [
  { value: "idempotent", label: "Idempotent — read-only, no-op undo" },
  { value: "reversible", label: "Reversible — exact inverse" },
  { value: "compensable", label: "Compensable — forward inverse" },
  { value: "pivot", label: "Pivot — point of no return" },
  { value: "irreversible", label: "Irreversible — no undo" },
];

/** Classes that carry an inverse (compensating) action. */
const needsInverse = (c: Reversibility) => c === "compensable" || c === "reversible";

export default function ReversibilitySettingsPage() {
  const [rules, setRules] = useState<Rule[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    fetch(`/api/reversibility/rules?account_id=${encodeURIComponent(ACCOUNT)}`, {
      cache: "no-store",
    })
      .then((r) => r.json())
      .then((d) => setRules(d.rules ?? []))
      .catch(() => setRules([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => load(), [load]);

  return (
    <Section
      title="Reversibility"
      description="Classify each action type with the I/R/K/X reversibility taxonomy (Revisable by Design, 2026). Undo never rolls back the database — it runs the inverse (compensating) action through the gateway as a new, accountable event."
    >
      {loading && rules.length === 0 ? (
        <div className="flex items-center gap-2 py-6 text-[13px] text-muted">
          <CircleNotch size={14} className="animate-spin" /> Loading rules…
        </div>
      ) : (
        <>
          <div className="overflow-hidden rounded-md border border-border">
            <div className="grid grid-cols-[minmax(140px,1.2fr)_280px_minmax(160px,1fr)_36px] bg-surface text-[11px] font-medium uppercase tracking-wide text-faint">
              <div className="border-b border-r border-border px-3 py-2">action_type</div>
              <div className="border-b border-r border-border px-3 py-2">classification</div>
              <div className="border-b border-r border-border px-3 py-2">inverse / note</div>
              <div className="border-b border-border px-3 py-2" />
            </div>
            {rules.map((r) => (
              <RuleRow key={r.action_type} rule={r} onSaved={load} onDeleted={load} />
            ))}
          </div>
          <AddRule existing={rules.map((r) => r.action_type)} onAdded={load} />
        </>
      )}
    </Section>
  );
}

function RuleRow({
  rule,
  onSaved,
  onDeleted,
}: {
  rule: Rule;
  onSaved: () => void;
  onDeleted: () => void;
}) {
  const [draft, setDraft] = useState<Rule>(rule);
  const [busy, setBusy] = useState(false);
  useEffect(() => setDraft(rule), [rule]);

  const dirty = useMemo(
    () =>
      draft.classification !== rule.classification ||
      (draft.inverse_action ?? "") !== (rule.inverse_action ?? "") ||
      (draft.note ?? "") !== (rule.note ?? ""),
    [draft, rule],
  );

  const withInverse = needsInverse(draft.classification);
  const valid = !withInverse || Boolean(draft.inverse_action?.trim());

  const save = useCallback(async () => {
    setBusy(true);
    try {
      await fetch("/api/reversibility/rules", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          account_id: ACCOUNT,
          action_type: draft.action_type,
          classification: draft.classification,
          inverse_action: withInverse ? draft.inverse_action : null,
          note: draft.note,
        }),
      });
      onSaved();
    } finally {
      setBusy(false);
    }
  }, [draft, withInverse, onSaved]);

  const remove = useCallback(async () => {
    setBusy(true);
    try {
      await fetch(
        `/api/reversibility/rules?account_id=${encodeURIComponent(ACCOUNT)}&action_type=${encodeURIComponent(draft.action_type)}`,
        { method: "DELETE" },
      );
      onDeleted();
    } finally {
      setBusy(false);
    }
  }, [draft.action_type, onDeleted]);

  return (
    <div className="grid grid-cols-[minmax(140px,1.2fr)_280px_minmax(160px,1fr)_36px] border-b border-border last:border-b-0">
      <div className="flex items-center border-r border-border px-3 py-2">
        <code className="truncate font-mono text-[12.5px] text-foreground">{draft.action_type}</code>
      </div>
      <div className="flex items-center border-r border-border px-3 py-2">
        <ClassPicker
          value={draft.classification}
          onChange={(v) => setDraft((d) => ({ ...d, classification: v }))}
        />
      </div>
      <div className="flex flex-col justify-center gap-1 border-r border-border px-3 py-2">
        {withInverse ? (
          <input
            value={draft.inverse_action ?? ""}
            onChange={(e) => setDraft((d) => ({ ...d, inverse_action: e.target.value }))}
            placeholder="inverse action (e.g. delete_record)"
            className="h-7 rounded border border-border bg-background px-2 font-mono text-[12px] text-foreground outline-none placeholder:text-faint focus-visible:border-accent"
          />
        ) : (
          <input
            value={draft.note ?? ""}
            onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))}
            placeholder="note (optional)"
            className="h-7 rounded border border-border bg-background px-2 text-[12px] text-foreground outline-none placeholder:text-faint focus-visible:border-accent"
          />
        )}
        {dirty && (
          <button
            type="button"
            onClick={() => void save()}
            disabled={busy || !valid}
            className="inline-flex h-6 w-fit items-center gap-1 rounded bg-accent px-2 text-[11px] font-medium text-white outline-none transition-colors hover:bg-accent-hover disabled:opacity-50"
          >
            {busy ? <CircleNotch size={11} className="animate-spin" /> : <FloppyDisk size={11} weight="bold" />}
            Save
          </button>
        )}
      </div>
      <div className="flex items-center justify-center border-border">
        <button
          type="button"
          onClick={() => void remove()}
          disabled={busy}
          aria-label="Reset to default"
          className="grid h-7 w-7 place-items-center rounded text-faint outline-none transition-colors hover:bg-tampered/10 hover:text-tampered disabled:opacity-50"
        >
          <Trash size={13} />
        </button>
      </div>
    </div>
  );
}

function ClassPicker({
  value,
  onChange,
}: {
  value: Reversibility;
  onChange: (v: Reversibility) => void;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as Reversibility)}
      className="h-7 w-full rounded-md border border-border bg-background px-2 text-[12px] font-medium text-foreground outline-none focus-visible:border-accent"
    >
      {CLASSES.map((c) => (
        <option key={c.value} value={c.value}>
          {c.label}
        </option>
      ))}
    </select>
  );
}

function AddRule({ existing, onAdded }: { existing: string[]; onAdded: () => void }) {
  const [open, setOpen] = useState(false);
  const [actionType, setActionType] = useState("");
  const [classification, setClassification] = useState<Reversibility>("compensable");
  const [inverse, setInverse] = useState("");
  const [busy, setBusy] = useState(false);

  const dup = existing.includes(actionType.trim());
  const valid = actionType.trim() && !dup && (!needsInverse(classification) || inverse.trim());

  const add = useCallback(async () => {
    setBusy(true);
    try {
      await fetch("/api/reversibility/rules", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          account_id: ACCOUNT,
          action_type: actionType.trim(),
          classification,
          inverse_action: needsInverse(classification) ? inverse.trim() : null,
        }),
      });
      setActionType("");
      setInverse("");
      setClassification("compensable");
      setOpen(false);
      onAdded();
    } finally {
      setBusy(false);
    }
  }, [actionType, classification, inverse, onAdded]);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-8 w-fit items-center gap-1.5 rounded-md border border-border bg-card px-3 text-[12.5px] font-medium text-foreground outline-none transition-colors duration-150 hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-accent/40"
      >
        <Plus size={14} weight="bold" /> Add rule
      </button>
    );
  }

  return (
    <div className="flex flex-col gap-2.5 rounded-md border border-border bg-card p-3">
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={actionType}
          onChange={(e) => setActionType(e.target.value)}
          placeholder="action_type"
          className="h-8 w-48 rounded-md border border-border bg-background px-2.5 font-mono text-[12px] text-foreground outline-none placeholder:text-faint focus-visible:border-accent"
        />
        <div className="w-64">
          <ClassPicker value={classification} onChange={setClassification} />
        </div>
      </div>
      {needsInverse(classification) && (
        <input
          value={inverse}
          onChange={(e) => setInverse(e.target.value)}
          placeholder="inverse action (e.g. delete_record)"
          className="h-8 w-64 rounded-md border border-border bg-background px-2.5 font-mono text-[12px] text-foreground outline-none placeholder:text-faint focus-visible:border-accent"
        />
      )}
      {dup && <p className="text-[11.5px] text-tampered">A rule for this action already exists.</p>}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => void add()}
          disabled={busy || !valid}
          className="inline-flex h-8 items-center gap-1.5 rounded-md bg-accent px-3 text-[12.5px] font-medium text-white outline-none transition-colors hover:bg-accent-hover disabled:opacity-50"
        >
          {busy ? <CircleNotch size={13} className="animate-spin" /> : <Plus size={13} weight="bold" />}
          Add
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="inline-flex h-8 items-center rounded-md border border-border bg-card px-3 text-[12.5px] text-muted outline-none transition-colors hover:border-border-strong hover:text-foreground"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

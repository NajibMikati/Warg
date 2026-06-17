"use client";

/*
 * REVERSIBILITY RULES — inline editor (480px slide-in, like the evidence panel).
 * Classification rules live HERE on the Reversibility page, not in Settings.
 * Each action_type → its I/R/K/X class + the inverse (compensating) action for
 * the undoable classes. These drive the Undo affordance and run reversal.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, Trash, CircleNotch, FloppyDisk, X } from "@phosphor-icons/react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { type Reversibility } from "@/components/badges";

interface Rule {
  action_type: string;
  classification: Reversibility;
  inverse_action: string | null;
  note: string | null;
}

const CLASSES: { value: Reversibility; label: string }[] = [
  { value: "idempotent", label: "Idempotent: read-only, no-op undo" },
  { value: "reversible", label: "Reversible: exact inverse" },
  { value: "compensable", label: "Compensable: forward inverse" },
  { value: "pivot", label: "Pivot: point of no return" },
  { value: "irreversible", label: "Irreversible: no undo" },
];

const needsInverse = (c: Reversibility) => c === "compensable" || c === "reversible";

export function RevRulesDrawer({
  account,
  onClose,
  onChanged,
}: {
  account: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [rules, setRules] = useState<Rule[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    fetch(`/api/reversibility/rules?account_id=${encodeURIComponent(account)}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setRules(d.rules ?? []))
      .catch(() => setRules([]))
      .finally(() => setLoading(false));
  }, [account]);
  useEffect(() => load(), [load]);

  const refresh = () => {
    load();
    onChanged();
  };

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent>
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div>
            <SheetTitle className="text-[14px] font-semibold text-foreground">Reversibility classification</SheetTitle>
            <p className="mt-0.5 text-[12px] text-muted">
              Classify each action with the I/R/K/X taxonomy. Edits override the defaults.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted outline-none transition-colors hover:bg-foreground/5 hover:text-foreground"
          >
            <X size={16} />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {loading && rules.length === 0 ? (
            <div className="flex items-center gap-2 py-6 text-[13px] text-muted">
              <CircleNotch size={14} className="animate-spin" /> Loading classifications…
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {rules.map((r) => (
                <RuleCard key={r.action_type} rule={r} account={account} onChanged={refresh} />
              ))}
            </div>
          )}
        </div>

        <footer className="shrink-0 border-t border-border px-5 py-3.5">
          <AddRule account={account} existing={rules.map((r) => r.action_type)} onAdded={refresh} />
        </footer>
      </SheetContent>
    </Sheet>
  );
}

function RuleCard({ rule, account, onChanged }: { rule: Rule; account: string; onChanged: () => void }) {
  const [draft, setDraft] = useState<Rule>(rule);
  const [busy, setBusy] = useState(false);
  useEffect(() => setDraft(rule), [rule]);

  const dirty = useMemo(
    () =>
      draft.classification !== rule.classification ||
      (draft.inverse_action ?? "") !== (rule.inverse_action ?? ""),
    [draft, rule],
  );
  const withInverse = needsInverse(draft.classification);
  const valid = !withInverse || Boolean(draft.inverse_action?.trim());

  const save = async () => {
    setBusy(true);
    try {
      await fetch("/api/reversibility/rules", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          account_id: account,
          action_type: draft.action_type,
          classification: draft.classification,
          inverse_action: withInverse ? draft.inverse_action : null,
          note: draft.note,
        }),
      });
      onChanged();
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await fetch(
        `/api/reversibility/rules?account_id=${encodeURIComponent(account)}&action_type=${encodeURIComponent(draft.action_type)}`,
        { method: "DELETE" },
      );
      onChanged();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <div className="flex items-center justify-between gap-2">
        <code className="truncate font-mono text-[12.5px] text-foreground">{draft.action_type}</code>
        <button
          type="button"
          onClick={() => void remove()}
          disabled={busy}
          aria-label="Reset to default"
          className="grid h-6 w-6 shrink-0 place-items-center rounded text-faint outline-none transition-colors hover:bg-tampered/10 hover:text-tampered disabled:opacity-50"
        >
          <Trash size={13} />
        </button>
      </div>
      <select
        value={draft.classification}
        onChange={(e) => setDraft((d) => ({ ...d, classification: e.target.value as Reversibility }))}
        className="mt-2 h-8 w-full rounded-md border border-border bg-background px-2 text-[12px] font-medium text-foreground outline-none focus-visible:border-accent"
      >
        {CLASSES.map((c) => (
          <option key={c.value} value={c.value}>
            {c.label}
          </option>
        ))}
      </select>
      {withInverse && (
        <input
          value={draft.inverse_action ?? ""}
          onChange={(e) => setDraft((d) => ({ ...d, inverse_action: e.target.value }))}
          placeholder="inverse action (e.g. delete_record)"
          className="mt-2 h-8 w-full rounded-md border border-border bg-background px-2.5 font-mono text-[12px] text-foreground outline-none placeholder:text-faint focus-visible:border-accent"
        />
      )}
      {dirty && (
        <button
          type="button"
          onClick={() => void save()}
          disabled={busy || !valid}
          className="mt-2 inline-flex h-7 w-fit items-center gap-1.5 rounded-md bg-accent px-2.5 text-[11.5px] font-medium text-white outline-none transition-colors hover:bg-accent-hover disabled:opacity-50"
        >
          {busy ? <CircleNotch size={11} className="animate-spin" /> : <FloppyDisk size={11} weight="bold" />}
          Save
        </button>
      )}
    </div>
  );
}

function AddRule({
  account,
  existing,
  onAdded,
}: {
  account: string;
  existing: string[];
  onAdded: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [actionType, setActionType] = useState("");
  const [classification, setClassification] = useState<Reversibility>("compensable");
  const [inverse, setInverse] = useState("");
  const [busy, setBusy] = useState(false);

  const dup = existing.includes(actionType.trim());
  const valid = actionType.trim() && !dup && (!needsInverse(classification) || inverse.trim());

  const add = async () => {
    setBusy(true);
    try {
      await fetch("/api/reversibility/rules", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          account_id: account,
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
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md border border-border bg-card text-[12.5px] font-medium text-foreground outline-none transition-colors hover:bg-foreground/[0.04]"
      >
        <Plus size={14} weight="bold" /> Add action type
      </button>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <input
        value={actionType}
        onChange={(e) => setActionType(e.target.value)}
        placeholder="action_type"
        className="h-8 w-full rounded-md border border-border bg-background px-2.5 font-mono text-[12px] text-foreground outline-none placeholder:text-faint focus-visible:border-accent"
      />
      <select
        value={classification}
        onChange={(e) => setClassification(e.target.value as Reversibility)}
        className="h-8 w-full rounded-md border border-border bg-background px-2 text-[12px] font-medium text-foreground outline-none focus-visible:border-accent"
      >
        {CLASSES.map((c) => (
          <option key={c.value} value={c.value}>
            {c.label}
          </option>
        ))}
      </select>
      {needsInverse(classification) && (
        <input
          value={inverse}
          onChange={(e) => setInverse(e.target.value)}
          placeholder="inverse action (e.g. delete_record)"
          className="h-8 w-full rounded-md border border-border bg-background px-2.5 font-mono text-[12px] text-foreground outline-none placeholder:text-faint focus-visible:border-accent"
        />
      )}
      {dup && <p className="text-[11.5px] text-tampered">A classification for this action already exists.</p>}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => void add()}
          disabled={busy || !valid}
          className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md bg-accent px-3 text-[12.5px] font-medium text-white outline-none transition-colors hover:bg-accent-hover disabled:opacity-50"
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

"use client";

/*
 * POLICIES — user-managed interception rules. Create / edit / enable / delete
 * from the UI (persisted via /api/policies POST/PATCH/DELETE). Rendered as a
 * clean, readable table (Action · Condition · Mode · Enabled) inside the Studio
 * shell — not the raw DB-type grid. Mode is a badge: block = red, require
 * approval = amber.
 */

import { useCallback, useEffect, useState } from "react";
import { Plus, RefreshCw, Pencil, Trash2 } from "lucide-react";
import { CollapseButton } from "@/components/sidebar-state";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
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

type Draft = Omit<Policy, "id" | "account_id">;

const OPERATORS = [">", ">=", "<", "<=", "==", "!="];
const EMPTY: Draft = {
  action_type: "",
  field: "",
  operator: ">",
  threshold: 0,
  mode: "block",
  enabled: true,
};

export default function PoliciesPage() {
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Policy | null>(null);
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    fetch(`/api/policies?account_id=${ACCOUNT}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setPolicies(d.policies ?? []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);
  useEffect(load, [load]);

  const toggleEnabled = async (p: Policy) => {
    setBusyId(p.id);
    setPolicies((prev) =>
      prev.map((x) => (x.id === p.id ? { ...x, enabled: !x.enabled } : x)),
    );
    try {
      await fetch("/api/policies", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: p.id, account_id: ACCOUNT, enabled: !p.enabled }),
      });
    } catch {
      load();
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (p: Policy) => {
    setBusyId(p.id);
    try {
      await fetch(`/api/policies?id=${encodeURIComponent(p.id)}&account_id=${ACCOUNT}`, {
        method: "DELETE",
      });
      setPolicies((prev) => prev.filter((x) => x.id !== p.id));
    } catch {
      load();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="flex h-full flex-col">
      {/* Toolbar */}
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border bg-surface px-2">
        <CollapseButton />
        <span className="h-4 w-px bg-border" />
        <span className="text-[12.5px] font-medium">Policies</span>
        <button
          onClick={() => setCreating(true)}
          className="ml-auto flex h-[26px] items-center gap-1.5 rounded-md bg-accent px-2.5 text-[12px] font-medium text-white outline-none transition-colors duration-150 hover:bg-accent/90 focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={2.5} /> New rule
        </button>
        <button
          onClick={load}
          aria-label="Refresh"
          className="grid h-[26px] w-[26px] place-items-center rounded-md border border-border bg-card text-muted outline-none transition-colors duration-150 hover:border-border-strong hover:text-foreground"
        >
          <RefreshCw className="h-3.5 w-3.5" strokeWidth={2} />
        </button>
      </div>

      {/* Scope note — rules are account-wide (per-agent scoping may come later). */}
      <div className="flex shrink-0 items-center gap-2 border-b border-border bg-accent/[0.04] px-4 py-2 text-[12px] text-muted">
        <span className="inline-flex h-4 items-center rounded bg-accent/10 px-1.5 text-[10px] font-semibold uppercase tracking-wide text-accent">
          Scope
        </span>
        Rules apply <span className="font-medium text-foreground">account-wide</span> — every
        agent that sends under this account is governed by these rules.
      </div>

      {/* Table */}
      <div className="min-h-0 flex-1 overflow-auto">
        <div className="min-w-[600px]">
          <div className="grid grid-cols-[minmax(140px,1fr)_minmax(150px,1fr)_150px_84px_84px] border-b border-border bg-surface text-[11px] font-medium uppercase tracking-wide text-muted">
            <div className="px-4 py-2.5">Action</div>
            <div className="px-4 py-2.5">Condition</div>
            <div className="px-4 py-2.5">Mode</div>
            <div className="px-4 py-2.5">Enabled</div>
            <div className="px-4 py-2.5 text-right">Edit</div>
          </div>

          {loading ? (
            <>
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="grid h-[45px] grid-cols-[minmax(140px,1fr)_minmax(150px,1fr)_150px_84px_84px] items-center border-b border-border"
                >
                  <div className="px-4">
                    <Skeleton className="h-3 w-24" />
                  </div>
                  <div className="px-4">
                    <Skeleton className="h-3 w-32" />
                  </div>
                  <div className="px-4">
                    <Skeleton className="h-4 w-20" />
                  </div>
                  <div className="px-4">
                    <Skeleton className="h-5 w-9 rounded-full" />
                  </div>
                  <div className="flex justify-end px-4">
                    <Skeleton className="h-4 w-4" />
                  </div>
                </div>
              ))}
            </>
          ) : policies.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-4 py-16 text-center">
              <p className="text-[14px] font-medium text-foreground">No policies yet</p>
              <p className="text-[13px] text-muted">
                Rules apply account-wide. Create your first interception rule with “New rule”.
              </p>
            </div>
          ) : (
            policies.map((p) => (
              <div
                key={p.id}
                className="group grid grid-cols-[minmax(140px,1fr)_minmax(150px,1fr)_150px_84px_84px] items-center border-b border-border transition-colors duration-100 [@media(hover:hover)and(pointer:fine)]:hover:bg-foreground/[0.02]"
              >
                <div className="px-4 py-2.5">
                  <span className="font-mono text-[12.5px]">{p.action_type}</span>
                </div>
                <div className="px-4 py-2.5">
                  <span className="font-mono text-[12.5px] text-muted">
                    {p.field} {p.operator} {p.threshold}
                  </span>
                </div>
                <div className="px-4 py-2.5">
                  <ModeBadge mode={p.mode} />
                </div>
                <div className="px-4 py-2.5">
                  <Switch
                    checked={p.enabled}
                    disabled={busyId === p.id}
                    onChange={() => toggleEnabled(p)}
                  />
                </div>
                <div className="flex items-center justify-end gap-1 px-3 py-2.5">
                  <button
                    onClick={() => setEditing(p)}
                    aria-label="Edit"
                    className="grid h-7 w-7 place-items-center rounded-md text-muted outline-none transition-colors duration-150 hover:bg-foreground/5 hover:text-foreground"
                  >
                    <Pencil className="h-3.5 w-3.5" strokeWidth={2} />
                  </button>
                  <button
                    onClick={() => remove(p)}
                    disabled={busyId === p.id}
                    aria-label="Delete"
                    className="grid h-7 w-7 place-items-center rounded-md text-muted outline-none transition-colors duration-150 hover:bg-tampered/10 hover:text-tampered"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={2} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Footer */}
      <div className="flex h-9 shrink-0 items-center justify-between border-t border-border bg-surface px-3 text-[12px] text-muted">
        <span className="tabular-nums">
          {policies.length} rule{policies.length === 1 ? "" : "s"}
        </span>
        <span className="font-mono text-[11px] text-foreground/60">public.policies</span>
      </div>

      {(creating || editing) && (
        <PolicyDialog
          initial={editing ?? EMPTY}
          mode={editing ? "edit" : "create"}
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
          onSaved={() => {
            setCreating(false);
            setEditing(null);
            load();
          }}
          policyId={editing?.id}
        />
      )}
    </div>
  );
}

function ModeBadge({ mode }: { mode: Policy["mode"] }) {
  const block = mode === "block";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium",
        block
          ? "border-tampered/30 bg-tampered/10 text-tampered"
          : "border-blocked/30 bg-blocked/10 text-blocked",
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", block ? "bg-tampered" : "bg-blocked")} />
      {block ? "Block" : "Require approval"}
    </span>
  );
}

function Switch({
  checked,
  disabled,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={onChange}
      className={cn(
        "relative inline-flex h-5 w-9 items-center rounded-full outline-none transition-colors duration-150 ease-out focus-visible:ring-2 focus-visible:ring-accent/40 disabled:opacity-50",
        checked ? "bg-accent" : "bg-foreground/15",
      )}
    >
      <span
        className={cn(
          "inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform duration-150 ease-out",
          checked ? "translate-x-[18px]" : "translate-x-0.5",
        )}
      />
    </button>
  );
}

function PolicyDialog({
  initial,
  mode,
  policyId,
  onClose,
  onSaved,
}: {
  initial: Draft;
  mode: "create" | "edit";
  policyId?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [draft, setDraft] = useState<Draft>(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) =>
    setDraft((d) => ({ ...d, [k]: v }));

  const valid = draft.action_type.trim() && draft.field.trim() && Number.isFinite(draft.threshold);

  const save = async () => {
    if (!valid) return;
    setSaving(true);
    setError(null);
    try {
      const body =
        mode === "create"
          ? { account_id: ACCOUNT, ...draft }
          : { id: policyId, account_id: ACCOUNT, ...draft };
      const res = await fetch("/api/policies", {
        method: mode === "create" ? "POST" : "PATCH",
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

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <div className="border-b border-border px-5 py-3.5">
          <DialogTitle className="text-[14px] font-semibold">
            {mode === "create" ? "New rule" : "Edit rule"}
          </DialogTitle>
          <p className="mt-0.5 text-[12px] text-muted">
            Intercept an action when a numeric input crosses a threshold.
          </p>
        </div>

        <div className="flex flex-col gap-3.5 px-5 py-4">
          <Labeled label="Action type">
            <Input
              value={draft.action_type}
              onChange={(v) => set("action_type", v)}
              placeholder="issue_refund"
              mono
            />
          </Labeled>

          <div className="grid grid-cols-[1fr_88px_1fr] gap-2">
            <Labeled label="Field">
              <Input value={draft.field} onChange={(v) => set("field", v)} placeholder="amount_usd" mono />
            </Labeled>
            <Labeled label="Operator">
              <Select
                value={draft.operator}
                onChange={(v) => set("operator", v)}
                options={OPERATORS.map((o) => [o, o])}
              />
            </Labeled>
            <Labeled label="Threshold">
              <Input
                value={String(draft.threshold)}
                onChange={(v) => set("threshold", v === "" ? NaN : Number(v))}
                placeholder="4000"
                mono
                inputMode="decimal"
              />
            </Labeled>
          </div>

          <Labeled label="Mode">
            <Select
              value={draft.mode}
              onChange={(v) => set("mode", v as Draft["mode"])}
              options={[
                ["block", "Block — stop the action"],
                ["require_approval", "Require approval — hold for a human"],
              ]}
            />
          </Labeled>

          <label className="flex items-center justify-between rounded-md border border-border px-3 py-2.5">
            <span className="text-[13px]">Enabled</span>
            <Switch checked={draft.enabled} onChange={() => set("enabled", !draft.enabled)} />
          </label>

          {error && <p className="text-[12px] text-tampered">{error}</p>}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-border px-5 py-3">
          <button
            onClick={onClose}
            className="h-8 rounded-md border border-border px-3 text-[13px] text-muted outline-none transition-colors duration-150 hover:bg-foreground/5 hover:text-foreground"
          >
            Cancel
          </button>
          <button
            onClick={save}
            disabled={!valid || saving}
            className="h-8 rounded-md bg-accent px-3.5 text-[13px] font-medium text-white outline-none transition-colors duration-150 hover:bg-accent/90 focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50"
          >
            {saving ? "Saving…" : mode === "create" ? "Create rule" : "Save changes"}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Labeled({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[11px] font-medium uppercase tracking-wide text-muted">{label}</span>
      {children}
    </div>
  );
}

function Input({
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
        "h-8 w-full rounded-md border border-border bg-background px-2.5 text-[13px] outline-none transition-colors duration-150 placeholder:text-muted focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30",
        mono && "font-mono text-[12.5px]",
      )}
    />
  );
}

function Select({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (v: string) => void;
  options: [string, string][];
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-8 w-full rounded-md border border-border bg-background px-2 text-[13px] outline-none transition-colors duration-150 focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30"
    >
      {options.map(([v, label]) => (
        <option key={v} value={v}>
          {label}
        </option>
      ))}
    </select>
  );
}

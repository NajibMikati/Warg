"use client";

/*
 * REDACTION — strip secrets from recorded EVIDENCE before it is hashed.
 *
 * Two layers: conservative built-in detectors (toggleable) and custom patterns
 * (key-path glob OR regex). Redaction runs in the recording helper before the
 * event is canonicalized and hashed, so only the redacted form is ever stored.
 * It changes what warg RECORDS, never the traffic the agent sends or receives.
 */

import { useCallback, useEffect, useState } from "react";
import { Plus, PencilSimple, Trash } from "@phosphor-icons/react";
import {
  DETECTOR_INFO,
  BUILTIN_DETECTORS,
  redactSample,
  type BuiltinDetector,
  type RedactionConfig,
  type RedactionCustomRule,
} from "@accountability/core";
import {
  Sheet,
  SheetContent,
  SheetClose,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ScaffoldSection,
  SettingsCard,
  StateRow,
  StatusChip,
  Switch,
  QuietButton,
  CardFooter,
  EmptyState,
} from "../ui";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";

export function RedactionSection() {
  const [config, setConfig] = useState<RedactionConfig | null>(null);
  const [editing, setEditing] = useState<{ index: number; rule: RedactionCustomRule } | null>(null);

  const load = useCallback(() => {
    fetch(`/api/redaction?account_id=${ACCOUNT}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setConfig(d.config as RedactionConfig))
      .catch(() => setConfig({ detectors: {}, custom: [] }));
  }, []);
  useEffect(load, [load]);

  const persist = useCallback(async (next: RedactionConfig) => {
    setConfig(next); // optimistic
    await fetch("/api/redaction", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ account_id: ACCOUNT, config: next }),
    }).catch(() => {});
  }, []);

  const toggleDetector = (d: BuiltinDetector) => {
    if (!config) return;
    void persist({ ...config, detectors: { ...config.detectors, [d]: !(config.detectors[d] ?? false) } });
  };

  const saveRule = (rule: RedactionCustomRule, index: number) => {
    if (!config) return;
    const custom = [...config.custom];
    if (index < 0) custom.push(rule);
    else custom[index] = rule;
    void persist({ ...config, custom });
    setEditing(null);
  };

  const deleteRule = (index: number) => {
    if (!config) return;
    void persist({ ...config, custom: config.custom.filter((_, i) => i !== index) });
  };

  return (
    <>
      <ScaffoldSection
        title="Redaction"
        description="Redaction applies to recorded evidence only, before it is hashed. Forwarded traffic is never modified, and no unredacted copy is stored."
      >
        <SettingsCard mode="list">
        {config === null ? (
          <RowSkeleton rows={3} trailing="w-9 rounded-full" />
        ) : (
          BUILTIN_DETECTORS.map((d) => {
            const info = DETECTOR_INFO[d];
            const on = config.detectors[d] ?? false;
            return (
              <StateRow
                key={d}
                mono={false}
                name={info.label}
                meta={info.catches}
                trailing={
                  <Switch checked={on} onChange={() => toggleDetector(d)} label={`Toggle ${info.label}`} />
                }
              />
            );
          })
        )}
        </SettingsCard>
      </ScaffoldSection>

      <ScaffoldSection
        title="Custom patterns"
        description="Redact by key path (e.g. inputs.card or inputs.*.token) or by a regex over string values. Either match redacts."
      >
        <SettingsCard
          mode="list"
          footer={
            <CardFooter helper="Match a key path or a value pattern.">
              <QuietButton
                onClick={() => setEditing({ index: -1, rule: { name: "" } })}
                aria-label="Add custom redaction pattern"
              >
                <Plus size={13} weight="bold" className="mr-1" /> Add pattern
              </QuietButton>
            </CardFooter>
          }
        >
        {config === null ? (
          <RowSkeleton rows={1} trailing="w-16 rounded-lg" />
        ) : config.custom.length === 0 ? (
          <EmptyState>
            <p className="text-[13px] text-muted">
              No custom patterns. The built-in detectors above still apply.
            </p>
          </EmptyState>
        ) : (
          config.custom.map((rule, i) => (
            <StateRow
              key={`${rule.name}-${i}`}
              name={rule.name}
              meta={[rule.target, rule.pattern && `/${rule.pattern}/`].filter(Boolean).join("  ·  ") || "no matcher"}
              trailing={
                <>
                  <StatusChip tone="accent">custom</StatusChip>
                  <QuietButton onClick={() => setEditing({ index: i, rule })} aria-label={`Edit ${rule.name}`}>
                    <PencilSimple size={13} />
                  </QuietButton>
                  <QuietButton onClick={() => deleteRule(i)} aria-label={`Delete ${rule.name}`}>
                    <Trash size={13} />
                  </QuietButton>
                </>
              }
            />
          ))
        )}
        </SettingsCard>
      </ScaffoldSection>

      <RuleSheet
        open={editing !== null}
        rule={editing?.rule ?? null}
        config={config}
        onClose={() => setEditing(null)}
        onSave={(rule) => editing && saveRule(rule, editing.index)}
      />
    </>
  );
}

function RuleSheet({
  open,
  rule,
  config,
  onClose,
  onSave,
}: {
  open: boolean;
  rule: RedactionCustomRule | null;
  config: RedactionConfig | null;
  onClose: () => void;
  onSave: (rule: RedactionCustomRule) => void;
}) {
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [pattern, setPattern] = useState("");
  const [sample, setSample] = useState("");

  useEffect(() => {
    if (open) {
      setName(rule?.name ?? "");
      setTarget(rule?.target ?? "");
      setPattern(rule?.pattern ?? "");
      setSample("");
    }
  }, [open, rule]);

  // Live test: redact the sample against THIS rule only (plus current detectors).
  const draft: RedactionConfig = {
    detectors: config?.detectors ?? {},
    custom: name.trim() ? [{ name: name.trim() || "rule", target: target.trim() || undefined, pattern: pattern.trim() || undefined }] : [],
  };
  const preview = sample ? redactSample(sample, draft) : null;
  const canSave = name.trim().length > 0 && (target.trim().length > 0 || pattern.trim().length > 0);

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="max-w-[480px]">
        <header className="flex shrink-0 items-center justify-between border-b border-border px-5 py-4">
          <SheetTitle className="text-[14px] font-medium text-foreground">
            {rule?.name ? "Edit redaction pattern" : "Add redaction pattern"}
          </SheetTitle>
          <SheetClose
            aria-label="Close"
            className="grid h-7 w-7 place-items-center rounded-lg text-muted outline-none transition-colors duration-150 hover:bg-foreground/5 hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
          >
            ×
          </SheetClose>
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          <Field label="Name" hint="Shown in the audit trail as the redaction type.">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="card number"
              className={inputCls}
            />
          </Field>
          <Field label="Target path" hint="Dotted key-path glob. * matches one segment, ** any depth.">
            <input
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder="inputs.card"
              className={`${inputCls} font-mono`}
            />
          </Field>
          <Field label="Pattern" hint="Optional regex matched against string values. Either match redacts.">
            <input
              value={pattern}
              onChange={(e) => setPattern(e.target.value)}
              placeholder="\\b\\d{16}\\b"
              className={`${inputCls} font-mono`}
            />
          </Field>

          <Field label="Test against a sample" hint="See what this pattern would redact. Nothing is stored.">
            <textarea
              value={sample}
              onChange={(e) => setSample(e.target.value)}
              rows={3}
              placeholder='{"card":"4111 1111 1111 1111"}'
              className={`${inputCls} font-mono resize-none`}
            />
          </Field>
          {preview && (
            <div className="mt-2 rounded-lg border border-border bg-background px-3 py-2.5">
              <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-faint">Result</div>
              <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-secondary">
                {preview.redacted}
              </pre>
              {preview.types.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {preview.types.map((t) => (
                    <StatusChip key={t} tone="accent">
                      {t}
                    </StatusChip>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <CardFooter helper={canSave ? undefined : "Name plus a path or pattern is required."}>
          <button
            type="button"
            disabled={!canSave}
            onClick={() =>
              onSave({
                name: name.trim(),
                target: target.trim() || undefined,
                pattern: pattern.trim() || undefined,
              })
            }
            className="inline-flex h-8 items-center rounded-lg border border-border-strong bg-card px-3 text-[13px] font-medium text-foreground outline-none transition-colors duration-150 hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50"
          >
            Save pattern
          </button>
        </CardFooter>
      </SheetContent>
    </Sheet>
  );
}

const inputCls =
  "mt-1.5 w-full rounded-lg border border-border bg-card px-3 py-2 text-[13px] text-foreground outline-none transition-colors duration-150 placeholder:text-faint focus-visible:border-accent/60 focus-visible:ring-2 focus-visible:ring-accent/30";

/* A loading state shaped like the detector/pattern rows (44px), so data swaps in
 * with no layout shift. */
function RowSkeleton({ rows, trailing }: { rows: number; trailing: string }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex h-11 items-center gap-3 px-3.5">
          <div className="min-w-0 flex-1">
            <Skeleton className="h-3.5 w-40" />
            <Skeleton className="mt-1 h-2.5 w-56" />
          </div>
          <Skeleton className={`h-5 ${trailing}`} />
        </div>
      ))}
    </>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="mb-3 block">
      <span className="text-[13px] font-medium text-secondary">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-muted">{hint}</span>}
    </label>
  );
}

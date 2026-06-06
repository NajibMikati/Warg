"use client";

/*
 * EVIDENCE PANEL — the record detail for one event. Designed to read like a
 * real forensic record (Stripe event / Datadog span), not a generated card stack:
 *
 *   • A real header: the action is the title, agent + time the subtitle, status
 *     the badge — identity first.
 *   • A slim verdict line, not a hero chip.
 *   • The signature element is the HASH CHAIN VISUALIZATION: prev → this rendered
 *     as connected nodes, the current node colored by the verdict. On a tampered
 *     event it expands to STORED vs RECOMPUTED.
 *   • Dense definition rows with hairline dividers; JSON with copy.
 *
 * One calm fade on open (no per-field stagger — that reads "AI demo").
 */

import { useEffect, useState } from "react";
import { Check, ShieldWarning, X, Copy, Robot } from "@phosphor-icons/react";
import {
  Sheet,
  SheetContent,
  SheetClose,
  SheetTitle,
} from "@/components/ui/sheet";
import { StatusBadge, type Status } from "@/components/badges";
import { cn } from "@/lib/utils";
import type { AgentEvent } from "./types";

export function EvidencePanel({
  event,
  valid,
  reason,
  onClose,
  computeHash,
}: {
  event: AgentEvent | null;
  valid: boolean | null;
  reason?: string;
  onClose: () => void;
  computeHash: (event: AgentEvent, prevHash: string | null) => Promise<string>;
}) {
  // Retain the last opened event so the exit animation has content to show.
  const [last, setLast] = useState<AgentEvent | null>(event);
  useEffect(() => {
    if (event) setLast(event);
  }, [event]);

  const [recomputed, setRecomputed] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    setRecomputed(null);
    if (event && valid === false) {
      computeHash(event, event.prev_hash)
        .then((h) => alive && setRecomputed(h))
        .catch(() => {});
    }
    return () => {
      alive = false;
    };
  }, [event, valid, computeHash]);

  if (!last) return null;
  const e = last;
  const policy = (e.outcome as { policy?: Record<string, unknown> })?.policy;

  return (
    <Sheet open={!!event} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="max-w-[520px]">
        {/* Header — identity first */}
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <SheetTitle asChild>
                <code className="rounded-md bg-foreground/[0.06] px-1.5 py-0.5 font-mono text-[13px] font-medium text-foreground">
                  {e.action_type}
                </code>
              </SheetTitle>
              {e.tool_name && (
                <span className="truncate font-mono text-[12px] text-muted">{e.tool_name}</span>
              )}
              <StatusBadge status={e.status as Status} />
            </div>
            <div className="mt-1.5 flex items-center gap-1.5 text-[12px] text-muted">
              <Robot size={13} weight="regular" className="shrink-0" />
              <span className="font-mono">{e.agent_id}</span>
              <span className="text-border-strong">·</span>
              <span className="font-mono tabular-nums">{fmtTime(e.timestamp)}</span>
            </div>
          </div>
          <SheetClose
            aria-label="Close"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted outline-none transition-colors duration-150 hover:bg-foreground/5 hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
          >
            <X size={16} />
          </SheetClose>
        </header>

        <div className="flex-1 animate-fade-up overflow-y-auto px-5 py-4">
          {/* Verdict — a slim line, not a hero chip */}
          <div
            className={cn(
              "flex items-center gap-2.5 rounded-lg border px-3 py-2.5",
              valid === null && "border-border bg-foreground/[0.03] text-muted",
              valid === true && "border-verified/30 bg-verified/[0.08] text-verified",
              valid === false && "border-tampered/40 bg-tampered/[0.08] text-tampered",
            )}
          >
            {valid === null ? (
              <span className="grid h-4 w-4 place-items-center text-current">…</span>
            ) : valid ? (
              <Check size={16} weight="bold" />
            ) : (
              <ShieldWarning size={16} weight="fill" />
            )}
            <span className="text-[13px] font-semibold">
              {valid === null ? "Verifying…" : valid ? "Verified" : "Tampered"}
            </span>
            <span className="text-[12px] opacity-80">
              {valid === null
                ? "recomputing the hash chain"
                : valid
                  ? "hash chain intact"
                  : reason ?? "hash chain broken"}
            </span>
          </div>

          {/* Hash chain — the signature visualization */}
          <Block title="Hash chain">
            <div className="rounded-lg border border-border bg-background p-3.5">
              <ChainRow tag="previous" value={e.prev_hash ?? "∅ genesis"} kind="prev" />
              <ChainRow
                tag="this event"
                value={e.hash ?? "—"}
                kind={valid === false ? "bad" : "good"}
                last
              />
              {valid === false && (
                <div className="mt-2 flex flex-col gap-2 border-t border-border pt-3">
                  <HashCompare tag="stored" value={e.hash} tone="bad" />
                  <HashCompare tag="recomputed" value={recomputed ?? "…"} tone="ok" />
                </div>
              )}
            </div>
          </Block>

          {/* Details — dense definition rows */}
          <Block title="Details">
            <Dl>
              <DlRow k="Authority">
                <span className="font-mono text-[12px]">{e.authority}</span>
              </DlRow>
              {policy ? (
                <DlRow k="Policy">
                  <span className="inline-flex flex-wrap items-center justify-end gap-1.5">
                    <code className="font-mono text-[12px] text-foreground">
                      {String(policy.field)} {String(policy.operator)} {String(policy.threshold)}
                    </code>
                    <span className="rounded-full bg-blocked/15 px-2 py-0.5 text-[11px] font-medium capitalize text-blocked">
                      {String(policy.decision)}
                    </span>
                    {policy.observed !== undefined && (
                      <span className="text-[12px] text-muted">obs {String(policy.observed)}</span>
                    )}
                  </span>
                </DlRow>
              ) : null}
              <DlRow k="Reasoning">
                {e.reasoning ? (
                  <span className="text-[12.5px] leading-relaxed">{e.reasoning}</span>
                ) : (
                  <span className="text-[12px] text-faint">— none captured —</span>
                )}
              </DlRow>
            </Dl>
          </Block>

          {/* Payloads */}
          <JsonBlock title="Inputs" value={e.inputs} />
          <JsonBlock title="Outcome" value={e.outcome} />

          {/* Identifiers */}
          <Block title="Identifiers">
            <Dl>
              <DlRow k="Event" mono copy={e.id}>
                {e.id}
              </DlRow>
              <DlRow k="Session" mono copy={e.session_id}>
                {e.session_id}
              </DlRow>
              <DlRow
                k="Account"
                mono
              >
                {String((e.metadata as { account_id?: string })?.account_id ?? "default")}
              </DlRow>
              <DlRow k="Timestamp" mono>
                {e.timestamp}
              </DlRow>
            </Dl>
          </Block>
        </div>
      </SheetContent>
    </Sheet>
  );
}

/* ── Pieces ──────────────────────────────────────────────────────── */

function Block({
  title,
  children,
  action,
}: {
  title: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <section className="mt-5">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-faint">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

/* One node in the chain: a connector line + a verdict-colored dot. */
function ChainRow({
  tag,
  value,
  kind,
  last,
}: {
  tag: string;
  value: string;
  kind: "prev" | "good" | "bad";
  last?: boolean;
}) {
  const dot =
    kind === "prev"
      ? "border-border-strong bg-card"
      : kind === "bad"
        ? "border-tampered bg-tampered"
        : "border-verified bg-verified";
  return (
    <div className="flex gap-3">
      <div className="flex flex-col items-center">
        <span className={cn("mt-1 h-3 w-3 shrink-0 rounded-full border-2", dot)} />
        {!last && <span className="w-px flex-1 bg-border-strong" />}
      </div>
      <div className={cn("min-w-0", last ? "pb-0" : "pb-4")}>
        <div className="text-[10px] font-medium uppercase tracking-wider text-faint">{tag}</div>
        <div className="mt-0.5 flex items-center gap-1.5">
          <span className="break-all font-mono text-[11.5px] text-foreground">{value}</span>
          {kind !== "prev" || value !== "∅ genesis" ? <CopyBtn text={value} /> : null}
        </div>
      </div>
    </div>
  );
}

function HashCompare({
  tag,
  value,
  tone,
}: {
  tag: string;
  value: string | null;
  tone: "ok" | "bad";
}) {
  return (
    <div className="flex flex-col gap-1 rounded-md border border-border bg-card p-2">
      <span className="text-[10px] uppercase tracking-wider text-muted">{tag}</span>
      <span
        className={cn(
          "break-all font-mono text-[11px]",
          tone === "bad" ? "text-tampered" : "text-verified",
        )}
      >
        {value}
      </span>
    </div>
  );
}

function Dl({ children }: { children: React.ReactNode }) {
  return (
    <div className="divide-y divide-border overflow-hidden rounded-md border border-border">
      {children}
    </div>
  );
}

function DlRow({
  k,
  children,
  mono,
  copy,
}: {
  k: string;
  children: React.ReactNode;
  mono?: boolean;
  copy?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-4 bg-card px-3 py-2">
      <span className="shrink-0 pt-px text-[12px] text-muted">{k}</span>
      <span
        className={cn(
          "flex items-center gap-1.5 text-right text-[12.5px] text-foreground",
          mono && "break-all font-mono text-[12px]",
        )}
      >
        {children}
        {copy && <CopyBtn text={copy} />}
      </span>
    </div>
  );
}

function JsonBlock({ title, value }: { title: string; value: unknown }) {
  const text = JSON.stringify(value ?? null, null, 2);
  return (
    <Block title={title} action={<CopyBtn text={text} />}>
      <pre className="overflow-x-auto rounded-md border border-border bg-background p-3 font-mono text-[11.5px] leading-relaxed text-foreground">
        {text}
      </pre>
    </Block>
  );
}

function CopyBtn({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      aria-label="Copy"
      onClick={() => {
        navigator.clipboard?.writeText(text).then(
          () => {
            setDone(true);
            setTimeout(() => setDone(false), 1200);
          },
          () => {},
        );
      }}
      className="grid h-5 w-5 shrink-0 place-items-center rounded text-faint outline-none transition-colors duration-150 hover:bg-foreground/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/40"
    >
      {done ? <Check size={12} weight="bold" className="text-verified" /> : <Copy size={12} />}
    </button>
  );
}

function fmtTime(ts: string): string {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return ts;
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

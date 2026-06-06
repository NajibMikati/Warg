"use client";

/*
 * EVIDENCE PANEL — the hero slide-in. Sections stagger in on open. The integrity
 * verdict is the signature element: on a tampered event it shows STORED vs
 * RECOMPUTED hash. We retain the last event during the close animation so the
 * panel can play its exit instead of vanishing.
 */

import { useEffect, useState } from "react";
import { Check, ShieldAlert, X } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetClose,
  SheetTitle,
} from "@/components/ui/sheet";
import { StatusBadge, type Status } from "@/components/badges";
import { cn } from "@/lib/utils";
import type { AgentEvent } from "./page";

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
  let section = 0;
  const delay = () => ({ animationDelay: `${section++ * 35}ms` });

  return (
    <Sheet open={!!event} onOpenChange={(o) => !o && onClose()}>
      <SheetContent>
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-border px-5">
          <SheetTitle className="text-[13px] font-semibold uppercase tracking-wider text-muted">
            Evidence
          </SheetTitle>
          <SheetClose
            aria-label="Close"
            className="grid h-7 w-7 place-items-center rounded-md text-muted outline-none transition-[background-color,color,transform] duration-150 ease-out hover:bg-foreground/5 hover:text-foreground active:scale-[0.95] focus-visible:ring-2 focus-visible:ring-primary/40 motion-reduce:active:scale-100"
          >
            <X className="h-4 w-4" strokeWidth={2} />
          </SheetClose>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {/* Verdict — the signature element */}
          <div
            className={cn(
              "flex animate-fade-up items-center gap-3 rounded-lg border p-3.5",
              valid === null && "border-border bg-foreground/[0.03] text-muted",
              valid === true && "border-verified/30 bg-verified/10 text-verified",
              valid === false && "border-tampered/40 bg-tampered/10 text-tampered",
            )}
            style={delay()}
          >
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-foreground/[0.06]">
              {valid === null ? (
                <span className="text-current">…</span>
              ) : valid ? (
                <Check className="h-5 w-5" strokeWidth={2.5} />
              ) : (
                <ShieldAlert className="h-5 w-5" strokeWidth={2.5} />
              )}
            </span>
            <div>
              <div className="text-[14px] font-semibold">
                {valid === null ? "Verifying…" : valid ? "Verified" : "Tampered"}
              </div>
              <div className="text-[12px] opacity-80">
                {valid === null
                  ? "Recomputing the hash chain"
                  : valid
                    ? "Hash chain intact — content untampered"
                    : reason ?? "Hash chain broken"}
              </div>
            </div>
          </div>

          {valid === false && (
            <Field label="Hash mismatch" style={delay()}>
              <div className="flex flex-col gap-2">
                <HashCompare tag="stored" value={e.hash} tone="bad" />
                <HashCompare tag="recomputed" value={recomputed ?? "…"} tone="ok" />
              </div>
            </Field>
          )}

          {policy && (
            <Field label="Policy" style={delay()}>
              <div className="flex flex-wrap items-center gap-2 rounded-md border border-blocked/30 bg-blocked/10 px-2.5 py-2">
                <code className="font-mono text-[12px] text-foreground">
                  {String(policy.field)} {String(policy.operator)} {String(policy.threshold)}
                </code>
                <span className="rounded-full bg-blocked/15 px-2 py-0.5 text-[11px] font-medium capitalize text-blocked">
                  {String(policy.decision)}
                </span>
                {policy.observed !== undefined && (
                  <span className="text-[12px] text-muted">
                    observed {String(policy.observed)}
                  </span>
                )}
              </div>
            </Field>
          )}

          <Field label="Action" style={delay()}>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center rounded-md bg-foreground/5 px-1.5 py-0.5 font-mono text-[11px]">
                {e.action_type}
              </span>
              {e.tool_name && (
                <span className="font-mono text-[12px] text-muted">{e.tool_name}</span>
              )}
            </div>
          </Field>

          <Field label="Authority" style={delay()}>
            <span className="font-mono text-[12px]">{e.authority}</span>
          </Field>

          <Field label="Status" style={delay()}>
            <StatusBadge status={e.status as Status} />
          </Field>

          <Field label="Reasoning" style={delay()}>
            {e.reasoning ? (
              <p className="text-[13px] leading-relaxed">{e.reasoning}</p>
            ) : (
              <span className="text-[12px] text-muted">— none captured —</span>
            )}
          </Field>

          <Field label="Inputs" style={delay()}>
            <Json value={e.inputs} />
          </Field>

          <Field label="Outcome" style={delay()}>
            <Json value={e.outcome} />
          </Field>

          <Field label="Chain" style={delay()}>
            <div className="flex flex-col gap-1.5">
              <HashRow label="prev" value={e.prev_hash} />
              <HashRow label="hash" value={e.hash} />
            </div>
          </Field>

          <Field label="Identifiers" style={delay()}>
            <div className="flex flex-col gap-1.5">
              <IdRow k="event" v={e.id} />
              <IdRow k="session" v={e.session_id} />
              <IdRow
                k="account"
                v={String((e.metadata as { account_id?: string })?.account_id ?? "default")}
              />
              <IdRow k="time" v={e.timestamp} />
            </div>
          </Field>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function Field({
  label,
  children,
  style,
}: {
  label: string;
  children: React.ReactNode;
  style?: React.CSSProperties;
}) {
  return (
    <div className="mt-4 animate-fade-up" style={style}>
      <div className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted">
        {label}
      </div>
      {children}
    </div>
  );
}

function Json({ value }: { value: unknown }) {
  return (
    <pre className="overflow-x-auto rounded-md border border-border bg-background p-2.5 font-mono text-[11.5px] leading-relaxed">
      {JSON.stringify(value, null, 2)}
    </pre>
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
    <div className="flex flex-col gap-1 rounded-md border border-border bg-background p-2">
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

function HashRow({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-10 shrink-0 text-[11px] text-muted">{label}</span>
      <span className="break-all font-mono text-[11.5px]">{value ?? "∅ genesis"}</span>
    </div>
  );
}

function IdRow({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-14 shrink-0 text-[11px] text-muted">{k}</span>
      <span className="break-all font-mono text-[11.5px]">{v}</span>
    </div>
  );
}

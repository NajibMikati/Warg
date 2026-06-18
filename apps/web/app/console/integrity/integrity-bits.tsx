"use client";

/*
 * Integrity presentational pieces — the signing-key CodeBlock and the
 * checkpoint row. Extracted from the Integrity page so the console and the
 * marketing product page render the SAME surfaces.
 */

import { useState } from "react";
import { cn } from "@/lib/utils";

export interface Checkpoint {
  id: string;
  created_at: string;
  root_hash: string;
  session_count: number;
  event_count: number;
  published: boolean;
  publish_status: string | null;
}

/* Labelled, copyable code block (matches the settings grammar). White surface,
 * thin border, label + copy header — warg's only code-box treatment. */
export function CodeBlock({ label, code }: { label: string; code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="overflow-hidden rounded-md border border-border bg-card">
      <div className="flex h-9 items-center justify-between border-b border-border bg-surface/50 px-3">
        <span className="font-mono text-[11px] text-faint">{label}</span>
        <button
          type="button"
          aria-label="Copy public key"
          onClick={() => {
            navigator.clipboard?.writeText(code).then(
              () => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1200);
              },
              () => {},
            );
          }}
          className="rounded px-1.5 py-0.5 text-[11px] text-faint outline-none transition-colors duration-150 hover:bg-foreground/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="overflow-x-auto px-3 py-2.5 font-mono text-[11.5px] leading-relaxed text-foreground">{code}</pre>
    </div>
  );
}

export function CheckpointRow({ cp }: { cp: Checkpoint }) {
  return (
    <div className="flex items-center gap-3 px-4 py-2.5">
      <span className={cn("h-2 w-2 shrink-0 rounded-full", cp.published ? "bg-verified" : "bg-muted/50")} />
      <span className="font-mono text-[12px] tabular-nums text-foreground">{cp.root_hash.slice(0, 16)}…</span>
      <span className="truncate text-[12px] tabular-nums text-muted">
        {fmtCheckpointTime(cp.created_at)} · {cp.session_count} sessions · {cp.event_count.toLocaleString()} events
      </span>
      <span
        className={
          cp.published
            ? "ml-auto shrink-0 rounded-full border border-verified/30 bg-verified/10 px-2 py-0.5 text-[11px] font-medium text-verified"
            : "ml-auto shrink-0 rounded-full border border-border bg-foreground/[0.04] px-2 py-0.5 text-[11px] font-medium text-muted"
        }
      >
        {cp.published ? "anchored" : (cp.publish_status ?? "internal")}
      </span>
    </div>
  );
}

export function fmtCheckpointTime(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString(undefined, { month: "short", day: "numeric" })} ${d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", hour12: false })}`;
}

"use client";

/*
 * Hash-chain visualization pieces — the ChainRow (a connected node in the
 * prev → this spine, colored by verdict), the HashCompare (stored vs recomputed
 * fork), and the CopyBtn they use. Extracted from evidence-panel.tsx so the
 * console record detail and the marketing Integrity page render the SAME
 * signature element.
 */

import { useState } from "react";
import { Check, Copy } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

/* One node in the chain: a connector line + a verdict-colored dot. */
export function ChainRow({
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
          {kind !== "prev" || value !== "genesis" ? <CopyBtn text={value} /> : null}
        </div>
      </div>
    </div>
  );
}

export function HashCompare({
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
      <span className={cn("break-all font-mono text-[11px]", tone === "bad" ? "text-tampered" : "text-verified")}>
        {value}
      </span>
    </div>
  );
}

export function CopyBtn({ text }: { text: string }) {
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
      className="grid h-5 w-5 shrink-0 place-items-center rounded text-faint outline-none transition-colors duration-150 hover:bg-foreground/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
    >
      {done ? <Check size={12} weight="bold" className="text-verified" /> : <Copy size={12} />}
    </button>
  );
}

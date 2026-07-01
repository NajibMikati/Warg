"use client";

import { useState } from "react";
import { Check, Copy } from "@phosphor-icons/react";

/** A read-only value with a copy button. */
export function CopyField({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center gap-2 rounded-control bg-inset py-1 pl-2.5 pr-1">
      <code className="flex-1 truncate font-mono text-[13px] text-secondary">{value}</code>
      <button
        type="button"
        aria-label={copied ? "Copied" : "Copy"}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 1000);
          } catch {
            /* clipboard unavailable */
          }
        }}
        className="ui-tap inline-flex h-6 shrink-0 items-center gap-1 rounded-control px-1.5 text-[12px] font-medium text-muted outline-none [@media(hover:hover)and(pointer:fine)]:hover:bg-foreground/[0.05] [@media(hover:hover)and(pointer:fine)]:hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
      >
        {copied ? (
          <Check size={13} weight="bold" className="text-verified" />
        ) : (
          <Copy size={13} />
        )}
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

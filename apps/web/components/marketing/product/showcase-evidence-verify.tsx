"use client";

/*
 * EVIDENCE VERIFY SHOWCASE — the export bundle (apps/web/app/console/export-sheet.tsx)
 * plus its payoff: the zero-dependency verify.mjs re-checking everything offline.
 * Not interactive — on a loop the export resolves, then the terminal types the
 * three checks (file hashes, manifest signature, hash chains) to VERIFIED.
 */

import { Check, FileZip } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { ShowcaseFrame, useInViewOnce, useLoopedPhases, useReduce } from "./primitives";

const LINES: { text: string; tone?: "ok" | "result" }[] = [
  { text: "$ unzip warg-evidence.zip && node verify.mjs" },
  { text: "checking file hashes (manifest.json) … ok · 9 files", tone: "ok" },
  { text: "checking manifest signature … ok · Ed25519 · wk_8a3f", tone: "ok" },
  { text: "checking hash chains (events.jsonl) … ok · 12/12 sessions", tone: "ok" },
  { text: "RESULT: VERIFIED — file hashes, manifest signature, and hash chains all check out.", tone: "result" },
];

export function EvidenceVerifyShowcase() {
  const reduce = useReduce();
  const { ref, inView } = useInViewOnce<HTMLDivElement>();
  const phase = useLoopedPhases(inView, [900, 700, 700, 700, 700, 3000], reduce);
  const revealed = reduce ? LINES.length : Math.min(phase, LINES.length);

  return (
    <div ref={ref}>
      <ShowcaseFrame>
        <div className="flex h-11 items-center border-b border-border bg-surface px-4">
          <span className="text-[13px] font-medium text-foreground">Export evidence</span>
        </div>

        {/* Ready card */}
        <div className="bg-background px-4 py-4">
          <div className="flex items-center gap-3 rounded-lg border border-border bg-card p-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-md border border-border bg-inset text-accent">
              <FileZip size={18} />
            </span>
            <div className="min-w-0">
              <div className="text-[13px] text-foreground">
                <span className="font-medium tabular-nums">4,471</span> events bundled.
              </div>
              <div className="truncate font-mono text-[11.5px] text-accent">warg-evidence-default-2026-05-17-2026-06-17.zip</div>
            </div>
            <span className="ml-auto shrink-0 text-[11px] text-faint">signed manifest</span>
          </div>
          <p className="mt-2 text-[12px] text-muted">Unzip, then run <code className="font-mono text-foreground">node verify.mjs</code> to verify it independently.</p>

          {/* Terminal */}
          <div className="mt-3 overflow-hidden rounded-lg border border-border bg-[#0d0f14]">
            <div className="flex h-7 items-center gap-1.5 border-b border-white/[0.06] px-3">
              <span className="h-2 w-2 rounded-full bg-white/15" />
              <span className="h-2 w-2 rounded-full bg-white/15" />
              <span className="h-2 w-2 rounded-full bg-white/15" />
              <span className="ml-2 font-mono text-[10px] text-white/30">verify.mjs</span>
            </div>
            <div className="space-y-1 px-3 py-3 font-mono text-[11.5px] leading-relaxed">
              {LINES.map((l, i) => (
                <div
                  key={i}
                  className={cn(
                    "flex items-center gap-1.5 transition-opacity duration-300",
                    i >= revealed && "opacity-0",
                    l.tone === "result" ? "text-[#5ad19a]" : l.tone === "ok" ? "text-white/70" : "text-white/45",
                  )}
                >
                  {l.tone === "ok" && <Check size={12} weight="bold" className="shrink-0 text-[#5ad19a]" />}
                  <span className={l.tone === "result" ? "font-semibold" : undefined}>{l.text}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </ShowcaseFrame>
    </div>
  );
}

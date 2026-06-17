"use client";

/*
 * EXPORT SHEET — generate the Article 12 evidence bundle. The zip is built
 * server-side by POST /api/export; full sessions, recomputed verification,
 * signed manifest, verify.mjs inside.
 *
 * One home, two entry points that read as the same artifact:
 *   · Integrity (context="evidence") — the canonical evidence pack.
 *   · Activity  (context="events")   — the SAME pack, pre-scoped to the agents
 *     you are currently filtering, so it reads as "export this view".
 */

import { useState } from "react";
import { Check, DownloadSimple, Warning, X } from "@phosphor-icons/react";
import { Sheet, SheetContent, SheetTitle, SheetClose } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";

const day = (d: Date) => d.toISOString().slice(0, 10);

export function ExportSheet({
  agents,
  onClose,
  context = "evidence",
  defaultAgents = [],
}: {
  agents: string[];
  onClose: () => void;
  context?: "evidence" | "events";
  defaultAgents?: string[];
}) {
  const scoped = context === "events" && defaultAgents.length > 0;
  const [selected, setSelected] = useState<string[]>(defaultAgents);
  const [from, setFrom] = useState(() => day(new Date(Date.now() - 30 * 86_400_000)));
  const [to, setTo] = useState(() => day(new Date()));
  const [generating, setGenerating] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ready, setReady] = useState<{ url: string; filename: string; events: string } | null>(
    null,
  );

  const toggle = (agent: string) =>
    setSelected((prev) =>
      prev.includes(agent) ? prev.filter((a) => a !== agent) : [...prev, agent],
    );

  const generate = async () => {
    setGenerating(true);
    setErr(null);
    if (ready) URL.revokeObjectURL(ready.url);
    setReady(null);
    try {
      const res = await fetch("/api/export", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          account_id: ACCOUNT,
          agent_ids: selected.length > 0 ? selected : undefined,
          from: `${from}T00:00:00.000Z`,
          to: `${to}T23:59:59.999Z`,
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setErr(d.message ?? "Export failed.");
        return;
      }
      const blob = await res.blob();
      const disposition = res.headers.get("content-disposition") ?? "";
      const filename = /filename="([^"]+)"/.exec(disposition)?.[1] ?? "warg-evidence.zip";
      setReady({
        url: URL.createObjectURL(blob),
        filename,
        events: res.headers.get("x-warg-events") ?? "0",
      });
    } catch {
      setErr("Export failed.");
    } finally {
      setGenerating(false);
    }
  };

  const inputCls =
    "h-9 w-full rounded-md border border-border bg-inset px-2.5 font-mono text-[12px] text-foreground outline-none focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30";

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="max-w-[480px]">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-5 py-4">
          <SheetTitle asChild>
            <h2 className="text-[14px] font-semibold text-foreground">Export evidence</h2>
          </SheetTitle>
          <SheetClose
            aria-label="Close"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted outline-none transition-colors duration-150 hover:bg-foreground/5 hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
          >
            <X size={16} />
          </SheetClose>
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {scoped && (
            <p className="mb-3 rounded-md border border-accent/30 bg-accent/[0.06] px-3 py-2 text-[12px] leading-relaxed text-accent">
              Pre-scoped to the agents in your current Activity filter. Adjust the range or agents
              below before generating.
            </p>
          )}
          <p className="text-[12.5px] leading-relaxed text-muted">
            One zip with every matching session in chain order, recomputed verification, the
            decision and reversal logs, a signed manifest, and a zero-dependency verify.mjs.
            Verifiable without warg.
          </p>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <div>
              <label className="text-[12px] font-medium text-foreground">From</label>
              <input
                type="date"
                value={from}
                max={to}
                onChange={(e) => setFrom(e.target.value)}
                className={cn(inputCls, "mt-1.5")}
              />
            </div>
            <div>
              <label className="text-[12px] font-medium text-foreground">To</label>
              <input
                type="date"
                value={to}
                min={from}
                onChange={(e) => setTo(e.target.value)}
                className={cn(inputCls, "mt-1.5")}
              />
            </div>
          </div>

          <div className="mt-4">
            <span className="text-[12px] font-medium text-foreground">Agents</span>
            <p className="mt-0.5 text-[12px] text-muted">
              None selected exports every agent. Sessions are always exported whole.
            </p>
            <div className="mt-2 flex max-h-56 flex-col gap-0.5 overflow-y-auto rounded-md border border-border bg-background p-1.5">
              {agents.length === 0 ? (
                <span className="px-1.5 py-1 text-[12px] text-faint">No agents yet</span>
              ) : (
                agents.map((agent) => {
                  const on = selected.includes(agent);
                  return (
                    <button
                      key={agent}
                      type="button"
                      onClick={() => toggle(agent)}
                      className={cn(
                        "flex items-center justify-between gap-2 rounded px-2 py-1.5 text-left outline-none transition-colors duration-150 hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-accent/50",
                        on && "bg-accent/[0.07]",
                      )}
                    >
                      <code className="truncate font-mono text-[12px] text-foreground">{agent}</code>
                      {on && <Check size={13} weight="bold" className="shrink-0 text-accent" />}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {generating && (
            <div className="mt-4 flex flex-col gap-2">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-3 w-2/3" />
            </div>
          )}

          {!generating && ready && (
            <div className="mt-4 flex flex-col gap-2 rounded-md border border-border bg-background p-3">
              <span className="text-[12px] text-muted">{ready.events} events bundled.</span>
              <a
                href={ready.url}
                download={ready.filename}
                className="inline-flex w-fit items-center gap-1.5 rounded-md border border-border-strong bg-card px-3 py-1.5 font-mono text-[12px] text-foreground outline-none transition-colors duration-150 hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-accent/50"
              >
                <DownloadSimple size={14} weight="bold" />
                {ready.filename}
              </a>
              <span className="text-[12px] text-faint">
                Unzip, then run <code className="font-mono">node verify.mjs</code> to verify it
                independently.
              </span>
            </div>
          )}

          {err && (
            <p className="mt-3 flex items-start gap-1.5 text-[12px] text-tampered">
              <Warning size={13} weight="fill" className="mt-px shrink-0" /> {err}
            </p>
          )}
        </div>

        <footer className="flex shrink-0 items-center justify-end gap-2 border-t border-border px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 items-center rounded-md border border-border bg-card px-3.5 text-[12.5px] text-muted outline-none transition-colors duration-150 hover:border-border-strong hover:text-foreground"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => void generate()}
            disabled={generating}
            className="inline-flex h-8 items-center rounded-md bg-accent px-3.5 text-[12.5px] font-medium text-white outline-none transition-colors duration-150 hover:bg-accent-hover focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-60"
          >
            {generating ? "Generating…" : "Generate"}
          </button>
        </footer>
      </SheetContent>
    </Sheet>
  );
}

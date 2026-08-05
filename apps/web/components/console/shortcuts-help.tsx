"use client";

/*
 * ShortcutsHelp — press `?` anywhere in the console for the keyboard map.
 * The discoverability half of the triage system: useListNav gave every list
 * the same gesture; this teaches it. Static content, one Radix dialog, no
 * per-page wiring. Suppressed while typing or when a dialog already owns
 * the focus (so `?` typed into search stays a question mark).
 */

import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

const GROUPS: { title: string; rows: [keys: string[], what: string][] }[] = [
  {
    title: "Lists",
    rows: [
      [["↓", "j"], "Next row"],
      [["↑", "k"], "Previous row"],
      [["Esc"], "Clear selection"],
    ],
  },
  {
    title: "Approvals",
    rows: [
      [["x"], "Select for bulk decision"],
      [["Esc"], "Clear ticks, then selection"],
    ],
  },
  {
    title: "Everywhere",
    rows: [
      [["⌘", "K"], "Search & commands"],
      [["?"], "This help"],
    ],
  },
];

export function ShortcutsHelp() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "?" || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (!open && document.querySelector('[role="dialog"][data-state="open"]')) return;
      e.preventDefault();
      setOpen((o) => !o);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-[400px]">
        <div className="border-b border-border px-5 py-4">
          <DialogTitle asChild>
            <h2 className="text-[14px] font-medium text-foreground">Keyboard shortcuts</h2>
          </DialogTitle>
          <p className="mt-0.5 text-[12.5px] text-muted">
            One grammar on every list; deciding always stays a click.
          </p>
        </div>
        <div className="flex flex-col gap-5 px-5 py-4">
          {GROUPS.map((g) => (
            <section key={g.title}>
              <h3 className="mb-2 text-[11px] font-medium uppercase tracking-wide text-faint">
                {g.title}
              </h3>
              <dl className="flex flex-col gap-1.5">
                {g.rows.map(([keys, what]) => (
                  <div key={what} className="flex items-center justify-between gap-4">
                    <dt className="text-[13px] text-secondary">{what}</dt>
                    <dd className="flex shrink-0 items-center gap-1">
                      {keys.map((k) => (
                        <kbd
                          key={k}
                          className="grid h-[22px] min-w-[22px] place-items-center rounded-[5px] border border-border bg-inset px-1.5 font-sans text-[11.5px] text-secondary"
                        >
                          {k}
                        </kbd>
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

"use client";

import { useEffect } from "react";
import { ChatCircleDots } from "@phosphor-icons/react";
import { useSearchContext } from "fumadocs-ui/provider";

/*
 * Ask AI, mounted into Fumadocs' real navbar as a custom link item (see
 * app/docs/layout.tsx links[]). Search itself is the framework's built-in
 * navbar search box; Ask AI opens the same dialog and is bound to the shortcut
 * Composio uses (Cmd/Ctrl+I). Until a docs answer model is wired, Ask AI opens
 * the searchable index.
 */
function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] leading-none text-muted">
      {children}
    </kbd>
  );
}

export function AskAI() {
  const { setOpenSearch } = useSearchContext();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "i") {
        e.preventDefault();
        setOpenSearch(true);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [setOpenSearch]);

  return (
    <button
      type="button"
      onClick={() => setOpenSearch(true)}
      className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-accent/25 bg-accent/[0.06] px-3 text-[13px] font-medium text-accent transition-colors duration-150 hover:bg-accent/[0.12]"
    >
      <ChatCircleDots size={15} weight="duotone" />
      Ask AI
      <span className="hidden items-center gap-0.5 lg:inline-flex">
        <Kbd>⌘</Kbd>
        <Kbd>I</Kbd>
      </span>
    </button>
  );
}

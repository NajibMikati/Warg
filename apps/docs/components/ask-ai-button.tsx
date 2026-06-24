"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Search, MessageSquare } from "lucide-react";
import { useSearchContext } from "fumadocs-ui/contexts/search";
import { useTranslations } from "@fuma-translate/react";

/* Ported from Composio's components/ask-ai-button.tsx. Composio's button opens a
   Decimal AI widget; warg has no such widget yet, so "Ask AI" opens the search
   dialog for now (the structure, placement, and ⌘I shortcut stay identical and
   can be repointed at a real assistant later). */
function openAskAI(setOpenSearch: (open: boolean) => void) {
  setOpenSearch(true);
}

function detectMac(): boolean {
  try {
    if ("userAgentData" in navigator) {
      const platform = (
        navigator as Navigator & { userAgentData?: { platform?: string } }
      ).userAgentData?.platform;
      if (platform) return platform === "macOS";
    }
    return /mac/i.test(navigator.platform);
  } catch {
    return true;
  }
}

function useIsMac() {
  return useSyncExternalStore(
    () => () => {},
    detectMac,
    () => true,
  );
}

function useAskAIShortcut(setOpenSearch: (open: boolean) => void) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "i") {
        e.preventDefault();
        openAskAI(setOpenSearch);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [setOpenSearch]);
}

/** Desktop: search bar + Ask AI button side by side */
export function SearchAndAskAI() {
  const { enabled, hotKey, setOpenSearch } = useSearchContext();
  const t = useTranslations({ note: "search trigger" });
  useAskAIShortcut(setOpenSearch);
  const isMac = useIsMac();

  return (
    <>
      {enabled && (
        <button
          type="button"
          data-search-full=""
          className="inline-flex items-center gap-2 rounded-none border bg-fd-secondary/50 p-1.5 ps-2.5 text-sm text-fd-muted-foreground transition-colors hover:bg-fd-accent hover:text-fd-accent-foreground w-full max-w-[240px]"
          onClick={() => setOpenSearch(true)}
        >
          <Search className="size-4" />
          {t("Search")}
          <div className="ms-auto inline-flex gap-0.5">
            {hotKey.map((k, i) => (
              <kbd key={i} className="rounded-md border bg-fd-background px-1.5">
                {k.display}
              </kbd>
            ))}
          </div>
        </button>
      )}
      <button
        type="button"
        onClick={() => openAskAI(setOpenSearch)}
        className="inline-flex items-center gap-2 rounded-lg border border-[var(--warg-accent)]/20 bg-[var(--warg-accent)]/5 p-1.5 ps-2.5 text-sm text-[var(--warg-accent)] transition-colors hover:bg-[var(--warg-accent)]/10 shrink-0"
      >
        Ask AI
        <div className="hidden lg:inline-flex gap-0.5">
          <kbd className="rounded-md border bg-fd-background px-1.5">
            {isMac ? "⌘" : "Ctrl"}
          </kbd>
          <kbd className="rounded-md border bg-fd-background px-1.5">I</kbd>
        </div>
      </button>
    </>
  );
}

/** Mobile: search icon + Ask AI icon, shown below lg breakpoint */
export function SearchAndAskAIMobile() {
  const { enabled, setOpenSearch } = useSearchContext();

  return (
    <>
      {enabled && (
        <button
          type="button"
          data-search=""
          aria-label="Open Search"
          className="inline-flex items-center justify-center rounded-md p-2 text-sm font-medium transition-colors duration-100 hover:bg-fd-accent hover:text-fd-accent-foreground"
          onClick={() => setOpenSearch(true)}
        >
          <Search className="size-4.5" />
        </button>
      )}
      <button
        type="button"
        aria-label="Ask AI"
        onClick={() => openAskAI(setOpenSearch)}
        className="inline-flex items-center justify-center rounded-md p-2 text-sm font-medium transition-colors duration-100 hover:bg-fd-accent hover:text-fd-accent-foreground"
      >
        <MessageSquare className="size-4.5" />
      </button>
    </>
  );
}

"use client";

/*
 * useListNav — the console's shared keyboard-triage gesture for list + rail
 * surfaces: ↓/j selects the next row, ↑/k the previous, Esc clears. One
 * grammar everywhere (Activity, Runs detail, Approvals, Rules, Reversals,
 * Checkpoints, Trust tiers), so the hands never relearn per page.
 *
 * Suppressed while typing (inputs/textareas/contenteditable) and while a
 * dialog owns the focus. `ids` must be the VISIBLE order — pass the filtered
 * list, not the raw one, so the walk matches the screen.
 */

import { useEffect } from "react";

export function useListNav({
  ids,
  selectedId,
  onSelect,
  onClear,
}: {
  ids: string[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onClear?: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      if (document.querySelector('[role="dialog"][data-state="open"]')) return;
      if (e.key === "ArrowDown" || e.key === "j" || e.key === "ArrowUp" || e.key === "k") {
        if (ids.length === 0) return;
        e.preventDefault();
        const idx = selectedId ? ids.indexOf(selectedId) : -1;
        const down = e.key === "ArrowDown" || e.key === "j";
        const next =
          idx < 0 ? (down ? 0 : ids.length - 1) : Math.min(ids.length - 1, Math.max(0, idx + (down ? 1 : -1)));
        onSelect(ids[next]);
      } else if (e.key === "Escape" && selectedId && onClear) {
        onClear();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ids, selectedId, onSelect, onClear]);
}

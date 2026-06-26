/*
 * The single highlight token (DESIGN.md §4, PRIMITIVES.md §2, LINEAR-FORENSICS.md §3).
 * ONE inset wash drives hover/selected across Menu rows, Segmented active segment, and
 * list rows. Centralized so "one highlight" is enforced in code, not copy-pasted per
 * component. Tailwind JIT scans these literal strings, so importing them is safe.
 *
 * Tiers (by persistence, not by component):
 *   hover / active-descendant → bg-foreground/[0.04]   (transient pointer/keyboard focus)
 *   selected (transient)      → bg-accent/[0.06]        (menu choice, segmented active)
 *   selected (persistent)     → bg-accent/[0.08]        (list row beside a detail pane)
 */

/** Hover / cmdk active-descendant wash (plain class). */
export const HOVER_WASH = "bg-foreground/[0.04]";

/** Hover wash as a cmdk `data-[selected]` variant (one literal for JIT). */
export const HOVER_WASH_ACTIVE = "data-[selected=true]:bg-foreground/[0.04]";

/** Transient selected wash — menu choice, segmented active segment. */
export const SELECTED_WASH = "bg-accent/[0.06]";

/** Persistent selected wash — list row beside a detail pane (stronger; pairs with edge). */
export const SELECTED_WASH_PERSISTENT = "bg-accent/[0.08]";

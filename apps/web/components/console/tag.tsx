/*
 * Tag — the hue-coded category label (PRIMITIVES §expressive layer).
 *
 * The one sanctioned use of color-as-identity: a CATEGORY (an action type, a
 * connector family, a label) gets a soft pastel plate + matching ink so the eye
 * can group rows without reading them — the Attio/Linear label idiom. Rules:
 *
 *   • Pastel plates only (the --plate-… / --ink-… pairs), NEVER the status hues —
 *     green/red/amber stay reserved for verdicts (DESIGN §4). Identity, not health.
 *   • The hue is DETERMINISTIC from the string (same token → same hue everywhere,
 *     across pages and sessions) — color that moves around is decoration.
 *   • One tag per row, at most. A row of five colored chips is a carnival.
 *   • Code tokens inside a tag keep mono (`issue_refund` is still code).
 */

import { cn } from "@/lib/utils";

export const TAG_HUES = ["indigo", "mint", "sky", "rose"] as const;
export type TagHue = (typeof TAG_HUES)[number];

/* The HASH pool excludes rose AND amber: rose is red-adjacent (reads as a
 * warning), and amber's pastel plate reads BEIGE — banned from the console
 * palette outright. Cool hues only; rose stays for the explicit `hue` prop. */
const HASH_HUES = ["indigo", "mint", "sky"] as const satisfies readonly TagHue[];

/** Deterministic hue from any string — FNV-1a, stable across sessions. */
export function tagHue(key: string): TagHue {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return HASH_HUES[(h >>> 0) % HASH_HUES.length];
}

export function Tag({
  children,
  hue,
  mono = false,
  className,
}: {
  children: React.ReactNode;
  /** Omit to derive deterministically from the text content (string children only). */
  hue?: TagHue;
  /** Set when the tag wraps a literal code token (action types, event names). */
  mono?: boolean;
  className?: string;
}) {
  const resolved = hue ?? (typeof children === "string" ? tagHue(children) : "indigo");
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center rounded-control px-1.5 py-px text-[11px] font-medium leading-[18px]",
        mono && "font-mono text-[10.5px]",
        className,
      )}
      style={{
        backgroundColor: `var(--plate-${resolved})`,
        color: `var(--ink-${resolved})`,
      }}
    >
      <span className="truncate">{children}</span>
    </span>
  );
}

/*
 * Warg wordmark — the canonical "// warg" lockup.
 *
 * REUSE INTENT: this is the single source of truth for the brand mark in chrome.
 * The DOCS navbar (theme.config.tsx) renders <WargWordmark docs />. The future
 * LANDING PAGE navbar should render the SAME <WargWordmark /> (without the DOCS
 * label) at the SAME nav height (WARG_NAV_HEIGHT) so docs and marketing read as
 * one product: docs navbar = landing navbar + "DOCS" label, minus marketing
 * dropdowns. Keep them in lockstep by importing from here rather than re-styling.
 *
 * Styling is INLINE (not Tailwind) on purpose: the docs run on Nextra's CSS (no
 * Tailwind in the Pages Router), while the app runs on Tailwind. Inline styles are
 * the common denominator that guarantees an identical mark in both contexts.
 */

const INDIGO = "#5b5bd6"; // matches the console --accent

/** Shared nav height (px). Supabase-ish thin header; reuse for the landing nav. */
export const WARG_NAV_HEIGHT = 52;

export function WargWordmark({ docs = false }: { docs?: boolean }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
      <span
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 4,
          fontFamily:
            "var(--font-mono, ui-monospace, SFMono-Regular, Menlo, monospace)",
          fontSize: 16,
          fontWeight: 600,
          letterSpacing: "-0.015em",
        }}
      >
        <span style={{ color: INDIGO, fontWeight: 700 }}>//</span>
        <span>warg</span>
      </span>
      {docs && (
        <span
          style={{
            fontSize: 10,
            fontWeight: 700,
            letterSpacing: "0.09em",
            textTransform: "uppercase",
            color: INDIGO,
            background: "rgba(91,91,214,0.10)",
            borderRadius: 4,
            padding: "2px 6px",
            lineHeight: 1.2,
          }}
        >
          Docs
        </span>
      )}
    </span>
  );
}

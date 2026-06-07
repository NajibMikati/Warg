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

/** Shared nav height (px). Supabase-ish thin header; matches the docs navbar
 * (--nextra-navbar-height) so the mark sits flush. Reuse for the landing nav. */
export const WARG_NAV_HEIGHT = 56;

export function WargWordmark({ docs = false }: { docs?: boolean }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 8,
        fontFamily:
          "var(--font-mono, 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace)",
        fontSize: 15,
        fontWeight: 600,
        letterSpacing: "-0.015em",
      }}
    >
      <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
        <span style={{ color: INDIGO, fontWeight: 700 }}>//</span>
        <span>warg</span>
      </span>
      {docs && (
        <>
          {/* A thin breadcrumb separator + plain "docs" — mirrors the console
              top bar ("// warg / …"), no boxed badge. */}
          <span style={{ color: "var(--w-faint, #B4B9C2)", fontWeight: 400 }}>/</span>
          <span style={{ color: "var(--w-muted, #8A909A)", fontWeight: 500 }}>docs</span>
        </>
      )}
    </span>
  );
}

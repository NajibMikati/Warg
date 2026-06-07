import type { DocsThemeConfig } from "nextra-theme-docs";
import { WargWordmark } from "@/components/brand/wordmark";
import { DocsAiTools } from "@/components/docs/ai-tools";

/*
 * Nextra docs theme. We deliberately use Nextra's standardized three-column
 * layout (left nav · content · right TOC), built-in ⌘K search, syntax
 * highlighting, and dark mode — no bespoke layout or animation.
 *
 * Brand: "// warg" + a "DOCS" label (Supabase-style "[logo] DOCS"), indigo accent
 * (primaryHue/Saturation below, matching the console #5b5bd6). NO GitHub/project
 * link — warg is closed-source — and the repo-linked "edit"/"feedback" affordances
 * are removed for the same reason.
 */
const config: DocsThemeConfig = {
  // LEFT: the wordmark + DOCS label; clicking it returns to the console/home.
  logo: <WargWordmark docs />,
  logoLink: "/console",

  // RIGHT side, in order: a styled "Open console" button, then Nextra's built-in
  // theme toggle. Search sits to their left (⌘K). GitHub/project icons are
  // intentionally omitted — Warg is closed-source.
  navbar: {
    extraContent: (
      <a
        href="/console"
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          height: 30,
          padding: "0 12px",
          fontSize: 13,
          fontWeight: 500,
          whiteSpace: "nowrap",
          color: "#fff",
          background: "#5b5bd6",
          borderRadius: 7,
          textDecoration: "none",
        }}
      >
        Open console
        <span aria-hidden style={{ fontSize: 14, lineHeight: 1 }}>→</span>
      </a>
    ),
  },

  search: { placeholder: "Search docs…" },

  // Light-first, with the dark toggle available.
  nextThemes: { defaultTheme: "light" },
  darkMode: true,

  // Indigo accent for active/hover states — matches the console (#5b5bd6).
  color: { hue: 243, saturation: 70 },

  sidebar: { defaultMenuCollapseLevel: 1, toggleButton: true },

  // Right rail: "Ask AI" tools (copy as markdown · ChatGPT · Claude) + a "helpful?"
  // prompt, floated above "On this page" via CSS — the Supabase docs pattern.
  toc: {
    title: "On this page",
    backToTop: false,
    extraContent: <DocsAiTools />,
  },

  // Closed-source: no repo-backed affordances.
  editLink: { component: null },
  feedback: { content: null },
  gitTimestamp: null,

  // A quiet, left-aligned footer that sits at the genuine bottom of the page
  // (CSS pins it below the fold so it never slides up under short pages).
  footer: {
    content: (
      <span style={{ fontSize: 13 }}>
        © {new Date().getFullYear()} Warg — the accountability layer for AI agents.
      </span>
    ),
  },

  head: (
    <>
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <meta property="og:title" content="Warg Docs" />
      <meta
        property="og:description"
        content="Record, intercept, and govern every action your AI agents take."
      />
      {/* Inter (UI) + JetBrains Mono (code) — match the console exactly so docs
          read as the same product. Full weight range so headings aren't clamped. */}
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      <link
        href="https://fonts.googleapis.com/css2?family=Inter:wght@400;450;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap"
        rel="stylesheet"
      />
    </>
  ),
};

export default config;

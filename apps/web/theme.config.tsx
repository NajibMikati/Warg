import type { DocsThemeConfig } from "nextra-theme-docs";
import { WargWordmark } from "@/components/brand/wordmark";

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

  // RIGHT side, in order: a "Console" link, then Nextra's built-in theme toggle.
  // (Search sits to their left; project/GitHub icons are intentionally omitted.)
  navbar: {
    extraContent: (
      <a
        href="/console"
        style={{ fontSize: 14, fontWeight: 500, padding: "0 2px", whiteSpace: "nowrap" }}
      >
        Console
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

  // Closed-source: no repo-backed affordances.
  editLink: { component: null },
  feedback: { content: null },
  gitTimestamp: null,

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
    </>
  ),
};

export default config;

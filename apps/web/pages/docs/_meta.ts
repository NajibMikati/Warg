/*
 * Docs sidebar — order + titles for the left nav.
 *
 * HOW TO ADD A NEW DOC PAGE (this is how docs stay in sync as we ship features):
 *   1. Create `pages/docs/<slug>.mdx` (authored in MDX; import Nextra components
 *      like `Tabs`, `Callout`, `Steps` from "nextra/components" as needed).
 *   2. Add a `"<slug>": "Sidebar Title"` entry below, in the position you want.
 * That's it — Nextra builds the route (/docs/<slug>), sidebar, search index, and
 * right-hand TOC automatically.
 */
export default {
  index: "Introduction",
  "-- start": {
    type: "separator",
    title: "Get started",
  },
  quickstart: "Quickstart",
  gateway: "Gateway",
  mcp: "MCP proxy",
  sdk: "SDK",
  authentication: "Authentication",
  "-- concepts": {
    type: "separator",
    title: "Core concepts",
  },
  concepts: "How Warg works",
  "-- monitor": {
    type: "separator",
    title: "Monitor",
  },
  redaction: "Redaction",
  "-- governance": {
    type: "separator",
    title: "Governance",
  },
  policies: "Policies & interception",
  "trust-tiers": "Trust tiers",
  approvals: "Approvals",
  "-- reversibility": {
    type: "separator",
    title: "Reversibility",
  },
  reversibility: "Reversibility",
  connectors: "Connectors",
  "-- integrity": {
    type: "separator",
    title: "Integrity",
  },
  "evidence-export": "Evidence export",
  "-- reference": {
    type: "separator",
    title: "Reference",
  },
  "api-reference": "API reference",
};

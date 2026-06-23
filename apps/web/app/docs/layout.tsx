import type { ReactNode } from "react";
import { DocsLayout } from "fumadocs-ui/layouts/docs";
import { RootProvider } from "fumadocs-ui/provider";
import { source } from "@/lib/source";
import { buildDocsTree } from "@/lib/docs-tree";
import { DocsNavbar } from "@/components/docs/docs-navbar";
import "fumadocs-ui/style.css";
import "./docs-theme.css";

/*
 * The /docs route group owns its own chrome. We replace Fumadocs' default
 * navbar with a full-width warg top header (DocsNavbar) that carries the
 * wordmark, inline nav, search, GitHub, and theme toggle. The sidebar then
 * holds only the page tree: its duplicate search box is hidden and its theme
 * switch is disabled (both now live in the top header), which also removes the
 * bare "..." links menu since no nav links are passed to the sidebar.
 *
 * theme.enabled is false because the app's root layout already mounts
 * next-themes (one provider, no nesting); the header's toggle drives it.
 */
export default function DocsRootLayout({ children }: { children: ReactNode }) {
  return (
    <RootProvider theme={{ enabled: false }}>
      <DocsLayout
        tree={buildDocsTree(source.pageTree)}
        nav={{ component: <DocsNavbar /> }}
        sidebar={{ hideSearch: true }}
        disableThemeSwitch
      >
        {children}
      </DocsLayout>
    </RootProvider>
  );
}

import { source } from "@/lib/source";
import { DocsLayout } from "fumadocs-ui/layouts/docs";
import type { ReactNode } from "react";

/* Ported verbatim from Composio's app/(home)/docs/layout.tsx. The HomeLayout
   above owns the top navbar (and the search/Ask AI combo), so the DocsLayout
   here only owns the sidebar: title null, no collapsible/tabs/footer, theme and
   search disabled (they live in the navbar). */
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <DocsLayout
      tree={source.pageTree}
      nav={{ enabled: true, title: null }}
      sidebar={{ collapsible: false, footer: null, tabs: false }}
      themeSwitch={{ enabled: false }}
      searchToggle={{ enabled: false }}
    >
      {children}
    </DocsLayout>
  );
}

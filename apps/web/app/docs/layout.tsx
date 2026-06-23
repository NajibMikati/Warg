import type { ReactNode } from "react";
import { HomeLayout } from "fumadocs-ui/layouts/home";
import { DocsLayout } from "fumadocs-ui/layouts/docs";
import type { LinkItemType } from "fumadocs-ui/layouts/links";
import { RootProvider } from "fumadocs-ui/provider";
import { source } from "@/lib/source";
import { buildDocsTree } from "@/lib/docs-tree";
import { AskAI } from "@/components/docs/nav-extras";
import "fumadocs-ui/style.css";
import "./docs-theme.css";

/*
 * The /docs route group runs on Fumadocs' real chrome, the same nesting
 * Composio's docs use: HomeLayout supplies the full top navbar (wordmark, the
 * section tabs, the search box, Ask AI, theme toggle, and the console CTA via
 * links[]), and the nested DocsLayout supplies the page-tree sidebar plus the
 * mobile sidebar trigger. links[] is passed to both so the desktop top nav and
 * the mobile drawer carry the same sections. Sidebar is non-collapsible with no
 * tabs/footer (Composio's configuration). prev/next is removed per page via
 * footer={{ enabled: false }}.
 *
 * theme.enabled is false because the app root already mounts next-themes; the
 * built-in toggle drives that single provider.
 */
const DASHBOARD_URL =
  process.env.NEXT_PUBLIC_DASHBOARD_URL ?? "https://dashboard-trywarg.vercel.app";

/* Plain inline content: Fumadocs' Title wraps this in its own <a href={url}>,
 * so the wordmark itself must not be a link (nested <a> breaks hydration). */
const Wordmark = (
  <span className="inline-flex items-baseline gap-1.5 text-[15px] font-semibold tracking-[-0.02em] text-foreground">
    warg
    <span className="font-mono text-[13px] font-medium text-accent">//</span>
    <span className="text-muted">docs</span>
  </span>
);

const links: LinkItemType[] = [
  { text: "Docs", url: "/docs", active: "url" },
  { text: "Connectors", url: "/docs/integrations", active: "nested-url" },
  { text: "SDK", url: "/docs/sdk", active: "url" },
  { text: "Reference", url: "/docs/api-reference", active: "url" },
  { type: "custom", secondary: true, children: <AskAI /> },
  {
    type: "button",
    text: "Open console",
    url: DASHBOARD_URL,
    external: true,
    secondary: true,
  },
];

export default function DocsRootLayout({ children }: { children: ReactNode }) {
  return (
    <RootProvider theme={{ enabled: false }}>
      <HomeLayout
        nav={{ title: Wordmark, url: "/", transparentMode: "none" }}
        links={links}
      >
        <DocsLayout
          tree={buildDocsTree(source.pageTree)}
          nav={{ title: null, url: "/" }}
          disableThemeSwitch
          sidebar={{ collapsible: false, tabs: false, footer: null, hideSearch: true }}
        >
          {children}
        </DocsLayout>
      </HomeLayout>
    </RootProvider>
  );
}

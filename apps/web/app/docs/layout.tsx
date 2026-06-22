import type { ReactNode } from "react";
import { DocsLayout } from "fumadocs-ui/layouts/docs";
import { RootProvider } from "fumadocs-ui/provider";
import { source } from "@/lib/source";
import { baseOptions } from "@/app/layout.config";
import "fumadocs-ui/style.css";
import "./docs-theme.css";

/*
 * The /docs route group owns its own chrome: Fumadocs' nav tree, on-page rail,
 * search dialog, and prev/next take over here. theme.enabled is false because
 * the app's root layout already mounts next-themes (one provider, no nesting);
 * Fumadocs' theme toggle drives that same provider.
 */
export default function DocsRootLayout({ children }: { children: ReactNode }) {
  return (
    <RootProvider theme={{ enabled: false }}>
      <DocsLayout tree={source.pageTree} {...baseOptions}>
        {children}
      </DocsLayout>
    </RootProvider>
  );
}

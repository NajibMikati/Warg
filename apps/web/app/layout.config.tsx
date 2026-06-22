import type { BaseLayoutProps } from "fumadocs-ui/layouts/shared";

/*
 * Shared chrome for the Fumadocs surface. The wordmark links back to the
 * marketing home (the only bridge out of the docs route group), and the nav
 * links point at the product tours. Kept here so a future docs.trywarg.com
 * subdomain can reuse the exact same options.
 */
export const baseOptions: BaseLayoutProps = {
  nav: {
    title: (
      <span className="inline-flex items-baseline gap-1.5 text-[15px] font-semibold tracking-[-0.02em] text-foreground">
        warg
        <span className="font-mono text-[13px] font-medium text-accent">//</span>
        <span className="text-muted">docs</span>
      </span>
    ),
    url: "/",
    transparentMode: "none",
  },
  links: [
    { text: "Product", url: "/product/monitor", active: "nested-url" },
    { text: "Integrations", url: "/integrations", active: "nested-url" },
    { text: "Console", url: "/console" },
  ],
};

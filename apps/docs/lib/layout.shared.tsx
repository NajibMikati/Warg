import type { BaseLayoutProps } from "fumadocs-ui/layouts/shared";
import { ArrowUpRight } from "lucide-react";
import { SearchAndAskAI, SearchAndAskAIMobile } from "@/components/ask-ai-button";

/* warg wordmark — the brand swap for Composio's <Image> logo. */
function WargLogo() {
  return (
    <span className="text-[15px] font-semibold tracking-tight">
      warg <span className="text-[var(--warg-accent)]">//</span>{" "}
      <span className="font-normal text-fd-muted-foreground">docs</span>
    </span>
  );
}

/* Ported verbatim from Composio's lib/layout.shared.tsx — same nav structure,
   same searchToggle.components combo, same button CTA. Only the brand bits are
   warg's: the wordmark, the links, and the console CTA (no GitHub — not OSS). */
export function baseOptions(): BaseLayoutProps {
  return {
    nav: {
      title: <WargLogo />,
      transparentMode: "top",
    },
    themeSwitch: { enabled: true, mode: "light-dark-system" },
    searchToggle: {
      components: {
        lg: <SearchAndAskAI />,
        sm: <SearchAndAskAIMobile />,
      },
    },
    links: [
      { text: "Docs", url: "/", active: "nested-url" },
      { text: "Connectors", url: "/connectors", active: "nested-url" },
      { text: "SDK", url: "/sdk", active: "nested-url" },
      { text: "Reference", url: "/reference", active: "nested-url" },
      {
        type: "button",
        text: (
          <span className="inline-flex items-center gap-1.5">
            Open console
            <ArrowUpRight className="size-4" />
          </span>
        ),
        url: "https://trywarg.vercel.app/dashboard",
        external: true,
        secondary: true,
      },
    ],
  };
}

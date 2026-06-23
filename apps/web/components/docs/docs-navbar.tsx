"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, MagnifyingGlass } from "@phosphor-icons/react";
import { ThemeToggle } from "fumadocs-ui/components/layout/theme-toggle";
import {
  LargeSearchToggle,
  SearchToggle,
} from "fumadocs-ui/components/layout/search-toggle";
import { NavbarSidebarTrigger } from "fumadocs-ui/layouts/docs.client";
import { DASHBOARD_URL } from "@/lib/site";

/*
 * The full top header for the docs surface, modeled on Composio's docs header
 * (logo, nav tabs, prominent search, theme toggle, a primary CTA), in warg's
 * brand and content. It replaces Fumadocs' default chrome (which on desktop
 * tucks the wordmark, a bare "..." menu, and search into the sidebar) via
 * DocsLayout's nav.component. Search and theme are Fumadocs' real widgets, so
 * the ⌘K dialog and next-themes toggle keep working. The bar is 3.5rem tall;
 * the layout offsets the sidebar and on-page rail beneath it via
 * --fd-nav-height (set in docs-theme.css).
 *
 * The Fumadocs search and theme widgets resolve their icons from client-only
 * state, so SSR'ing them causes a hydration mismatch. We render same-size
 * placeholders until mounted, then swap in the live widgets, no layout shift
 * and no mismatch.
 */
const NAV: { label: string; href: string; match: (p: string) => boolean }[] = [
  { label: "Docs", href: "/docs", match: (p) => p === "/docs" },
  {
    label: "Connectors",
    href: "/docs/integrations",
    match: (p) => p.startsWith("/docs/integrations"),
  },
  { label: "SDK", href: "/docs/sdk", match: (p) => p === "/docs/sdk" },
  {
    label: "Reference",
    href: "/docs/api-reference",
    match: (p) => p === "/docs/api-reference",
  },
];

export function DocsNavbar() {
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return (
    <header className="sticky top-0 z-40 h-14 border-b border-border/80 bg-background/85 backdrop-blur-md">
      <div className="flex h-full items-center gap-3 px-4 sm:px-5">
        <Link
          href="/"
          className="inline-flex shrink-0 items-baseline gap-1.5 text-[15px] font-semibold tracking-[-0.02em] text-foreground"
          aria-label="warg, back to main site"
        >
          warg
          <span className="font-mono text-[13px] font-medium text-accent">//</span>
          <span className="text-muted">docs</span>
        </Link>

        {/* Display toggles use ! so they beat Fumadocs' style.css, which loads
            after our globals and redefines .hidden/.flex unconditionally. */}
        <nav className="ml-3 hidden items-center gap-0.5 md:!flex">
          {NAV.map((item) => {
            const active = item.match(pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                className="rounded-md px-2.5 py-1.5 text-[13.5px] font-medium tracking-[-0.01em] transition-colors duration-150"
                style={{
                  color: active
                    ? "rgb(var(--foreground))"
                    : "rgb(var(--muted-foreground))",
                  background: active ? "rgb(var(--inset))" : "transparent",
                }}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-1.5">
          {mounted ? (
            <>
              <LargeSearchToggle
                hideIfDisabled
                className="hidden h-9 w-56 rounded-lg border-border/80 lg:!flex"
              />
              <SearchToggle hideIfDisabled className="lg:!hidden" />
            </>
          ) : (
            <>
              <span
                className="hidden h-9 w-56 items-center gap-2 rounded-lg border border-border/80 px-3 text-[13px] text-faint lg:!flex"
                aria-hidden
              >
                <MagnifyingGlass size={15} />
                Search
                <kbd className="ml-auto rounded border border-border bg-inset px-1.5 py-0.5 font-mono text-[10px]">
                  ⌘K
                </kbd>
              </span>
              <span className="grid h-9 w-9 place-items-center text-faint lg:!hidden" aria-hidden>
                <MagnifyingGlass size={17} />
              </span>
            </>
          )}

          {mounted ? (
            <ThemeToggle className="rounded-md" />
          ) : (
            <span className="grid h-9 w-9 place-items-center" aria-hidden />
          )}

          <a
            href={DASHBOARD_URL}
            className="ml-0.5 inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-[13.5px] font-medium text-white transition-[background-color,transform] duration-150 ease-out hover:-translate-y-0.5 hover:bg-accent-hover"
          >
            Open console
            <ArrowUpRight size={14} weight="bold" />
          </a>

          {mounted && <NavbarSidebarTrigger className="-me-1 md:!hidden" />}
        </div>
      </div>
    </header>
  );
}

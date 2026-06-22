"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { GithubLogo, ArrowUpRight, MagnifyingGlass } from "@phosphor-icons/react";
import { ThemeToggle } from "fumadocs-ui/components/layout/theme-toggle";
import {
  LargeSearchToggle,
  SearchToggle,
} from "fumadocs-ui/components/layout/search-toggle";
import { NavbarSidebarTrigger } from "fumadocs-ui/layouts/docs.client";

const GITHUB_URL = "https://github.com/trywarg/warg";

/*
 * The full top header for the docs surface. It replaces Fumadocs' default
 * navbar (which on desktop tucks the wordmark, a bare "..." menu, and search
 * into the sidebar) with a Composio-grade bar: wordmark left, inline nav,
 * prominent search with a visible shortcut, GitHub, and the theme toggle on
 * the right. Search and theme are Fumadocs' real components, so the search
 * dialog and next-themes toggle keep working. The bar is 3.5rem tall and the
 * layout offsets the sidebar and on-page rail beneath it via --fd-nav-height
 * (set in docs-theme.css).
 *
 * The Fumadocs search and theme widgets resolve their icons from client-only
 * state (search readiness, resolved theme), so rendering them during SSR
 * causes a hydration mismatch. We render same-size placeholders until mounted,
 * then swap in the live widgets, no layout shift and no mismatch.
 */
const NAV: { label: string; href: string; match: (p: string) => boolean }[] = [
  { label: "Docs", href: "/docs", match: (p) => p === "/docs" },
  {
    label: "Quickstart",
    href: "/docs/quickstart",
    match: (p) => p === "/docs/quickstart",
  },
  {
    label: "Connectors",
    href: "/docs/integrations",
    match: (p) => p.startsWith("/docs/integrations"),
  },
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

          <Link
            href="/"
            className="hidden items-center gap-1 rounded-md px-2.5 py-1.5 text-[13.5px] font-medium text-muted transition-colors duration-150 hover:text-foreground sm:!inline-flex"
          >
            Main site
            <ArrowUpRight size={14} weight="bold" className="text-faint" />
          </Link>

          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noreferrer noopener"
            aria-label="warg on GitHub"
            className="grid h-9 w-9 place-items-center rounded-md text-muted transition-colors duration-150 hover:bg-inset hover:text-foreground"
          >
            <GithubLogo size={18} weight="fill" />
          </a>

          {mounted ? (
            <>
              <ThemeToggle className="rounded-md" />
              <NavbarSidebarTrigger className="-me-1 md:!hidden" />
            </>
          ) : (
            <span className="grid h-9 w-9 place-items-center" aria-hidden />
          )}
        </div>
      </div>
    </header>
  );
}

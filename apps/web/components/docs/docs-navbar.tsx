"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, ChatCircleDots, MagnifyingGlass } from "@phosphor-icons/react";
import { ThemeToggle } from "fumadocs-ui/components/layout/theme-toggle";
import { NavbarSidebarTrigger } from "fumadocs-ui/layouts/docs.client";
import { useSearchContext } from "fumadocs-ui/provider";
import { DASHBOARD_URL } from "@/lib/site";

/*
 * The full top header for the docs surface, modeled on Composio's docs header
 * composition (logo, nav tabs, a wide search button, a separate Ask AI button,
 * theme toggle, primary CTA) in warg's brand and content. It replaces Fumadocs'
 * default chrome via DocsLayout's nav.component.
 *
 * Search and Ask AI both open Fumadocs' real search dialog through the search
 * context, so the same ⌘K dialog powers both. Ask AI is bound to ⌘I to match
 * the Composio shortcut; until a docs answer model is wired it routes to the
 * same searchable index. Theme + sidebar trigger are Fumadocs widgets whose
 * icons resolve from client-only state, so they are gated behind `mounted` with
 * same-size placeholders to avoid a hydration mismatch.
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

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] leading-none text-muted">
      {children}
    </kbd>
  );
}

function SearchControls() {
  const { setOpenSearch } = useSearchContext();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "i") {
        e.preventDefault();
        setOpenSearch(true);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [setOpenSearch]);

  return (
    <>
      {/* Wide search button (desktop) */}
      <button
        type="button"
        onClick={() => setOpenSearch(true)}
        className="hidden h-9 w-52 items-center gap-2 rounded-lg border border-border/80 bg-card px-3 text-[13px] text-muted transition-colors duration-150 hover:border-accent/40 hover:text-foreground lg:!flex"
      >
        <MagnifyingGlass size={15} />
        Search docs
        <span className="ml-auto inline-flex items-center gap-0.5">
          <Kbd>⌘</Kbd>
          <Kbd>K</Kbd>
        </span>
      </button>

      {/* Compact search (mobile/tablet) */}
      <button
        type="button"
        aria-label="Search docs"
        onClick={() => setOpenSearch(true)}
        className="grid h-9 w-9 place-items-center rounded-md text-muted transition-colors duration-150 hover:bg-inset hover:text-foreground lg:!hidden"
      >
        <MagnifyingGlass size={17} />
      </button>

      {/* Ask AI (desktop) */}
      <button
        type="button"
        onClick={() => setOpenSearch(true)}
        className="hidden h-9 items-center gap-2 rounded-lg border border-accent/25 bg-accent/[0.06] px-3 text-[13px] font-medium text-accent transition-colors duration-150 hover:bg-accent/[0.12] lg:!flex"
      >
        Ask AI
        <span className="inline-flex items-center gap-0.5">
          <Kbd>⌘</Kbd>
          <Kbd>I</Kbd>
        </span>
      </button>

      {/* Ask AI (mobile/tablet) */}
      <button
        type="button"
        aria-label="Ask AI"
        onClick={() => setOpenSearch(true)}
        className="grid h-9 w-9 place-items-center rounded-md text-accent transition-colors duration-150 hover:bg-accent/[0.1] lg:!hidden"
      >
        <ChatCircleDots size={17} weight="duotone" />
      </button>
    </>
  );
}

export function DocsNavbar() {
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return (
    <header className="sticky top-0 z-40 h-14 border-b border-border/80 bg-background/90 backdrop-blur-md">
      <div className="flex h-full items-center gap-2 overflow-hidden px-3 sm:gap-3 sm:px-5">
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

        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
          <SearchControls />

          {mounted ? (
            <ThemeToggle className="rounded-md" />
          ) : (
            <span className="grid h-9 w-9 place-items-center" aria-hidden />
          )}

          <a
            href={DASHBOARD_URL}
            className="ml-0.5 hidden h-9 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-[13.5px] font-medium text-white transition-[background-color,transform] duration-150 ease-out hover:-translate-y-0.5 hover:bg-accent-hover sm:!inline-flex"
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

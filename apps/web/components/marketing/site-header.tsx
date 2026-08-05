"use client";

/*
 * Public marketing header - Supabase navbar polish on Warg's own identity
 * (light theme, indigo #5B5BD6, Inter). Built on Radix NavigationMenu so the
 * shared viewport gives the signature "morph": switching Product ⇄ Developers
 * keeps one panel mounted, cross-fades the content, and animates width/height.
 *
 * Discipline (from Supabase, on warg tokens):
 *   · WEIGHT RESTRAINT - 400 default; 500 only on nav links + button labels; no bold.
 *   · DEPTH FROM BORDERS - 1px hairline + surface contrast; one minimal
 *     0 4px 12px rgba(0,0,0,0.08) shadow.
 *   · ONE ACCENT - indigo on CTA, active trigger, icon strokes, hover text only.
 *   · TIGHT TRACKING - nav links + titles at -0.01em; descriptions at 0.
 *
 * Wrapping is impossible by construction: every description is `whitespace-nowrap`
 * and each row is a fixed 56px tall; the panel sizes to its content (intrinsic),
 * never to the viewport, so it cannot reflow.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import * as NavigationMenu from "@radix-ui/react-navigation-menu";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CaretDown, List, X } from "@phosphor-icons/react";
import { DASHBOARD_URL, NAV_LINKS, NAV_MENUS, type NavLink, type NavMenu } from "@/lib/site";
import { cn } from "@/lib/utils";

export function SiteHeader() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMobileOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  return (
    <header
      className={cn(
        // Supabase keeps a persistent bottom hairline + blurred surface on the
        // nav (the transparent state is a one-off campaign page). So the border
        // is always present; scrolling just deepens the background a touch.
        "fixed inset-x-0 top-0 z-50 border-b border-border backdrop-blur-sm transition-colors duration-200 ease-out",
        scrolled
          ? "bg-background/90 supports-[backdrop-filter]:bg-background/75"
          : "bg-background/70 supports-[backdrop-filter]:bg-background/60",
      )}
    >
      <div className="mx-auto flex h-16 max-w-[1280px] items-center px-5 lg:px-8">
        {/* Left cluster: logo + nav grouped tight */}
        <Link
          href="/"
          aria-label="Warg home"
          className="flex shrink-0 items-center gap-1.5 font-mono text-[17px] font-medium tracking-tight"
        >
          <span className="text-muted">//</span>
          <span className="text-foreground">warg</span>
        </Link>

        <div className="ml-8 hidden lg:block">
          <DesktopNav />
        </div>

        {/* Right cluster */}
        <div className="ml-auto hidden items-center gap-1 lg:flex">
          <Link
            href={`${DASHBOARD_URL}/console`}
            className="rounded-lg px-3 py-2 text-[14px] font-medium tracking-[-0.01em] text-muted transition-colors duration-150 hover:text-foreground"
          >
            Sign in
          </Link>
          <Link
            href={`${DASHBOARD_URL}/console`}
            className="ml-1 inline-flex h-9 items-center rounded-lg bg-foreground px-3 text-[14px] font-medium tracking-[-0.01em] text-background transition-[opacity,transform] duration-150 ease-out hover:opacity-90 active:scale-[0.97]"
          >
            Dashboard
          </Link>
        </div>

        {/* Mobile toggle */}
        <button
          type="button"
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          onClick={() => setMobileOpen((v) => !v)}
          className="ml-auto grid h-9 w-9 place-items-center rounded-lg text-foreground transition-colors duration-150 hover:bg-surface lg:hidden"
        >
          {mobileOpen ? <X size={20} /> : <List size={20} />}
        </button>
      </div>

      <MobileMenu open={mobileOpen} onNavigate={() => setMobileOpen(false)} />
    </header>
  );
}

/* ── Desktop: Radix NavigationMenu with shared animated viewport ─────── */
function DesktopNav() {
  return (
    <NavigationMenu.Root delayDuration={100} skipDelayDuration={300} className="relative">
      <NavigationMenu.List className="flex items-center gap-1">
        {NAV_MENUS.map((menu) => (
          <NavigationMenu.Item key={menu.label}>
            <NavigationMenu.Trigger
              className={cn(
                "group flex items-center gap-1 rounded-lg px-3 py-2 text-[14px] font-medium tracking-[-0.01em] outline-none transition-colors duration-150",
                "text-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-foreground/30",
                "data-[state=open]:bg-surface data-[state=open]:text-foreground",
              )}
              onClick={(e) => e.preventDefault()}
            >
              {menu.label}
              <CaretDown
                size={12}
                className="transition-transform duration-200 group-data-[state=open]:rotate-180"
              />
            </NavigationMenu.Trigger>
            <NavigationMenu.Content className="warg-nav-content absolute left-0 top-0">
              <MegaPanel menu={menu} />
            </NavigationMenu.Content>
          </NavigationMenu.Item>
        ))}

        {NAV_LINKS.map((link) => (
          <NavigationMenu.Item key={link.label}>
            <NavigationMenu.Link asChild>
              <Link
                href={link.href}
                className="inline-flex rounded-lg px-3 py-2 text-[14px] font-medium tracking-[-0.01em] text-muted outline-none transition-colors duration-150 hover:text-foreground focus-visible:ring-2 focus-visible:ring-foreground/30"
              >
                {link.label}
              </Link>
            </NavigationMenu.Link>
          </NavigationMenu.Item>
        ))}
      </NavigationMenu.List>

      {/* Shared viewport: morphs (width/height) + crossfades between menus. */}
      <div className="absolute left-0 top-full flex justify-start pt-2">
        <NavigationMenu.Viewport className="warg-nav-viewport relative h-[var(--radix-navigation-menu-viewport-height)] w-[var(--radix-navigation-menu-viewport-width)] origin-top overflow-hidden rounded-xl border border-border bg-card shadow-[0_4px_12px_rgba(0,0,0,0.08)]" />
      </div>
    </NavigationMenu.Root>
  );
}

/* Panel content. Intrinsic width (w-max) + nowrap rows ⇒ never wraps, never
 * depends on viewport width. Two fixed-height columns. */
function MegaPanel({ menu }: { menu: NavMenu }) {
  return (
    <div className="w-max p-8">
      <div className="grid grid-cols-2 gap-x-12">
        {menu.columns.map((col) => (
          <div key={col.heading} className="flex flex-col">
            <p className="mb-3 text-[12px] font-medium uppercase tracking-[0.04em] text-muted">
              {col.heading}
            </p>
            <div className="flex flex-col">
              {col.links.map((link) => (
                <MenuRow key={link.label} {...link} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function MenuRow({ label, href, description, icon: Icon }: NavLink) {
  const isExternal = href.startsWith("http");
  const content = (
    <>
      {Icon && (
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-border bg-inset text-secondary">
          <Icon size={18} />
        </span>
      )}
      <span className="flex flex-col">
        <span className="whitespace-nowrap text-[14px] font-medium tracking-[-0.01em] text-foreground transition-colors duration-150 group-hover/row:text-foreground">
          {label}
        </span>
        {description && (
          <span className="whitespace-nowrap text-[13px] text-muted transition-colors duration-150 group-hover/row:text-foreground">
            {description}
          </span>
        )}
      </span>
    </>
  );
  const className =
    "group/row -mx-2 flex h-14 items-center gap-4 rounded-lg px-2 outline-none transition-colors duration-150 hover:bg-surface focus-visible:ring-2 focus-visible:ring-foreground/30";
  return (
    <NavigationMenu.Link asChild>
      {isExternal ? (
        <a href={href} className={className}>
          {content}
        </a>
      ) : (
        <Link href={href} className={className}>
          {content}
        </Link>
      )}
    </NavigationMenu.Link>
  );
}

/* ── Mobile: slide-down full-width sheet ─────────────────────────────── */
function MobileMenu({ open, onNavigate }: { open: boolean; onNavigate: () => void }) {
  const reduce = useReducedMotion();
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }}
          animate={reduce ? { opacity: 1 } : { opacity: 1, height: "auto" }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }}
          transition={{ duration: 0.24, ease: [0.32, 0.72, 0, 1] }}
          className="overflow-hidden border-t border-border bg-background lg:hidden"
        >
          <div className="max-h-[calc(100vh-4rem)] overflow-y-auto px-5 py-4">
            {NAV_MENUS.map((menu) => (
              <div key={menu.label} className="border-b border-border py-3 first:pt-0">
                <p className="pb-2 text-[12px] font-medium uppercase tracking-[0.04em] text-muted">
                  {menu.label}
                </p>
                <div className="flex flex-col">
                  {menu.columns.flatMap((c) => c.links).map((link) => (
                    <Link
                      key={link.label}
                      href={link.href}
                      onClick={onNavigate}
                      className="py-2 text-[15px] tracking-[-0.01em] text-secondary"
                    >
                      {link.label}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
            {NAV_LINKS.map((link) => (
              <Link
                key={link.label}
                href={link.href}
                onClick={onNavigate}
                className="block border-b border-border py-3 text-[15px] font-medium tracking-[-0.01em] text-foreground"
              >
                {link.label}
              </Link>
            ))}
            <div className="flex flex-col gap-2 pt-4">
              <Link
                href={`${DASHBOARD_URL}/console`}
                onClick={onNavigate}
                className="rounded-lg border border-border py-2 text-center text-[14px] font-medium tracking-[-0.01em] text-foreground"
              >
                Sign in
              </Link>
              <Link
                href={`${DASHBOARD_URL}/console`}
                onClick={onNavigate}
                className="rounded-lg bg-foreground py-2 text-center text-[14px] font-medium tracking-[-0.01em] text-background transition-transform duration-150 ease-out active:scale-[0.97]"
              >
                Dashboard
              </Link>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

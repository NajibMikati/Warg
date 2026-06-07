"use client";

/*
 * Public marketing header — Supabase-style navigation, Warg's content.
 *
 * Behaviors borrowed from the Supabase landing nav (all common, re-implemented):
 *   · transparent over the hero, gaining a hairline border + blurred surface
 *     once the page is scrolled past the fold,
 *   · top-level items with animated mega-menu dropdowns (open on hover with a
 *     small grace delay; close on leave / Escape),
 *   · a GitHub star pill on the right next to Sign in + a primary Dashboard CTA,
 *   · a full-screen slide-down menu on mobile.
 *
 * Nav data lives in lib/site.ts so it stays populated only with what we ship.
 */

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CaretDown, List, X, ArrowUpRight } from "@phosphor-icons/react";
import { DASHBOARD_URL, NAV_LINKS, NAV_MENUS, type NavLink, type NavMenu } from "@/lib/site";
import { cn } from "@/lib/utils";

export function SiteHeader() {
  const [scrolled, setScrolled] = useState(false);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Solid surface once we leave the hero (Supabase flips at ~the fold).
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Escape closes whatever is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenMenu(null);
        setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Lock body scroll while the mobile sheet is open.
  useEffect(() => {
    document.body.style.overflow = mobileOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  const enter = (label: string) => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setOpenMenu(label);
  };
  const leave = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setOpenMenu(null), 120);
  };

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-50 transition-colors duration-200 ease-out",
        scrolled || openMenu
          ? "border-b border-border bg-background/80 backdrop-blur-md supports-[backdrop-filter]:bg-background/65"
          : "border-b border-transparent bg-transparent",
      )}
      onMouseLeave={leave}
    >
      <nav className="mx-auto flex h-16 max-w-[1280px] items-center gap-6 px-5 lg:px-8">
        <Link href="/" aria-label="Warg home" className="flex items-center gap-1.5">
          <span className="font-mono text-[17px] font-bold tracking-tight text-accent">//</span>
          <span className="font-mono text-[17px] font-semibold tracking-tight text-foreground">warg</span>
        </Link>

        {/* Desktop nav */}
        <div className="hidden items-center gap-1 lg:flex">
          {NAV_MENUS.map((menu) => (
            <MenuTrigger
              key={menu.label}
              menu={menu}
              open={openMenu === menu.label}
              onEnter={() => enter(menu.label)}
              onLeave={leave}
            />
          ))}
          {NAV_LINKS.map((link) => (
            <TopLink key={link.label} href={link.href} onMouseEnter={() => setOpenMenu(null)}>
              {link.label}
            </TopLink>
          ))}
        </div>

        {/* Right cluster */}
        <div className="ml-auto hidden items-center gap-2 lg:flex">
          <Link
            href={`${DASHBOARD_URL}/console`}
            className="rounded-md px-3 py-1.5 text-[13px] font-medium text-secondary transition-colors duration-150 hover:bg-foreground/5 hover:text-foreground"
          >
            Sign in
          </Link>
          <Link
            href={`${DASHBOARD_URL}/console`}
            className="rounded-md bg-primary px-3.5 py-1.5 text-[13px] font-medium text-primary-foreground transition-colors duration-150 hover:bg-primary-hover"
          >
            Dashboard
          </Link>
        </div>

        {/* Mobile toggle */}
        <button
          type="button"
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          onClick={() => setMobileOpen((v) => !v)}
          className="ml-auto grid h-9 w-9 place-items-center rounded-md text-foreground transition-colors duration-150 hover:bg-foreground/5 lg:hidden"
        >
          {mobileOpen ? <X size={20} /> : <List size={20} />}
        </button>
      </nav>

      <MobileMenu open={mobileOpen} onNavigate={() => setMobileOpen(false)} />
    </header>
  );
}

/* ── Desktop: top-level trigger + animated mega-menu ─────────────────── */
function MenuTrigger({
  menu,
  open,
  onEnter,
  onLeave,
}: {
  menu: NavMenu;
  open: boolean;
  onEnter: () => void;
  onLeave: () => void;
}) {
  const reduce = useReducedMotion();
  return (
    <div className="relative" onMouseEnter={onEnter} onMouseLeave={onLeave}>
      <button
        type="button"
        aria-expanded={open}
        className={cn(
          "flex items-center gap-1 rounded-md px-3 py-1.5 text-[13px] font-medium outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-accent/50",
          open ? "text-foreground" : "text-secondary hover:text-foreground",
        )}
      >
        {menu.label}
        <CaretDown
          size={12}
          weight="bold"
          className={cn("transition-transform duration-200", open && "rotate-180")}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.99 }}
            animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.99 }}
            transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
            className="absolute left-0 top-[calc(100%+10px)] w-[560px] overflow-hidden rounded-xl border border-border bg-card shadow-[0_16px_48px_-16px_rgba(0,0,0,0.35)]"
          >
            <div className="grid grid-cols-2 gap-x-2 gap-y-1 p-2.5">
              {menu.columns.map((col) => (
                <div key={col.heading} className="flex flex-col">
                  <p className="px-2.5 pb-1.5 pt-2 text-[10px] font-semibold uppercase tracking-wider text-faint">
                    {col.heading}
                  </p>
                  {col.links.map((link) => (
                    <MenuItem key={link.label} {...link} />
                  ))}
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function MenuItem({ label, href, description, icon: Icon, external }: NavLink) {
  // Supabase-style row: icon in its own container on the left, title + description
  // stacked. On hover the whole row tints and the icon container + glyph pick up
  // the indigo brand accent (DESIGN.md: accent only on hover/active/link).
  const className =
    "group flex items-start gap-3 rounded-lg p-2.5 outline-none transition-colors duration-150 hover:bg-foreground/[0.035] focus-visible:ring-2 focus-visible:ring-accent/50";
  const inner = (
    <>
      {Icon && (
        <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-md border border-border bg-inset text-muted transition-colors duration-150 group-hover:border-accent/30 group-hover:bg-accent/10 group-hover:text-accent">
          <Icon size={16} weight="regular" />
        </span>
      )}
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="flex items-center gap-1 text-[13px] font-medium text-foreground">
          {label}
          {external && (
            <ArrowUpRight
              size={12}
              weight="bold"
              className="text-faint transition-colors group-hover:text-muted"
            />
          )}
        </span>
        {description && (
          <span className="text-[12px] leading-snug text-muted">{description}</span>
        )}
      </span>
    </>
  );
  if (external) {
    return (
      <a href={href} target="_blank" rel="noreferrer" className={className}>
        {inner}
      </a>
    );
  }
  return (
    <Link href={href} className={className}>
      {inner}
    </Link>
  );
}

function TopLink({
  href,
  children,
  onMouseEnter,
}: {
  href: string;
  children: React.ReactNode;
  onMouseEnter?: () => void;
}) {
  return (
    <Link
      href={href}
      onMouseEnter={onMouseEnter}
      className="rounded-md px-3 py-1.5 text-[13px] font-medium text-secondary outline-none transition-colors duration-150 hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
    >
      {children}
    </Link>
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
                <p className="pb-2 text-[11px] font-semibold uppercase tracking-wider text-faint">
                  {menu.label}
                </p>
                <div className="flex flex-col">
                  {menu.columns.flatMap((c) => c.links).map((link) =>
                    link.external ? (
                      <a
                        key={link.label}
                        href={link.href}
                        target="_blank"
                        rel="noreferrer"
                        onClick={onNavigate}
                        className="py-2 text-[15px] text-secondary"
                      >
                        {link.label}
                      </a>
                    ) : (
                      <Link
                        key={link.label}
                        href={link.href}
                        onClick={onNavigate}
                        className="py-2 text-[15px] text-secondary"
                      >
                        {link.label}
                      </Link>
                    ),
                  )}
                </div>
              </div>
            ))}
            {NAV_LINKS.map((link) => (
              <Link
                key={link.label}
                href={link.href}
                onClick={onNavigate}
                className="block border-b border-border py-3 text-[15px] font-medium text-foreground"
              >
                {link.label}
              </Link>
            ))}
            <div className="flex flex-col gap-2 pt-4">
              <Link
                href={`${DASHBOARD_URL}/console`}
                onClick={onNavigate}
                className="rounded-md border border-border py-2 text-center text-[14px] font-medium text-foreground"
              >
                Sign in
              </Link>
              <Link
                href={`${DASHBOARD_URL}/console`}
                onClick={onNavigate}
                className="rounded-md bg-primary py-2 text-center text-[14px] font-medium text-primary-foreground"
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

"use client";

/*
 * Console shell — Supabase Studio STRUCTURE, Warg CONTENT.
 *
 * Three regions, matching Studio's anatomy:
 *   1. Full-width top bar: brand → tenant → environment on the left,
 *      Connect + live status + theme + account on the right.
 *   2. Left icon rail that EXPANDS ON HOVER to reveal labels (Framer Motion,
 *      interruptible), with a pin/lock toggle to keep it open.
 *   3. Secondary panel listing the tables in the active section.
 *
 * We borrow the shell, not Studio's features: no SQL editor / schema picker /
 * insert / branch selector. Everything here maps to something Warg actually does.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { motion, useReducedMotion } from "framer-motion";
import {
  Table2,
  Activity,
  Settings,
  Sun,
  Moon,
  PanelLeft,
  Inbox,
  Bot,
  LayoutDashboard,
} from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { SidebarProvider, useSidebar } from "@/components/sidebar-state";
import { CONSOLE_ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";

/*
 * Demo tenant. Studio's breadcrumb is [logo] Org / Project / Branch.
 * Our analog is [// warg] Tenant / Environment. Until real multi-tenancy
 * lands (account_id defaults to 'default') we show a realistic SMB so the
 * console reads like a live customer account, not a toy.
 */
const DEMO_ACCOUNT = "Northwind Trading Co.";

const LOCK_KEY = "warg.sidebar.locked";

export default function ConsoleLayout({ children }: { children: React.ReactNode }) {
  return (
    <SidebarProvider>
      <Shell>{children}</Shell>
    </SidebarProvider>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const isSettings = pathname.startsWith("/console/settings");
  const isTableEditor = !isSettings;
  const isApprovals = pathname.startsWith("/console/approvals");
  const isAgents = pathname.startsWith("/console/agents");
  const isPolicies = pathname.startsWith("/console/policies");
  const isEvents = pathname.startsWith("/console/events");
  const isOverview = pathname === "/console";
  const { showPanel } = useSidebar();

  return (
    <TooltipProvider>
      <div className="flex h-screen flex-col overflow-hidden bg-background text-foreground">
        <TopBar />
        <div className="flex min-h-0 flex-1">
          <Rail isTableEditor={isTableEditor} isSettings={isSettings} />

          {/* ── Secondary panel (collapsible) ───────────────────── */}
          <aside
            className={cn(
              "flex shrink-0 flex-col border-r border-border bg-surface transition-[width] duration-200 ease-[cubic-bezier(0.77,0,0.175,1)] motion-reduce:transition-none",
              showPanel ? "w-60" : "w-0 overflow-hidden border-r-0",
            )}
          >
            <div className="flex h-11 items-center border-b border-border px-4 text-[13px] font-semibold">
              {isSettings ? "Settings" : "Monitor"}
            </div>

            {isSettings ? (
              <SettingsNav pathname={pathname} />
            ) : (
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="px-3 pb-1 pt-3 text-[10px] font-medium uppercase tracking-wide text-faint">
                  Overview
                </div>
                <nav className="flex flex-col gap-0.5 px-2">
                  <PanelItem
                    icon={LayoutDashboard}
                    label="Home"
                    href="/console"
                    active={isOverview}
                  />
                  <PanelItem
                    icon={Bot}
                    label="Agents"
                    href="/console/agents"
                    active={isAgents}
                  />
                </nav>

                <div className="px-3 pb-1 pt-4 text-[10px] font-medium uppercase tracking-wide text-faint">
                  Tables
                </div>
                <nav className="flex flex-col gap-0.5 px-2">
                  <PanelItem icon={Table2} label="events" href="/console/events" active={isEvents} mono />
                  <PanelItem
                    icon={Table2}
                    label="policies"
                    href="/console/policies"
                    active={isPolicies}
                    mono
                  />
                </nav>

                <div className="px-3 pb-1 pt-4 text-[10px] font-medium uppercase tracking-wide text-faint">
                  Review
                </div>
                <nav className="flex flex-col gap-0.5 px-2">
                  <ApprovalsNavItem active={isApprovals} />
                </nav>
              </div>
            )}
          </aside>

          <main className="min-h-0 flex-1 overflow-auto bg-background">{children}</main>
        </div>
      </div>
    </TooltipProvider>
  );
}

/* ── Top bar ─────────────────────────────────────────────────────── */
function TopBar() {
  return (
    <header className="flex h-12 shrink-0 items-center justify-between border-b border-border bg-surface px-3">
      <div className="flex items-center gap-2.5 text-[13px]">
        <Link
          href="/console"
          aria-label="Warg home"
          className="flex items-center gap-1 font-mono text-[15px] font-semibold tracking-tight"
        >
          <span className="font-bold text-accent">//</span>
          <span className="text-foreground">warg</span>
        </Link>
        <span className="text-border-strong">/</span>
        <span className="flex items-center gap-1.5">
          <span className="text-foreground">{DEMO_ACCOUNT}</span>
          <span className="rounded bg-foreground/[0.07] px-1 py-px text-[9px] font-semibold uppercase tracking-wide text-muted">
            Demo
          </span>
        </span>
        <span className="text-border-strong">/</span>
        <span className="flex items-center gap-1.5 text-muted">
          production
          <span className="rounded border border-verified/40 bg-verified/10 px-1 py-px text-[9px] font-semibold uppercase tracking-wide text-verified">
            Prod
          </span>
        </span>
      </div>

      <div className="flex items-center gap-1">
        <TopBarTheme />
        <span className="ml-1 grid h-7 w-7 place-items-center rounded-full bg-accent/90 text-[11px] font-semibold text-white">
          N
        </span>
      </div>
    </header>
  );
}

function TopBarTheme() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const dark = resolvedTheme === "dark";
  return (
    <button
      type="button"
      onClick={() => setTheme(dark ? "light" : "dark")}
      aria-label="Toggle theme"
      className="grid h-7 w-7 place-items-center rounded-md text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.05] hover:text-foreground"
    >
      {mounted && dark ? (
        <Sun className="h-4 w-4" strokeWidth={1.75} />
      ) : (
        <Moon className="h-4 w-4" strokeWidth={1.75} />
      )}
    </button>
  );
}

/* ── Left rail (hover-expand + pin) ──────────────────────────────── */
function Rail({
  isTableEditor,
  isSettings,
}: {
  isTableEditor: boolean;
  isSettings: boolean;
}) {
  const reduce = useReducedMotion();
  const [hovered, setHovered] = useState(false);
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    setLocked(typeof window !== "undefined" && localStorage.getItem(LOCK_KEY) === "1");
  }, []);

  const open = hovered || locked;
  const toggleLock = () => {
    setLocked((v) => {
      const next = !v;
      try {
        localStorage.setItem(LOCK_KEY, next ? "1" : "0");
      } catch {}
      return next;
    });
  };

  return (
    // Spacer reserves rail width. When pinned it widens to push content;
    // on hover-only the nav overlays the secondary panel (Studio behavior).
    <div className="relative shrink-0" style={{ width: locked ? 224 : 56 }}>
      <motion.nav
        initial={false}
        animate={{ width: open ? 224 : 56 }}
        transition={reduce ? { duration: 0 } : { duration: 0.2, ease: [0.77, 0, 0.175, 1] }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        className={cn(
          "absolute inset-y-0 left-0 z-30 flex flex-col overflow-hidden border-r border-border bg-surface",
          open && !locked && "shadow-[2px_0_16px_-4px_rgba(0,0,0,0.12)]",
        )}
      >
        <div className="flex flex-1 flex-col gap-0.5 p-2">
          <RailItem icon={Activity} label="Monitor" href="/console" active={isTableEditor} open={open} />
        </div>
        <div className="flex flex-col gap-0.5 border-t border-border p-2">
          <RailItem icon={Settings} label="Settings" href="/console/settings" active={isSettings} open={open} />
          <button
            type="button"
            onClick={toggleLock}
            aria-label={locked ? "Unpin sidebar" : "Pin sidebar"}
            className="flex h-9 items-center gap-2.5 rounded-md px-[9px] text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.05] hover:text-foreground"
          >
            <PanelLeft
              className={cn("h-[18px] w-[18px] shrink-0", locked && "text-foreground")}
              strokeWidth={1.75}
            />
            <span
              className={cn(
                "whitespace-nowrap text-[13px] transition-opacity duration-150",
                open ? "opacity-100" : "opacity-0",
              )}
            >
              {locked ? "Unpin" : "Pin sidebar"}
            </span>
          </button>
        </div>
      </motion.nav>
    </div>
  );
}

function RailItem({
  icon: Icon,
  label,
  href,
  active,
  open,
}: {
  icon: typeof Table2;
  label: string;
  href: string;
  active: boolean;
  open: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "flex h-9 items-center gap-2.5 rounded-md px-[9px] outline-none transition-colors duration-150",
        active
          ? "bg-foreground/[0.07] text-foreground"
          : "text-muted [@media(hover:hover)and(pointer:fine)]:hover:bg-foreground/[0.05] [@media(hover:hover)and(pointer:fine)]:hover:text-foreground",
      )}
    >
      <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} />
      <span
        className={cn(
          "whitespace-nowrap text-[13px] transition-opacity duration-150",
          open ? "opacity-100" : "opacity-0",
        )}
      >
        {label}
      </span>
    </Link>
  );
}

/* A secondary-panel nav row (Studio table-list style). */
function PanelItem({
  icon: Icon,
  label,
  href,
  active,
  mono,
}: {
  icon: typeof Table2;
  label: string;
  href: string;
  active: boolean;
  mono?: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "flex h-8 items-center gap-2 rounded-md px-2 outline-none transition-colors duration-150",
        active
          ? "bg-foreground/[0.07] text-foreground"
          : "text-muted [@media(hover:hover)and(pointer:fine)]:hover:bg-foreground/[0.04] [@media(hover:hover)and(pointer:fine)]:hover:text-foreground",
      )}
    >
      <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
      <span className={cn("truncate text-[12.5px]", mono && "font-mono text-[12.5px]")}>
        {label}
      </span>
    </Link>
  );
}

/* Approvals nav item with a live pending-count badge. */
function ApprovalsNavItem({ active }: { active: boolean }) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch(`/api/approvals?account_id=${CONSOLE_ACCOUNT}`, { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => alive && setCount((d.approvals ?? []).length))
        .catch(() => {});
    void load();
    const id = setInterval(load, 8000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  return (
    <Link
      href="/console/approvals"
      className={cn(
        "flex h-8 items-center gap-2 rounded-md px-2 outline-none transition-colors duration-150",
        active
          ? "bg-foreground/[0.07] text-foreground"
          : "text-muted [@media(hover:hover)and(pointer:fine)]:hover:bg-foreground/[0.04] [@media(hover:hover)and(pointer:fine)]:hover:text-foreground",
      )}
    >
      <Inbox className="h-4 w-4 shrink-0" strokeWidth={1.75} />
      <span className="flex-1 truncate text-[12.5px]">Approvals</span>
      {count > 0 && (
        <span className="ml-auto rounded-full bg-blocked/15 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums leading-none text-blocked">
          {count}
        </span>
      )}
    </Link>
  );
}

const SETTINGS_TABS: { href: string; label: string; soon?: boolean }[] = [
  { href: "/console/settings", label: "General" },
  { href: "/console/settings/connect", label: "Connect" },
  { href: "/console/settings/keys", label: "API keys" },
  { href: "/console/settings/security", label: "Security" },
  { href: "/console/settings/appearance", label: "Appearance" },
];

const SETTINGS_TABS_BOTTOM: { href: string; label: string; soon?: boolean }[] = [
  { href: "/console/settings/members", label: "Members", soon: true },
  { href: "/console/settings/billing", label: "Billing", soon: true },
];

function SettingsNav({ pathname }: { pathname: string }) {
  const isActive = (href: string) =>
    href === "/console/settings"
      ? pathname === "/console/settings"
      : pathname.startsWith(href);

  return (
    <nav className="flex flex-col gap-0.5 p-2">
      {SETTINGS_TABS.map((t) => (
        <SettingsItem key={t.href} {...t} active={isActive(t.href)} />
      ))}
      <div className="my-1 h-px bg-border" />
      {SETTINGS_TABS_BOTTOM.map((t) => (
        <SettingsItem key={t.href} {...t} active={isActive(t.href)} />
      ))}
    </nav>
  );
}

function SettingsItem({
  href,
  label,
  active,
  soon,
}: {
  href: string;
  label: string;
  active?: boolean;
  soon?: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "flex h-8 items-center gap-2 rounded-md px-2 text-[13px] outline-none transition-colors duration-150",
        active
          ? "bg-accent/10 font-medium text-accent"
          : "text-muted [@media(hover:hover)and(pointer:fine)]:hover:bg-foreground/[0.04] [@media(hover:hover)and(pointer:fine)]:hover:text-foreground",
      )}
    >
      <span className="flex-1 truncate">{label}</span>
      {soon && (
        <span className="rounded bg-foreground/[0.06] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-muted">
          Soon
        </span>
      )}
    </Link>
  );
}

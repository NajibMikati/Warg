"use client";

/*
 * Console shell v4 — THE LINEAR SIDEBAR on a chrome ground (LAYOUT.md §11 rev).
 *
 * Measured against the nicelydone Linear captures (grey sidebar era): the nav
 * is a LABELED sidebar, not a cryptic icon rail. The chrome ground holds three
 * things; the content lives in ONE rounded, hairline-bordered panel:
 *
 *   SIDEBAR   240px, chrome (no border — the panel edge separates). Workspace
 *             switcher + search on top, icon+label rows in named collapsible
 *             groups (Monitor / Governance / Evidence), live counts right-
 *             aligned (Approvals), Help + Settings pinned at the foot.
 *             Honors the Appearance pref: expanded (default) / collapsed
 *             (icon-only, tooltips) / hover (icon-only that overlays open).
 *   CANVAS    the rounded panel, gutter on all four sides. No global top bar —
 *             each page's own h-12 toolbar IS the header (the Linear idiom:
 *             nothing sits between the ground and the page).
 *   STATUS    a slim strip of ground under the panel: Ask warg + chat history
 *             dock bottom-right ON the ground (never overlapping content).
 *
 * Settings is a place, not a takeover: the sidebar swaps to the settings nav
 * ("Back to app" + grouped items) at full width, whatever the pref.
 *
 * Adding a feature = add a sidebar row (destination) or a settings nav item.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  House,
  Pulse,
  Coins,
  Tray,
  Robot,
  Path,
  SealCheck,
  Scales,
  Stack,
  ArrowCounterClockwise,
  CaretLineLeft,
  CaretRight,
  GearSix,
  MagnifyingGlass,
  Question,
  BookOpen,
  type Icon as PhosphorIcon,
} from "@phosphor-icons/react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { MenuPopover, MenuGroup, MenuItem } from "@/components/console/menu";
import { ConsoleToaster } from "@/components/console/toaster";
import { ShortcutsHelp } from "@/components/console/shortcuts-help";
import { AskWarg } from "@/components/ask-warg";
import { CommandMenu } from "@/components/command-menu";
import { SidebarPrefProvider, useSidebarPref } from "@/components/sidebar-pref";
import { RailProvider, RailSlot } from "@/components/console/rail";
import { WorkspaceProvider } from "@/components/workspace-provider";
import { WorkspaceSwitcher } from "@/components/workspace-switcher";
import { CONSOLE_ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";

export default function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";

  return (
    <WorkspaceProvider>
      <SidebarPrefProvider>
        <RailProvider>
          <TooltipProvider>
            <CommandMenu />
            <div className="relative flex h-screen overflow-hidden bg-surface text-foreground">
              <Shell pathname={pathname}>{children}</Shell>
            </div>
          </TooltipProvider>
        </RailProvider>
      </SidebarPrefProvider>
    </WorkspaceProvider>
  );
}

function Shell({ pathname, children }: { pathname: string; children: React.ReactNode }) {
  const inSettings = pathname.startsWith("/console/settings");

  // Remember the last product page so Settings' "Back to app" returns there.
  useEffect(() => {
    if (inSettings) return;
    try {
      sessionStorage.setItem("warg.lastProductPath", pathname);
    } catch {
      /* ignore unavailable storage */
    }
  }, [inSettings, pathname]);

  return (
    <>
      <Sidebar pathname={pathname} inSettings={inSettings} />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {/* The floating canvas: ONE rounded, bordered panel on the ground. Gutter
            on all sides; the taller bottom gutter is the STATUS STRIP where Ask
            warg docks (on the ground — never over page content). Interior panes
            (the right rail) join with hairlines inside the panel; the tree keeps
            main+rail under one wrapper so a page's rail registration survives
            re-renders. */}
        <div className="flex min-h-0 flex-1 px-2 pt-2 pb-10">
          <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden rounded-frame border border-border bg-background shadow-[0_1px_2px_rgb(16_18_23_/_0.03),0_4px_16px_-8px_rgb(16_18_23_/_0.06)]">
            <main className="min-h-0 min-w-0 flex-1 overflow-auto">{children}</main>
            <RailSlot />
          </div>
        </div>
      </div>
      <AskWarg />
      <ConsoleToaster />
      <ShortcutsHelp />
    </>
  );
}

/* ── Sidebar: the labeled spine (Linear grey-sidebar pattern) ───────────────
 * One component, three densities driven by the Appearance pref. Settings mode
 * always renders expanded — a nav without labels is not a settings nav. */

const SIDEBAR_W = "w-[240px]";

function Sidebar({ pathname, inSettings }: { pathname: string; inSettings: boolean }) {
  const { mode } = useSidebarPref();
  const [hovered, setHovered] = useState(false);

  if (inSettings) {
    return (
      <aside className={cn("flex shrink-0 flex-col", SIDEBAR_W)}>
        <SettingsSidebarBody pathname={pathname} />
      </aside>
    );
  }

  if (mode === "collapsed") {
    return (
      <aside className="flex w-14 shrink-0 flex-col">
        <SidebarBody pathname={pathname} narrow />
      </aside>
    );
  }

  if (mode === "hover") {
    // Icon rail that OVERLAYS open on hover (the personalized-sidebar idiom):
    // a 56px spacer keeps layout stable; the real sidebar floats above the
    // canvas when expanded, on the same ground color with a lift shadow.
    return (
      <div
        className="relative h-full w-14 shrink-0"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        <aside
          className={cn(
            "flex h-full flex-col",
            hovered
              ? cn(
                  "absolute inset-y-0 left-0 z-40 border-r border-border bg-surface shadow-[8px_0_24px_-12px_rgb(16_18_23_/_0.18)]",
                  SIDEBAR_W,
                )
              : "w-14",
          )}
        >
          <SidebarBody pathname={pathname} narrow={!hovered} />
        </aside>
      </div>
    );
  }

  return (
    <aside className={cn("flex shrink-0 flex-col", SIDEBAR_W)}>
      <SidebarBody pathname={pathname} narrow={false} />
    </aside>
  );
}

/* The nav model — named groups, Linear's grammar (Home floats alone on top). */
const NAV_GROUPS: {
  label: string | null;
  items: { icon: PhosphorIcon; label: string; href: string; exact?: boolean; approvals?: boolean }[];
}[] = [
  {
    label: null,
    items: [{ icon: House, label: "Home", href: "/console", exact: true }],
  },
  {
    label: "Monitor",
    items: [
      { icon: Pulse, label: "Activity", href: "/console/monitor", exact: true },
      { icon: Path, label: "Runs", href: "/console/monitor/runs" },
      { icon: Tray, label: "Approvals", href: "/console/monitor/approvals", approvals: true },
      { icon: Robot, label: "Agents", href: "/console/monitor/agents" },
      { icon: Coins, label: "Costs", href: "/console/monitor/costs" },
    ],
  },
  {
    label: "Governance",
    items: [
      { icon: Scales, label: "Rules", href: "/console/governance/rules" },
      { icon: Stack, label: "Trust tiers", href: "/console/governance/tiers" },
    ],
  },
  {
    label: "Evidence",
    items: [
      { icon: ArrowCounterClockwise, label: "Reversals", href: "/console/reversibility" },
      { icon: SealCheck, label: "Integrity", href: "/console/integrity" },
    ],
  },
];

function SidebarBody({ pathname, narrow }: { pathname: string; narrow: boolean }) {
  const { isOpen, toggleGroup } = useCollapsedGroups();
  const approvals = useApprovalsCount();
  const isActive = (href: string, exact?: boolean) =>
    exact
      ? pathname === href ||
        (href === "/console/monitor" && pathname.startsWith("/console/monitor/events"))
      : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <>
      {/* Header row: identity ONCE (the switcher) + the search affordance. */}
      <div
        className={cn(
          "flex h-12 shrink-0 items-center gap-1",
          narrow ? "justify-center px-0" : "pl-3 pr-2",
        )}
      >
        {!narrow && (
          <>
            <div className="min-w-0 flex-1">
              <WorkspaceSwitcher />
            </div>
            <SearchButton narrow={false} />
          </>
        )}
        {narrow && <SearchButton narrow />}
      </div>

      <nav
        className={cn(
          "flex min-h-0 flex-1 flex-col overflow-y-auto pb-2",
          narrow ? "items-center gap-1 px-0 pt-1" : "gap-0.5 px-2 pt-1",
        )}
      >
        {NAV_GROUPS.map((g, gi) => {
          const key = `nav:${g.label ?? "root"}`;
          const open = g.label ? isOpen(key) : true;
          return (
            <div
              key={key}
              className={cn(
                "flex flex-col",
                narrow ? "items-center gap-1" : "gap-0.5",
                g.label && !narrow && "pt-4",
              )}
            >
              {g.label &&
                (narrow ? (
                  gi > 0 && <div aria-hidden className="my-1.5 h-px w-6 bg-border" />
                ) : (
                  <button
                    type="button"
                    onClick={() => toggleGroup(key)}
                    aria-expanded={open}
                    className="ui-tap group flex h-6 w-full items-center gap-1 rounded-control px-2 text-[11.5px] font-medium text-faint outline-none hover:bg-foreground/[0.04] hover:text-muted focus-visible:ring-2 focus-visible:ring-accent/50"
                  >
                    <span className="truncate">{g.label}</span>
                    <CaretRight
                      size={10}
                      weight="bold"
                      className={cn(
                        "shrink-0 text-faint opacity-0 transition-[transform,opacity] duration-150 ease-out group-hover:opacity-100",
                        open && "rotate-90",
                      )}
                    />
                  </button>
                ))}
              {(open || narrow) &&
                g.items.map((item) => (
                  <NavRow
                    key={item.href}
                    icon={item.icon}
                    label={item.label}
                    href={item.href}
                    active={isActive(item.href, item.exact)}
                    narrow={narrow}
                    count={item.approvals ? approvals : undefined}
                  />
                ))}
            </div>
          );
        })}
      </nav>

      {/* Foot: help + settings, the fixed anchors. */}
      <div
        className={cn(
          "flex shrink-0 flex-col pb-2",
          narrow ? "items-center gap-1 px-0" : "gap-0.5 px-2",
        )}
      >
        <HelpRow narrow={narrow} />
        <NavRow
          icon={GearSix}
          label="Settings"
          href="/console/settings"
          active={false}
          narrow={narrow}
        />
      </div>
    </>
  );
}

/* One nav row — icon + label + optional live count (expanded), or a tooltipped
 * icon square (narrow). The count is a plain right-aligned number (Linear's
 * "Triage 99+"), turning red only while it demands attention. */
function NavRow({
  icon: Icon,
  label,
  href,
  active,
  narrow,
  count,
}: {
  icon: PhosphorIcon;
  label: string;
  href: string;
  active: boolean;
  narrow: boolean;
  count?: number;
}) {
  if (narrow) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Link
            href={href}
            aria-label={count ? `${label}, ${count} pending` : label}
            aria-current={active ? "page" : undefined}
            className={cn(
              "ui-tap relative grid h-8 w-8 place-items-center rounded-control outline-none focus-visible:ring-2 focus-visible:ring-accent/50",
              active
                ? "bg-foreground/[0.07] text-foreground"
                : "text-muted hover:bg-foreground/[0.05] hover:text-foreground",
            )}
          >
            <Icon size={17} weight={active ? "fill" : "regular"} />
            {count != null && count > 0 && (
              <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-blocked ring-2 ring-surface" />
            )}
          </Link>
        </TooltipTrigger>
        <TooltipContent side="right">
          {count != null && count > 0 ? `${label} · ${count} pending` : label}
        </TooltipContent>
      </Tooltip>
    );
  }
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "ui-tap flex h-[30px] items-center gap-2.5 rounded-control px-2 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-accent/50",
        active
          ? "bg-foreground/[0.07] font-medium text-foreground"
          : "text-secondary hover:bg-foreground/[0.05] hover:text-foreground",
      )}
    >
      <Icon
        size={16}
        weight={active ? "fill" : "regular"}
        className={cn("shrink-0", active ? "text-foreground" : "text-muted")}
      />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {count != null && count > 0 && (
        <span className="shrink-0 tabular-nums text-[12px] text-blocked">{count}</span>
      )}
    </Link>
  );
}

/* Live pending-approvals count for the sidebar row (number when expanded, dot
 * when narrow — a 56px rail carries signals, not figures). */
function useApprovalsCount() {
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
  return count;
}

/* The search affordance — an icon button beside the switcher (Linear's sidebar
 * grammar). Opens the same ⌘K palette. */
function SearchButton({ narrow }: { narrow: boolean }) {
  const fireOpen = () =>
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "k", metaKey: true, bubbles: true }),
    );
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={fireOpen}
          aria-label="Search"
          className={cn(
            "ui-tap grid h-7 w-7 shrink-0 place-items-center rounded-control text-muted outline-none hover:bg-foreground/[0.05] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50",
            narrow && "h-8 w-8",
          )}
        >
          <MagnifyingGlass size={15} />
        </button>
      </TooltipTrigger>
      <TooltipContent side={narrow ? "right" : "bottom"}>Search · ⌘K</TooltipContent>
    </Tooltip>
  );
}

/* Help at the sidebar's foot — docs + the palette, in a right-anchored menu. */
function HelpRow({ narrow }: { narrow: boolean }) {
  const fireCommand = () =>
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "k", metaKey: true, bubbles: true }),
    );
  return (
    <MenuPopover
      side="right"
      align="end"
      sideOffset={8}
      searchable={false}
      trigger={
        narrow ? (
          <button
            type="button"
            aria-label="Help"
            className="ui-tap grid h-8 w-8 place-items-center rounded-control text-muted outline-none hover:bg-foreground/[0.05] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
          >
            <Question size={17} />
          </button>
        ) : (
          <button
            type="button"
            className="ui-tap flex h-[30px] w-full items-center gap-2.5 rounded-control px-2 text-[13px] text-secondary outline-none hover:bg-foreground/[0.05] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
          >
            <Question size={16} className="shrink-0 text-muted" />
            <span className="min-w-0 flex-1 truncate text-left">Help</span>
          </button>
        )
      }
    >
      <MenuGroup>
        <MenuItem
          label="Documentation"
          leading={<BookOpen size={15} className="text-muted" />}
          onSelect={() => {
            window.location.href = "/docs";
          }}
        />
        <MenuItem
          label="Commands & search"
          leading={<MagnifyingGlass size={15} className="text-muted" />}
          trailing={{ kind: "key", keys: "⌘K" }}
          onSelect={fireCommand}
        />
      </MenuGroup>
    </MenuPopover>
  );
}

/* ── Settings sidebar: a place, not a takeover ──────────────────────────────
 * The same sidebar column swaps to the settings nav: "Back to app" leads, then
 * the grouped items. Always expanded — labels ARE the nav here. */
function SettingsSidebarBody({ pathname }: { pathname: string }) {
  const back = useBackToApp();
  return (
    <>
      <div className="flex h-12 shrink-0 items-center px-3">
        <Link
          href={back}
          aria-label="Back to app"
          className="ui-tap group flex h-7 items-center gap-2 rounded-control px-2 text-[13px] text-muted outline-none hover:bg-foreground/[0.04] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          <CaretLineLeft
            size={15}
            className="shrink-0 transition-transform duration-150 ease-out group-hover:-translate-x-0.5"
          />
          <span className="min-w-0 flex-1 truncate">Back to app</span>
        </Link>
      </div>
      <nav className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-3 pb-3">
        <SettingsNav pathname={pathname} />
      </nav>
    </>
  );
}

/* The path Settings' "Back to app" returns to: the last product page visited in
 * this session, falling back to Overview. Read on mount to stay SSR-safe. */
function useBackToApp() {
  const [path, setPath] = useState("/console");
  useEffect(() => {
    try {
      const last = sessionStorage.getItem("warg.lastProductPath");
      if (last && !last.startsWith("/console/settings")) setPath(last);
    } catch {
      /* ignore unavailable storage */
    }
  }, []);
  return path;
}

/* Per-section open/closed state, persisted so a collapsed section stays collapsed
 * across navigation + reloads. Defaults to open (read on mount to stay SSR-safe). */
function useCollapsedGroups() {
  const STORAGE_KEY = "warg.nav.collapsedGroups";
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setCollapsed(JSON.parse(raw) as Record<string, boolean>);
    } catch {
      /* ignore unparseable / unavailable storage */
    }
  }, []);

  const toggleGroup = useCallback((label: string) => {
    setCollapsed((prev) => {
      const next = { ...prev, [label]: !prev[label] };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const isOpen = useCallback((label: string) => !collapsed[label], [collapsed]);

  return { isOpen, toggleGroup };
}

/* Grouped like Linear: workspace-level settings lead (General first), personal
 * preferences sit under "Account", and people/plan under "Team". */
const SETTINGS_GROUPS: {
  label: string;
  items: { href: string; label: string; exact?: boolean; soon?: boolean }[];
}[] = [
  {
    label: "Workspace",
    items: [
      { href: "/console/settings", label: "General", exact: true },
      { href: "/console/settings/connect", label: "Connect agents" },
      { href: "/console/settings/connectors", label: "Integrations" },
      { href: "/console/settings/agents", label: "AI & Agents" },
      { href: "/console/settings/keys", label: "API keys" },
      { href: "/console/settings/security", label: "Security" },
      { href: "/console/settings/evidence", label: "Evidence bundles" },
      { href: "/console/settings/audit", label: "Audit log", soon: true },
    ],
  },
  {
    label: "Account",
    items: [
      { href: "/console/settings/appearance", label: "Appearance" },
      { href: "/console/settings/notifications", label: "Notifications", soon: true },
    ],
  },
  {
    label: "Team",
    items: [
      { href: "/console/settings/members", label: "Members", soon: true },
      { href: "/console/settings/billing", label: "Billing", soon: true },
    ],
  },
];

/* The settings sub-nav: each category is a collapsible group whose header is the
 * label + a caret that points down when open. Items are text-only. */
function SettingsNav({ pathname }: { pathname: string }) {
  const { isOpen, toggleGroup } = useCollapsedGroups();
  const isActive = (href: string, exact?: boolean) =>
    exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
  return (
    <div className="flex flex-col gap-0.5">
      {SETTINGS_GROUPS.map((g) => {
        const key = `settings:${g.label}`;
        const open = isOpen(key);
        return (
          <div key={g.label} className="flex flex-col gap-0.5 pt-3 first:pt-1">
            <button
              type="button"
              onClick={() => toggleGroup(key)}
              aria-expanded={open}
              className="ui-tap group flex h-6 w-full items-center gap-1 rounded-control px-2 text-[12px] font-medium text-faint outline-none hover:bg-foreground/[0.04] hover:text-muted focus-visible:ring-2 focus-visible:ring-accent/50"
            >
              <span className="truncate">{g.label}</span>
              <CaretRight
                size={10}
                weight="bold"
                className={cn(
                  "shrink-0 text-faint transition-transform duration-150 ease-out group-hover:text-muted",
                  open && "rotate-90",
                )}
              />
            </button>
            {open && (
              <div className="flex flex-col gap-0.5">
                {g.items.map((t) => (
                  <Link
                    key={t.href}
                    href={t.href}
                    className={cn(
                      "ui-tap flex h-7 items-center gap-2 rounded-control px-2 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-accent/50",
                      isActive(t.href, t.exact)
                        ? "bg-foreground/[0.07] font-medium text-foreground"
                        : "text-muted hover:bg-foreground/[0.04] hover:text-foreground",
                    )}
                  >
                    <span className="flex-1 truncate">{t.label}</span>
                    {t.soon && (
                      <span className="rounded-control bg-foreground/[0.06] px-1.5 py-0.5 text-[10px] font-medium text-faint">
                        Soon
                      </span>
                    )}
                  </Link>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

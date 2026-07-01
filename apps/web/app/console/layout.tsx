"use client";

/*
 * Console shell — Supabase Studio's navigation grammar, Warg's content.
 *
 *   RAIL (far left)  A single always-labeled, grouped nav. Overview on top,
 *                    then the four product pillars as parent groups — MONITOR /
 *                    GOVERNANCE / REVERSIBILITY / INTEGRITY (the same four the
 *                    landing bento and Product menu use) — with Settings and Docs
 *                    pinned at the foot. No icon-only resting state: every
 *                    destination shows its text label at all times.
 *   PANEL (Level 2)  Only Settings keeps a sub-nav panel (its pages are not in
 *                    the rail). It collapses with ⌘. to hand width back.
 *   IN-PAGE TABS     Level-3 tabs (e.g. Events: All events / By run) live inside
 *                    the page itself, not here.
 *
 * Adding a feature = add a rail item (new destination) or a Settings panel item.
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
  ChartLineUp,
  ArrowCounterClockwise,
  CaretLineLeft,
  CaretRight,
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
            <div className="flex h-screen overflow-hidden bg-shell-ground text-foreground">
              <Shell pathname={pathname}>{children}</Shell>
            </div>
          </TooltipProvider>
        </RailProvider>
      </SidebarPrefProvider>
    </WorkspaceProvider>
  );
}

/* Inner shell — the primary nav. In the product the grouped Rail leads; under
 * Settings the Rail is REPLACED by a single Settings sidebar (Linear's settings
 * takeover) so settings reads as a clean two-tier sidebar + content. */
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

  // Linear-style floating panes. The full-height nav and the grey ground share ONE chrome
  // (bg-shell-ground); the content canvas and the rail are WHITE panels that float on that
  // ground — inset by the p-2 gutter, rounded on every corner (rounded-frame), with a
  // hairline border + a faint resting shadow. The canvas + rail (tiers 2 & 3) stop short of
  // the bottom (pb-10) so the SLIM status strip below them holds the quiet "?" help (left)
  // and Ask warg (right) — Linear's status bar. No global top bar: search + identity live
  // in the sidebar header.
  return (
    <div className="relative flex min-h-0 flex-1 bg-shell-ground">
      {inSettings ? <SettingsSidebar pathname={pathname} /> : <Rail pathname={pathname} />}
      {/* main + rail ALWAYS share this wrapper (never restructure the tree, or the
          page would unmount → unregister its rail → remount, an infinite loop).
          Linear law: BOTH flanks are fixed — the nav and the 280px rail never flex.
          The p-2 gutter floats the white panels on the grey ground; gap-2 is the seam
          between the canvas and the rail; pb-10 leaves the SLIM status strip below.
          The ONLY variable is the whitespace inside the canvas (§4 rail = the one
          polymorphic slot, §1.2 dock). */}
      <div className="flex min-h-0 flex-1 gap-2 p-2 pb-10">
        <div className="relative flex min-h-0 flex-1">
          <main className="min-h-0 flex-1 overflow-auto rounded-frame border border-border bg-background shadow-[0_2px_10px_-4px_rgb(0_0_0_/_0.08),0_1px_3px_-1px_rgb(0_0_0_/_0.04)]">
            {children}
          </main>
        </div>
        <RailSlot />
      </div>
      {/* The status strip (Linear): a quiet "?" help docked bottom-LEFT, the Ask warg
          conversational affordance bottom-RIGHT — both in the slim reclaimed strip. */}
      <ShellHelp />
      <AskWarg />
    </div>
  );
}

/* The quiet "?" help, docked to the shell's bottom-left — Linear's status-strip help.
 * Opens a small anchored menu (Documentation + the ⌘K command palette). Ghost at rest,
 * nearly invisible until wanted. */
function ShellHelp() {
  const fireCommand = () =>
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "k", metaKey: true, bubbles: true }),
    );
  return (
    <div className="absolute bottom-2 left-3 z-30">
      <MenuPopover
        side="top"
        align="start"
        sideOffset={6}
        searchable={false}
        trigger={
          <button
            type="button"
            aria-label="Help"
            className="grid h-7 w-7 place-items-center rounded-control text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
          >
            <Question size={16} />
          </button>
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
    </div>
  );
}

/* ── Settings sidebar: the Level-1 takeover ──────────────────────────────────
 * Under /console/settings the product Rail is replaced by THIS single sidebar
 * (Linear's settings model): a quiet "Back to app" row that returns to the last
 * product page, the workspace identity, then the grouped settings nav. Two tiers
 * total — sidebar + content — never three. */
function SettingsSidebar({ pathname }: { pathname: string }) {
  const back = useBackToApp();
  // Mirror the product Rail EXACTLY (same width, same header, same nav padding) so
  // crossing into Settings never shifts the workspace switcher or drops the search.
  // The only difference is the nav body: "Back to app" takes Overview's slot as the
  // first row, then the grouped settings nav.
  return (
    <aside className="relative z-30 w-[228px] shrink-0">
      <div className="flex h-full flex-col bg-shell-ground">
        <SidebarHeader expanded />
        <nav className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto overflow-x-hidden px-3 pb-3 pt-1">
          <Link
            href={back}
            aria-label="Back to app"
            className="group flex h-7 items-center gap-2.5 rounded-control px-2 text-[13px] text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.04] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
          >
            <CaretLineLeft
              size={16}
              className="shrink-0 transition-transform duration-150 ease-out group-hover:-translate-x-0.5"
            />
            <span className="min-w-0 flex-1 truncate">Back to app</span>
          </Link>
          <SettingsNav pathname={pathname} />
        </nav>
      </div>
    </aside>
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

/* ── Sidebar header ──────────────────────────────────────────────────
 * Linear puts identity + search at the TOP of the nav, not in a global top
 * bar — and carries no product logo. Expanded: the workspace switcher fills
 * the row, a quiet magnifier (⌘K) on the right. Icon-only: just the search,
 * centered. Theme has no chrome control — it lives in ⌘K / Settings → Appearance.
 * (Home is the "Overview" item; no separate logo affordance.) */
function SidebarHeader({ expanded }: { expanded: boolean }) {
  if (!expanded) {
    return (
      <div className="flex justify-center px-2 py-3">
        <SidebarSearch expanded={false} />
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1.5 px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <WorkspaceSwitcher />
      </div>
      <SidebarSearch expanded />
    </div>
  );
}

/* Search trigger — opens the ⌘K palette (same event the keybinding fires). */
function SidebarSearch({ expanded }: { expanded: boolean }) {
  const fireOpen = () =>
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "k", metaKey: true, bubbles: true }),
    );
  const btn = (
    <button
      type="button"
      onClick={fireOpen}
      aria-label="Search (⌘K)"
      className="grid h-7 w-7 shrink-0 place-items-center rounded-control text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
    >
      <MagnifyingGlass size={16} />
    </button>
  );
  if (expanded) return btn;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{btn}</TooltipTrigger>
      <TooltipContent side="right">Search (⌘K)</TooltipContent>
    </Tooltip>
  );
}

/* ── Rail: the grouped primary nav ───────────────────────────────────
 * Overview, then the four product pillars as parent groups (Monitor /
 * Governance / Reversibility / Integrity), with Settings + Docs pinned at the
 * foot. These four match the landing bento and the Product menu exactly, so a
 * pillar reads the same everywhere. The Appearance setting picks one of:
 *   expanded  — labels always shown, takes layout width (default).
 *   hover     — icon-only at rest; expands to a floating labeled panel on hover.
 *   collapsed — icon-only, no hover expand (tooltips name each item).
 * A foot toggle flips expanded ⇄ hover so the choice is one click from the rail.*/
function Rail({ pathname }: { pathname: string }) {
  const { mode } = useSidebarPref();
  const [hovering, setHovering] = useState(false);
  const { isOpen, toggleGroup } = useCollapsedGroups();
  const starts = (p: string) => pathname.startsWith(p);

  const expanded = mode === "expanded" || (mode === "hover" && hovering);
  const overlay = mode !== "expanded"; // floating panel that does not reflow content
  const footprint = mode === "expanded" ? "w-[228px]" : "w-[64px]";

  return (
    <aside className={cn("relative z-30 shrink-0", footprint)}>
      <div
        onMouseEnter={() => mode === "hover" && setHovering(true)}
        onMouseLeave={() => setHovering(false)}
        className={cn(
          "flex h-full flex-col bg-shell-ground transition-[width,box-shadow] duration-200 ease-out",
          // Flush into the grey ground when docked; a hairline edge only when it
          // floats over the canvas as an overlay (hover / collapsed modes).
          overlay ? "absolute inset-y-0 left-0 border-r border-border" : "w-full",
          expanded ? "w-[228px]" : "w-[64px]",
          overlay && expanded && "shadow-[0_16px_40px_-12px_rgba(0,0,0,0.22)]",
        )}
      >
        <SidebarHeader expanded={expanded} />
        <nav className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto overflow-x-hidden px-3 pb-3 pt-1">
          <RailItem
            icon={House}
            label="Overview"
            href="/console"
            active={pathname === "/console"}
            expanded={expanded}
          />

          <RailSection
            label="Monitor"
            expanded={expanded}
            open={isOpen("Monitor")}
            onToggle={() => toggleGroup("Monitor")}
          >
            <RailItem
              icon={Pulse}
              label="Activity"
              href="/console/monitor"
              active={pathname === "/console/monitor" || starts("/console/monitor/events")}
              expanded={expanded}
            />
            <RailItem
              icon={Path}
              label="Runs"
              href="/console/monitor/runs"
              active={starts("/console/monitor/runs")}
              expanded={expanded}
            />
            <RailApprovals active={starts("/console/monitor/approvals")} expanded={expanded} />
            <RailItem
              icon={Robot}
              label="Agents"
              href="/console/monitor/agents"
              active={starts("/console/monitor/agents")}
              expanded={expanded}
            />
            <RailItem
              icon={Coins}
              label="Costs"
              href="/console/monitor/costs"
              active={starts("/console/monitor/costs")}
              expanded={expanded}
            />
          </RailSection>

          <RailSection
            label="Governance"
            expanded={expanded}
            open={isOpen("Governance")}
            onToggle={() => toggleGroup("Governance")}
          >
            <RailItem
              icon={Scales}
              label="Rules"
              href="/console/governance/rules"
              active={starts("/console/governance/rules")}
              expanded={expanded}
            />
            <RailItem
              icon={Stack}
              label="Trust tiers"
              href="/console/governance/tiers"
              active={starts("/console/governance/tiers")}
              expanded={expanded}
            />
            <RailItem
              icon={ChartLineUp}
              label="Rule activity"
              href="/console/governance/activity"
              active={starts("/console/governance/activity")}
              expanded={expanded}
            />
          </RailSection>

          <RailSection
            label="Reversibility"
            expanded={expanded}
            open={isOpen("Reversibility")}
            onToggle={() => toggleGroup("Reversibility")}
          >
            <RailItem
              icon={ArrowCounterClockwise}
              label="Reversals"
              href="/console/reversibility"
              active={starts("/console/reversibility")}
              expanded={expanded}
            />
          </RailSection>

          <RailSection
            label="Integrity"
            expanded={expanded}
            open={isOpen("Integrity")}
            onToggle={() => toggleGroup("Integrity")}
          >
            <RailItem
              icon={SealCheck}
              label="Checkpoints"
              href="/console/integrity"
              active={starts("/console/integrity")}
              expanded={expanded}
            />
            </RailSection>
          </nav>
        </div>
    </aside>
  );
}
/* Collapsible nav section (Linear's "Workspace ▾ / Your teams ▾"). The header is a
 * button: a caret that rotates open + the section label; clicking toggles the section
 * and its items hide. Icon-only rail can't show labels, so there it degrades to the
 * hairline rule with the items always visible (collapse is an expanded-rail feature). */
function RailSection({
  label,
  expanded,
  open,
  onToggle,
  children,
}: {
  label: string;
  expanded: boolean;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  if (!expanded) {
    return (
      <>
        <div className="mx-2 my-2 h-px bg-border" aria-hidden />
        {children}
      </>
    );
  }
  return (
    <div className="flex flex-col gap-0.5 pt-3">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="group flex h-6 w-full items-center gap-1 rounded-control px-2 text-[12px] font-medium text-faint outline-none transition-colors duration-150 hover:bg-foreground/[0.04] hover:text-muted focus-visible:ring-2 focus-visible:ring-accent/50"
      >
        {/* Linear: the label leads and a small caret sits right after it, rotating to
            point down when the section is open. The caret stays visible (dimmed) so the
            disclosure affordance always reads, and the label's left edge lines up with
            the item icons below it. */}
        <span className="truncate">{label}</span>
        <CaretRight
          size={10}
          weight="bold"
          className={cn(
            "shrink-0 text-faint transition-transform duration-150 ease-out group-hover:text-muted",
            open && "rotate-90",
          )}
        />
      </button>
      {open && <div className="flex flex-col gap-0.5">{children}</div>}
    </div>
  );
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

function RailItem({
  icon: Icon,
  label,
  href,
  active,
  external,
  badge,
  expanded,
}: {
  icon: PhosphorIcon;
  label: string;
  href: string;
  active: boolean;
  external?: boolean;
  badge?: React.ReactNode;
  expanded: boolean;
}) {
  const className = cn(
    "flex h-7 items-center rounded-control text-[13px] outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-accent/50",
    expanded ? "gap-2.5 px-2" : "justify-center px-0",
    active
      ? "bg-foreground/[0.07] font-medium text-foreground"
      : "text-muted hover:bg-foreground/[0.04] hover:text-foreground",
  );
  const inner = (
    <>
      <Icon size={16} weight={active ? "fill" : "regular"} className="shrink-0" />
      {expanded && <span className="min-w-0 flex-1 truncate">{label}</span>}
      {expanded && badge}
    </>
  );
  const link = external ? (
    <a href={href} aria-label={label} className={className}>
      {inner}
    </a>
  ) : (
    <Link href={href} aria-label={label} className={className}>
      {inner}
    </Link>
  );
  if (expanded) return link;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}

/* Approvals rail item with a live pending-count badge. */
function RailApprovals({ active, expanded }: { active: boolean; expanded: boolean }) {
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

  // Collapsed: a small count dot on the icon stands in for the labeled badge.
  if (!expanded) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Link
            href="/console/monitor/approvals"
            aria-label={count > 0 ? `Approvals, ${count} pending` : "Approvals"}
            className={cn(
              "relative flex h-7 items-center justify-center rounded-control text-[13px] outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-accent/50",
              active
                ? "bg-foreground/[0.07] text-foreground"
                : "text-muted hover:bg-foreground/[0.04] hover:text-foreground",
            )}
          >
            <Tray size={16} weight={active ? "fill" : "regular"} />
            {count > 0 && (
              <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-blocked ring-2 ring-shell-ground" />
            )}
          </Link>
        </TooltipTrigger>
        <TooltipContent side="right">
          {count > 0 ? `Approvals · ${count} pending` : "Approvals"}
        </TooltipContent>
      </Tooltip>
    );
  }

  return (
    <RailItem
      icon={Tray}
      label="Approvals"
      href="/console/monitor/approvals"
      active={active}
      expanded={expanded}
      badge={
        count > 0 ? (
          <span className="rounded-full bg-blocked/15 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums leading-none text-blocked">
            {count}
          </span>
        ) : undefined
      }
    />
  );
}

/* Grouped like Linear: workspace-level settings lead (General first), personal
 * preferences sit under "Account", and people/plan under "Team". "General" is
 * workspace identity, so it belongs with the workspace — not mixed into the
 * personal Account group. */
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
      { href: "/console/settings/webhooks", label: "Webhooks" },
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

/* The settings sub-nav, same grammar as the product rail (Linear): each category
 * is a collapsible group whose header is the label + a caret that points down when
 * open. Items are text-only (no per-row icon), aligned under the group label. */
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
              className="group flex h-6 w-full items-center gap-1 rounded-control px-2 text-[12px] font-medium text-faint outline-none transition-colors duration-150 hover:bg-foreground/[0.04] hover:text-muted focus-visible:ring-2 focus-visible:ring-accent/50"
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
                      "flex h-7 items-center gap-2 rounded-control px-2 text-[13px] outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-accent/50",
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

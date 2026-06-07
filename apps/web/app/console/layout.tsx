"use client";

/*
 * Console shell — Supabase Studio's three-level navigation, Warg's content.
 *
 *   LEVEL 1  Thin icon rail (far left, icon-only): top-level AREAS.
 *              Overview · Monitor    ·    Settings · Docs (pinned bottom)
 *   LEVEL 2  Sub-nav panel: the active area's children, grouped under small
 *              UPPERCASE labels (Studio's MANAGE / CONFIGURATION pattern).
 *              Overview has no children, so it renders full width (no panel).
 *   LEVEL 3  In-page tabs under the page title (e.g. Events: All events / By run)
 *              live inside the page itself, not here.
 *
 * Adding a feature = add a rail icon (new area) or a panel item (new child).
 * No structural change required.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import {
  House,
  Pulse,
  GearSix,
  BookOpen,
  Table,
  ListChecks,
  CurrencyDollar,
  Tray,
  Robot,
  ShieldCheck,
  Scales,
  Stack,
  ChartLineUp,
  ArrowCounterClockwise,
  CaretLineLeft,
  CaretLineRight,
  Sun,
  Moon,
  SidebarSimple,
  type Icon as PhosphorIcon,
} from "@phosphor-icons/react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { CommandMenu, CommandSearchButton } from "@/components/command-menu";
import {
  SidebarPrefProvider,
  useSidebarPref,
  type SidebarMode,
} from "@/components/sidebar-pref";
import { CONSOLE_ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";

const DEMO_ACCOUNT = "Northwind Trading Co.";

type Area = "overview" | "monitor" | "governance" | "reversibility" | "settings";

export default function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const area: Area = pathname.startsWith("/console/settings")
    ? "settings"
    : pathname.startsWith("/console/governance")
      ? "governance"
      : pathname.startsWith("/console/reversibility")
        ? "reversibility"
        : pathname.startsWith("/console/monitor")
          ? "monitor"
          : "overview";

  return (
    <SidebarPrefProvider>
      <TooltipProvider>
        <CommandMenu />
        <div className="flex h-screen flex-col overflow-hidden bg-background text-foreground">
          <TopBar />
          <Shell area={area} pathname={pathname}>
            {children}
          </Shell>
        </div>
      </TooltipProvider>
    </SidebarPrefProvider>
  );
}

/* Inner shell — reads the sidebar preference so the level-2 panel can collapse
 * independently of the rail (gives canvas/table pages full width). */
function Shell({
  area,
  pathname,
  children,
}: {
  area: Area;
  pathname: string;
  children: React.ReactNode;
}) {
  const { panelCollapsed, togglePanel } = useSidebarPref();
  const hasPanel = area === "monitor" || area === "settings" || area === "governance";

  // ⌘. / Ctrl+. toggles the sub-nav panel (progressive disclosure for big canvases).
  useEffect(() => {
    if (!hasPanel) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === ".") {
        e.preventDefault();
        togglePanel();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hasPanel, togglePanel]);

  return (
    <div className="relative flex min-h-0 flex-1">
      <Rail area={area} />
      {hasPanel && !panelCollapsed && (
        <Panel area={area} pathname={pathname} onCollapse={togglePanel} />
      )}
      {hasPanel && panelCollapsed && <PanelReopen onExpand={togglePanel} />}
      <main className="min-h-0 flex-1 overflow-auto bg-background">{children}</main>
    </div>
  );
}

/* Slim strip shown when the sub-nav is collapsed — keeps re-open one click away
 * while surrendering ~92% of the panel's width back to the page. */
function PanelReopen({ onExpand }: { onExpand: () => void }) {
  return (
    <div className="flex w-7 shrink-0 flex-col items-center border-r border-border bg-surface pt-2.5">
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={onExpand}
            aria-label="Expand sidebar (⌘.)"
            className="grid h-7 w-7 place-items-center rounded-md text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
          >
            <CaretLineRight size={16} />
          </button>
        </TooltipTrigger>
        <TooltipContent side="right">Expand sidebar (⌘.)</TooltipContent>
      </Tooltip>
    </div>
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

      <div className="flex items-center gap-2">
        <CommandSearchButton />
        <TopBarTheme />
        <span className="ml-0.5 grid h-7 w-7 place-items-center rounded-full bg-accent/90 text-[11px] font-semibold text-white">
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
      {mounted && dark ? <Sun size={16} /> : <Moon size={16} />}
    </button>
  );
}

/* ── Level 1: icon rail ──────────────────────────────────────────────
 * Three behaviors (Supabase Studio), driven by the Appearance preference:
 *   hover    → 48px rail that grows to labels on hover, OVERLAYING the panel
 *              (the reserved slot stays 48px so content never reflows).
 *   expanded → always-open labeled rail that takes layout width.
 *   collapsed→ 48px icon-only rail, tooltips, no hover growth.
 */
function Rail({ area }: { area: Area }) {
  const { mode } = useSidebarPref();
  const items = (
    <>
      <div className="flex flex-1 flex-col gap-0.5">
        <RailIcon icon={House} label="Overview" href="/console" active={area === "overview"} mode={mode} />
        <RailIcon icon={Pulse} label="Monitor" href="/console/monitor" active={area === "monitor"} mode={mode} />
        <RailIcon
          icon={ShieldCheck}
          label="Governance"
          href="/console/governance/rules"
          active={area === "governance"}
          mode={mode}
        />
        <RailIcon
          icon={ArrowCounterClockwise}
          label="Reversibility"
          href="/console/reversibility"
          active={area === "reversibility"}
          mode={mode}
        />
      </div>
      <div className="flex flex-col gap-0.5">
        <RailIcon
          icon={GearSix}
          label="Settings"
          href="/console/settings"
          active={area === "settings"}
          mode={mode}
        />
        <RailIcon icon={BookOpen} label="Docs" href="/docs" active={false} mode={mode} external />
        <div className="my-1 h-px bg-border" />
        <SidebarModeControl mode={mode} />
      </div>
    </>
  );

  // Reserved width: 48px unless pinned-expanded (then it takes real layout space).
  const reserve = mode === "expanded" ? "w-52" : "w-12";

  return (
    <div className={cn("relative shrink-0", reserve)}>
      <nav
        className={cn(
          "group absolute inset-y-0 left-0 z-30 flex w-12 flex-col overflow-hidden border-r border-border bg-surface px-2 py-2",
          "transition-[width,box-shadow] duration-200 ease-out motion-reduce:transition-none",
          mode === "expanded" && "w-52",
          mode === "hover" &&
            "hover:w-52 hover:shadow-[8px_0_24px_-12px_rgba(0,0,0,0.35)]",
        )}
        data-mode={mode}
      >
        {items}
      </nav>
    </div>
  );
}

function RailIcon({
  icon: Icon,
  label,
  href,
  active,
  mode,
  external,
}: {
  icon: PhosphorIcon;
  label: string;
  href: string;
  active: boolean;
  mode: "hover" | "expanded" | "collapsed";
  external?: boolean;
}) {
  const collapsed = mode === "collapsed";
  const className = cn(
    // No horizontal padding on the row itself: the fixed-width icon column below
    // (w-8 inside the 48px rail) keeps the glyph dead-centered in EVERY mode, and
    // the label flows after it — so the icon never shifts between rest/hover/open.
    "flex h-9 items-center gap-1 rounded-md outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-accent/50",
    active
      ? "bg-foreground/[0.07] text-foreground"
      : "text-muted hover:bg-foreground/[0.05] hover:text-foreground",
  );
  const inner = (
    <>
      <span className="grid h-9 w-8 shrink-0 place-items-center">
        <Icon size={18} weight={active ? "fill" : "regular"} />
      </span>
      {!collapsed && (
        <span
          className={cn(
            "min-w-0 flex-1 truncate pr-2 text-[13px]",
            active && "font-medium",
            // In hover mode labels fade in only while the rail is expanded.
            mode === "hover" && "opacity-0 transition-opacity duration-150 group-hover:opacity-100",
          )}
        >
          {label}
        </span>
      )}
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

  // Tooltips only matter when labels are never shown (collapsed mode).
  if (mode === "collapsed") {
    return (
      <Tooltip>
        <TooltipTrigger asChild>{link}</TooltipTrigger>
        <TooltipContent side="right">{label}</TooltipContent>
      </Tooltip>
    );
  }
  return link;
}

/* Quick sidebar-display control pinned at the rail's foot (Supabase pattern).
 * Clicking cycles Expand on hover → Expanded → Collapsed; the full picker also
 * lives in Settings → Appearance. */
const MODE_NEXT: Record<SidebarMode, SidebarMode> = {
  hover: "expanded",
  expanded: "collapsed",
  collapsed: "hover",
};
const MODE_LABEL: Record<SidebarMode, string> = {
  hover: "Expand on hover",
  expanded: "Expanded",
  collapsed: "Collapsed",
};

function SidebarModeControl({ mode }: { mode: SidebarMode }) {
  const { setMode } = useSidebarPref();
  const collapsed = mode === "collapsed";
  const button = (
    <button
      type="button"
      onClick={() => setMode(MODE_NEXT[mode])}
      aria-label={`Sidebar display: ${MODE_LABEL[mode]}. Click to change`}
      className="flex h-9 w-full items-center gap-1 rounded-md text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.05] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
    >
      <span className="grid h-9 w-8 shrink-0 place-items-center">
        <SidebarSimple size={18} weight={mode === "expanded" ? "fill" : "regular"} />
      </span>
      {!collapsed && (
        <span
          className={cn(
            "min-w-0 flex-1 truncate pr-2 text-left text-[13px]",
            mode === "hover" && "opacity-0 transition-opacity duration-150 group-hover:opacity-100",
          )}
        >
          {MODE_LABEL[mode]}
        </span>
      )}
    </button>
  );

  if (mode === "collapsed") {
    return (
      <Tooltip>
        <TooltipTrigger asChild>{button}</TooltipTrigger>
        <TooltipContent side="right">Sidebar: {MODE_LABEL[mode]} (click to change)</TooltipContent>
      </Tooltip>
    );
  }
  return button;
}

/* ── Level 2: sub-nav panel ──────────────────────────────────────── */
function Panel({
  area,
  pathname,
  onCollapse,
}: {
  area: Area;
  pathname: string;
  onCollapse: () => void;
}) {
  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-border bg-surface">
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-border pl-4 pr-2 text-[14px] font-semibold capitalize">
        {area}
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={onCollapse}
              aria-label="Collapse sidebar (⌘.)"
              className="grid h-7 w-7 place-items-center rounded-md text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
            >
              <CaretLineLeft size={15} />
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">Collapse sidebar (⌘.)</TooltipContent>
        </Tooltip>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        {area === "monitor" ? (
          <MonitorNav pathname={pathname} />
        ) : area === "governance" ? (
          <GovernanceNav pathname={pathname} />
        ) : (
          <SettingsNav pathname={pathname} />
        )}
      </div>
    </aside>
  );
}

function Group({ label }: { label: string }) {
  return (
    <div className="px-2 pb-1 pt-5 text-[10px] font-semibold uppercase tracking-wider text-faint first:pt-3">
      {label}
    </div>
  );
}

function MonitorNav({ pathname }: { pathname: string }) {
  return (
    <nav className="flex flex-col gap-px">
      <Group label="Tables" />
      <PanelItem
        icon={Table}
        label="Events"
        href="/console/monitor/events"
        active={pathname.startsWith("/console/monitor/events")}
      />
      <PanelItem
        icon={CurrencyDollar}
        label="Costs"
        href="/console/monitor/costs"
        active={pathname.startsWith("/console/monitor/costs")}
      />
      <PanelItem
        icon={ListChecks}
        label="Policies"
        href="/console/monitor/policies"
        active={pathname.startsWith("/console/monitor/policies")}
      />
      <Group label="Review" />
      <ApprovalsItem active={pathname.startsWith("/console/monitor/approvals")} />
      <Group label="Agents" />
      <PanelItem
        icon={Robot}
        label="Agents"
        href="/console/monitor/agents"
        active={pathname.startsWith("/console/monitor/agents")}
      />
    </nav>
  );
}

function GovernanceNav({ pathname }: { pathname: string }) {
  return (
    <nav className="flex flex-col gap-px">
      <Group label="Build" />
      <PanelItem
        icon={Stack}
        label="Trust tiers"
        href="/console/governance/tiers"
        active={pathname.startsWith("/console/governance/tiers")}
      />
      <PanelItem
        icon={Scales}
        label="Rules"
        href="/console/governance/rules"
        active={pathname.startsWith("/console/governance/rules")}
      />
      <Group label="Review" />
      <PanelItem
        icon={ChartLineUp}
        label="Activity"
        href="/console/governance/activity"
        active={pathname.startsWith("/console/governance/activity")}
      />
    </nav>
  );
}

function PanelItem({
  icon: Icon,
  label,
  href,
  active,
}: {
  icon: PhosphorIcon;
  label: string;
  href: string;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "flex h-8 items-center gap-2.5 rounded-md px-2 text-[13px] outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-accent/50",
        active
          ? "bg-foreground/[0.07] font-medium text-foreground"
          : "text-muted hover:bg-foreground/[0.04] hover:text-foreground",
      )}
    >
      <Icon size={16} weight={active ? "fill" : "regular"} className="shrink-0" />
      <span className="truncate">{label}</span>
    </Link>
  );
}

/* Approvals item with a live pending-count badge. */
function ApprovalsItem({ active }: { active: boolean }) {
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
      href="/console/monitor/approvals"
      className={cn(
        "flex h-8 items-center gap-2.5 rounded-md px-2 text-[13px] outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-accent/50",
        active
          ? "bg-foreground/[0.07] font-medium text-foreground"
          : "text-muted hover:bg-foreground/[0.04] hover:text-foreground",
      )}
    >
      <Tray size={16} weight={active ? "fill" : "regular"} className="shrink-0" />
      <span className="flex-1 truncate">Approvals</span>
      {count > 0 && (
        <span className="ml-auto rounded-full bg-blocked/15 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums leading-none text-blocked">
          {count}
        </span>
      )}
    </Link>
  );
}

/* ── Settings sub-nav (same panel, grouped) ──────────────────────── */
const SETTINGS_GROUPS: {
  label: string;
  items: { href: string; label: string; exact?: boolean; soon?: boolean }[];
}[] = [
  {
    label: "Account",
    items: [
      { href: "/console/settings", label: "General", exact: true },
      { href: "/console/settings/appearance", label: "Appearance" },
    ],
  },
  {
    label: "Workspace",
    items: [
      { href: "/console/settings/connect", label: "Connect" },
      { href: "/console/settings/keys", label: "API keys" },
      { href: "/console/settings/security", label: "Security" },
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

function SettingsNav({ pathname }: { pathname: string }) {
  const isActive = (href: string, exact?: boolean) =>
    exact ? pathname === href : pathname.startsWith(href);
  return (
    <nav className="flex flex-col gap-px">
      {SETTINGS_GROUPS.map((g) => (
        <div key={g.label} className="flex flex-col gap-px">
          <Group label={g.label} />
          {g.items.map((t) => (
            <Link
              key={t.href}
              href={t.href}
              className={cn(
                "flex h-8 items-center gap-2 rounded-md px-2 text-[13px] outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-accent/50",
                isActive(t.href, t.exact)
                  ? "bg-foreground/[0.07] font-medium text-foreground"
                  : "text-muted hover:bg-foreground/[0.04] hover:text-foreground",
              )}
            >
              <span className="flex-1 truncate">{t.label}</span>
              {t.soon && (
                <span className="rounded bg-foreground/[0.06] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-muted">
                  Soon
                </span>
              )}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}

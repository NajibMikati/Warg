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

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import {
  House,
  Pulse,
  GearSix,
  BookOpen,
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
  CaretLineRight,
  Sun,
  Moon,
  type Icon as PhosphorIcon,
} from "@phosphor-icons/react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { CommandMenu, CommandSearchButton } from "@/components/command-menu";
import { SidebarPrefProvider, useSidebarPref } from "@/components/sidebar-pref";
import { RailProvider, RailSlot, useConsoleRail } from "@/components/console/rail";
import { WorkspaceProvider } from "@/components/workspace-provider";
import { WorkspaceSwitcher } from "@/components/workspace-switcher";
import { useWorkspace } from "@/lib/workspace";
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
            <div className="flex h-screen flex-col overflow-hidden bg-background text-foreground">
              <TopBar />
              <Shell pathname={pathname}>{children}</Shell>
            </div>
          </TooltipProvider>
        </RailProvider>
      </SidebarPrefProvider>
    </WorkspaceProvider>
  );
}

/* Inner shell — the rail is the primary nav; Settings keeps a collapsible
 * Level-2 panel because its pages do not live in the rail. */
function Shell({ pathname, children }: { pathname: string; children: React.ReactNode }) {
  const { panelCollapsed, togglePanel } = useSidebarPref();
  const { hasRail } = useConsoleRail();
  const hasPanel = pathname.startsWith("/console/settings");

  // ⌘. / Ctrl+. toggles the Settings sub-nav panel.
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

  // Linear-style docked pane: the nav, top bar, and the ground behind the content all
  // share ONE continuous chrome (bg-shell-ground), so there's no seam to mask. The content
  // canvas (bg-background) docks flush and rounds only its top-left corner (convex), tucking
  // under the top bar beside the nav; the chrome shows through that single rounded cutout.
  return (
    <div className="relative flex min-h-0 flex-1 bg-shell-ground">
      <Rail pathname={pathname} />
      {hasPanel && !panelCollapsed && <SettingsPanel pathname={pathname} onCollapse={togglePanel} />}
      {hasPanel && panelCollapsed && <PanelReopen onExpand={togglePanel} />}
      {/* main + rail ALWAYS share this wrapper (never restructure the tree, or the
          page would unmount → unregister its rail → remount, an infinite loop).
          With a rail present, cap the PAIR at a comfortable ~1200px (≈ ~920 list +
          280 rail) and left-anchor it against the dock (LAYOUT §1.2): rows now carry
          real columns so the ~900px list reads as intentional, and any leftover on a
          very wide monitor is calm outer margin, not a stranded thin-content band.
          No rail → full-width, content fills (§4 rail = the one polymorphic slot). */}
      <div className={cn("flex min-h-0 flex-1", hasRail && "lg:max-w-[1200px]")}>
        <main className="min-h-0 flex-1 overflow-auto rounded-tl-frame bg-background">{children}</main>
        <RailSlot />
      </div>
    </div>
  );
}

/* Slim strip shown when the Settings sub-nav is collapsed. */
function PanelReopen({ onExpand }: { onExpand: () => void }) {
  return (
    <div className="flex w-7 shrink-0 flex-col items-center border-r border-border bg-shell-ground pt-2.5">
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={onExpand}
            aria-label="Expand sidebar (⌘.)"
            className="grid h-7 w-7 place-items-center rounded-control text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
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
  const { workspace } = useWorkspace();
  return (
    <header className="flex h-12 shrink-0 items-center justify-between border-b border-border bg-shell-ground px-3">
      <div className="flex items-center gap-2 text-[13px]">
        <Link
          href="/console"
          aria-label="Warg home"
          className="flex items-center gap-1 font-mono text-[15px] font-semibold tracking-tight"
        >
          <span className="font-bold text-accent">//</span>
          <span className="text-foreground">warg</span>
        </Link>
        <span className="text-border-strong">/</span>
        <WorkspaceSwitcher />
      </div>

      <div className="flex items-center gap-2">
        <CommandSearchButton />
        <TopBarTheme />
        <span className="ml-0.5 grid h-7 w-7 place-items-center rounded-full bg-accent/90 text-[11px] font-semibold uppercase text-white">
          {workspace.name.slice(0, 1)}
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
      className="grid h-7 w-7 place-items-center rounded-control text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.05] hover:text-foreground"
    >
      {mounted && dark ? <Sun size={16} /> : <Moon size={16} />}
    </button>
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
  const { mode, setMode } = useSidebarPref();
  const [hovering, setHovering] = useState(false);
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
          "flex h-full flex-col border-r border-border bg-shell-ground transition-[width,box-shadow] duration-200 ease-out",
          overlay ? "absolute inset-y-0 left-0" : "w-full",
          expanded ? "w-[228px]" : "w-[64px]",
          overlay && expanded && "shadow-[0_16px_40px_-12px_rgba(0,0,0,0.22)]",
        )}
      >
        <nav className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto overflow-x-hidden px-3 py-3">
          <RailItem
            icon={House}
            label="Overview"
            href="/console"
            active={pathname === "/console"}
            expanded={expanded}
          />

          <RailGroup label="Monitor" expanded={expanded} />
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

          <RailGroup label="Governance" expanded={expanded} />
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

          <RailGroup label="Reversibility" expanded={expanded} />
          <RailItem
            icon={ArrowCounterClockwise}
            label="Reversals"
            href="/console/reversibility"
            active={starts("/console/reversibility")}
            expanded={expanded}
          />

          <RailGroup label="Integrity" expanded={expanded} />
          <RailItem
            icon={SealCheck}
            label="Checkpoints"
            href="/console/integrity"
            active={starts("/console/integrity")}
            expanded={expanded}
          />
        </nav>

        <div className="flex shrink-0 flex-col gap-0.5 border-t border-border px-3 py-2.5">
          <RailItem
            icon={GearSix}
            label="Settings"
            href="/console/settings"
            active={starts("/console/settings")}
            expanded={expanded}
          />
          <RailItem icon={BookOpen} label="Docs" href="/docs" active={false} external expanded={expanded} />
          <RailCollapseToggle
            collapsed={mode !== "expanded"}
            expanded={expanded}
            onToggle={() => setMode(mode === "expanded" ? "hover" : "expanded")}
          />
        </div>
      </div>
    </aside>
  );
}

/* Quiet, non-interactive group header. Collapses to a hairline rule when the
 * rail is icon-only, so the groups still read without text. */
function RailGroup({ label, expanded }: { label: string; expanded: boolean }) {
  if (!expanded) return <div className="mx-2 my-2 h-px bg-border" aria-hidden />;
  return (
    <div className="truncate px-2 pb-1 pt-5 text-[11px] font-medium text-faint">
      {label}
    </div>
  );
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
    "flex h-8 items-center rounded-control text-[13px] outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-accent/50",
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

/* Foot control: flip the rail between full labels and icon-only-on-hover. */
function RailCollapseToggle({
  collapsed,
  expanded,
  onToggle,
}: {
  collapsed: boolean;
  expanded: boolean;
  onToggle: () => void;
}) {
  const label = collapsed ? "Expand sidebar" : "Collapse sidebar";
  const btn = (
    <button
      type="button"
      onClick={onToggle}
      aria-label={label}
      className={cn(
        "flex h-8 items-center rounded-control text-[13px] text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.04] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50",
        expanded ? "gap-2.5 px-2" : "justify-center px-0",
      )}
    >
      {collapsed ? (
        <CaretLineRight size={16} className="shrink-0" />
      ) : (
        <CaretLineLeft size={16} className="shrink-0" />
      )}
      {expanded && <span className="min-w-0 flex-1 truncate text-left">{label}</span>}
    </button>
  );
  if (expanded) return btn;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{btn}</TooltipTrigger>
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
              "relative flex h-8 items-center justify-center rounded-control text-[13px] outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-accent/50",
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

/* ── Level 2: Settings sub-nav panel ─────────────────────────────── */
function SettingsPanel({ pathname, onCollapse }: { pathname: string; onCollapse: () => void }) {
  return (
    <aside className="flex w-56 shrink-0 flex-col border-r border-border bg-shell-ground">
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-border pl-4 pr-2 text-[14px] font-semibold">
        Settings
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={onCollapse}
              aria-label="Collapse sidebar (⌘.)"
              className="grid h-7 w-7 place-items-center rounded-control text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
            >
              <CaretLineLeft size={15} />
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">Collapse sidebar (⌘.)</TooltipContent>
        </Tooltip>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        <SettingsNav pathname={pathname} />
      </div>
    </aside>
  );
}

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
      { href: "/console/settings/connect", label: "Connect agents" },
      { href: "/console/settings/connectors", label: "Outbound connectors" },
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
    exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
  return (
    <nav className="flex flex-col gap-px">
      {SETTINGS_GROUPS.map((g) => (
        <div key={g.label} className="flex flex-col gap-px">
          <RailGroup label={g.label} expanded />
          {g.items.map((t) => (
            <Link
              key={t.href}
              href={t.href}
              className={cn(
                "flex h-8 items-center gap-2 rounded-control px-2 text-[13px] outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-accent/50",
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
      ))}
    </nav>
  );
}

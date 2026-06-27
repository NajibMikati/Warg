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
  CaretRight,
  MagnifyingGlass,
  Sparkle,
  type Icon as PhosphorIcon,
} from "@phosphor-icons/react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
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

/* Inner shell — the rail is the primary nav; Settings keeps a collapsible
 * Level-2 panel because its pages do not live in the rail. */
function Shell({ pathname, children }: { pathname: string; children: React.ReactNode }) {
  const { panelCollapsed, togglePanel } = useSidebarPref();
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

  // Linear-style floating panes. The full-height nav and the grey ground share ONE chrome
  // (bg-shell-ground); the content canvas and the rail are WHITE panels that float on that
  // ground — inset by an 8px margin (the p-2 gutter), rounded on every corner (rounded-frame),
  // with a hairline border + a faint resting shadow. There is no global top bar: search and
  // identity live in the sidebar header.
  return (
    <div className="relative flex min-h-0 flex-1 bg-shell-ground">
      <Rail pathname={pathname} />
      {hasPanel && !panelCollapsed && <SettingsPanel pathname={pathname} onCollapse={togglePanel} />}
      {hasPanel && panelCollapsed && <PanelReopen onExpand={togglePanel} />}
      {/* main + rail ALWAYS share this wrapper (never restructure the tree, or the
          page would unmount → unregister its rail → remount, an infinite loop).
          Linear law: BOTH flanks are fixed — the nav and the 280px rail never flex.
          The p-2 gutter floats the white panels on the grey ground; the gap-2 is the
          seam between the canvas and the rail. A page caps its OWN list at its content
          width, and the ONLY variable is the whitespace inside the canvas (§4 rail =
          the one polymorphic slot, §1.2 dock). */}
      <div className="flex min-h-0 flex-1 gap-2 p-2">
        <div className="relative flex min-h-0 flex-1">
          <main className="min-h-0 flex-1 overflow-auto rounded-frame border border-border bg-background shadow-[0_1px_2px_0_rgb(0_0_0_/_0.05)]">
            {children}
          </main>
          <AskWarg />
        </div>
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

/* "Ask warg" — Linear's bottom-right assistant affordance. The control ships now; the
 * assistant is wired later. Interim: it opens the ⌘K palette (warg's existing ask/jump
 * surface) so the button is never dead. Anchored to the canvas's bottom-right corner
 * (absolute inside <main>'s relative wrapper) so it never overlaps the rail. */
function AskWarg() {
  const open = () =>
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "k", metaKey: true, bubbles: true }),
    );
  return (
    <button
      type="button"
      onClick={open}
      aria-label="Ask warg"
      className="absolute bottom-3 right-3 z-20 flex h-8 items-center gap-1.5 rounded-full border border-border bg-card/90 px-3 text-[12.5px] text-secondary shadow-[0_2px_8px_-2px_rgb(0_0_0_/_0.12)] backdrop-blur outline-none transition-colors duration-150 hover:border-border-strong hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
    >
      <Sparkle size={14} weight="fill" className="text-accent" />
      Ask warg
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

/* Quiet, non-interactive group header (Settings sub-nav). Collapses to a hairline
 * rule when the rail is icon-only, so the groups still read without text. */
function RailGroup({ label, expanded }: { label: string; expanded: boolean }) {
  if (!expanded) return <div className="mx-2 my-2 h-px bg-border" aria-hidden />;
  return (
    <div className="truncate px-2 pb-1 pt-5 text-[11px] font-medium text-faint">
      {label}
    </div>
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
        className="group flex h-6 items-center gap-1 rounded-control px-2 text-[11px] font-medium text-faint outline-none transition-colors duration-150 hover:bg-foreground/[0.04] hover:text-muted focus-visible:ring-2 focus-visible:ring-accent/50"
      >
        {/* Caret is hidden at rest and fades in on hover/focus (Linear). Its space is
            reserved so the label never shifts; it rotates 90° to point down when open. */}
        <CaretRight
          size={9}
          weight="bold"
          className={cn(
            "shrink-0 text-muted opacity-0 transition-[transform,opacity] duration-150 ease-out group-hover:opacity-100 group-focus-visible:opacity-100",
            open && "rotate-90",
          )}
        />
        <span className="truncate">{label}</span>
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
        "flex h-7 items-center rounded-control text-[13px] text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.04] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50",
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
      ))}
    </nav>
  );
}

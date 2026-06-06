"use client";

/*
 * Console shell — a fixed icon rail (w-14) that expands to w-64 on hover to
 * reveal labels, and can be pinned open with a lock toggle. Hover-expand
 * OVERLAYS the content; locking PUSHES it. The width transition is driven by
 * Framer Motion so it's interruptible (mouse leaving + returning retargets
 * smoothly rather than "keep sliding").
 */

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import { Activity, ShieldCheck, Settings, PanelLeftClose, PanelLeftOpen, ScrollText } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

type NavItemDef = { href: string; label: string; icon: typeof Activity; exact: boolean };

const MONITOR: NavItemDef[] = [
  { href: "/console", label: "Events", icon: Activity, exact: true },
  { href: "/console/policies", label: "Policies", icon: ShieldCheck, exact: false },
];
const SETTINGS: NavItemDef = {
  href: "/console/settings",
  label: "Settings",
  icon: Settings,
  exact: false,
};

const RAIL = 56;
const EXPANDED = 248;

export default function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const [locked, setLocked] = useState(false);
  const [hovered, setHovered] = useState(false);
  const pathname = usePathname();
  const reduce = useReducedMotion();

  const expanded = locked || hovered;

  return (
    <TooltipProvider>
      <div className="min-h-screen bg-background text-foreground">
        <motion.aside
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          initial={false}
          animate={{ width: expanded ? EXPANDED : RAIL }}
          transition={reduce ? { duration: 0 } : { duration: 0.2, ease: [0.77, 0, 0.175, 1] }}
          className="fixed inset-y-0 left-0 z-40 flex flex-col overflow-hidden border-r border-border bg-surface"
        >
          {/* Brand */}
          <div className="flex h-14 items-center gap-2.5 px-3">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border bg-card text-foreground">
              <ScrollText className="h-[15px] w-[15px]" strokeWidth={2} />
            </div>
            <div
              className={cn(
                "flex flex-col leading-tight transition-opacity duration-150",
                expanded ? "opacity-100" : "opacity-0",
              )}
            >
              <span className="text-[13px] font-semibold">Ledger</span>
              <span className="text-[11px] text-muted">accountability</span>
            </div>
          </div>

          {/* Nav — Monitor group at top */}
          <nav className="flex flex-1 flex-col px-2 pt-2">
            <SectionLabel expanded={expanded}>Monitor</SectionLabel>
            <div className="flex flex-col gap-1">
              {MONITOR.map((item) => (
                <NavItem
                  key={item.href}
                  item={item}
                  expanded={expanded}
                  pathname={pathname}
                />
              ))}
            </div>
          </nav>

          {/* Settings pinned to bottom, separated by a divider */}
          <div className="px-2">
            <div className="my-1 h-px bg-border" />
            <SectionLabel expanded={expanded}>Settings</SectionLabel>
            <NavItem item={SETTINGS} expanded={expanded} pathname={pathname} />
          </div>

          {/* Lock toggle */}
          <div className="px-2 pb-3 pt-1">
            <button
              onClick={() => setLocked((l) => !l)}
              aria-label={locked ? "Unlock sidebar" : "Lock sidebar open"}
              className="group flex h-9 w-full items-center gap-3 rounded-md px-2.5 text-muted outline-none transition-[background-color,color,transform] duration-150 ease-out hover:bg-foreground/5 hover:text-foreground active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-primary/40 motion-reduce:active:scale-100"
            >
              <span className="grid h-5 w-5 shrink-0 place-items-center">
                {locked ? (
                  <PanelLeftClose className="h-[18px] w-[18px]" strokeWidth={2} />
                ) : (
                  <PanelLeftOpen className="h-[18px] w-[18px]" strokeWidth={2} />
                )}
              </span>
              <span
                className={cn(
                  "whitespace-nowrap text-[13px] font-medium transition-opacity duration-150",
                  expanded ? "opacity-100" : "opacity-0",
                )}
              >
                {locked ? "Collapse" : "Lock open"}
              </span>
            </button>
          </div>
        </motion.aside>

        {/* Content: pushed when locked, untouched when hover-expanding (overlay). */}
        <div
          className="transition-[margin] duration-200 ease-in-out"
          style={{ marginLeft: locked ? EXPANDED : RAIL }}
        >
          <main className="mx-auto min-h-screen w-full max-w-[1400px] px-6 py-6">
            {children}
          </main>
        </div>
      </div>
    </TooltipProvider>
  );
}

/* Tiny uppercase section label, shown only when the rail is expanded. */
function SectionLabel({
  expanded,
  children,
}: {
  expanded: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "overflow-hidden px-2.5 transition-[height,opacity] duration-150",
        expanded ? "h-5 opacity-100" : "h-0 opacity-0",
      )}
    >
      <span className="text-[10px] font-semibold uppercase tracking-wider text-muted/70">
        {children}
      </span>
    </div>
  );
}

/* A single nav link; tooltip names it when the rail is collapsed. */
function NavItem({
  item,
  expanded,
  pathname,
}: {
  item: NavItemDef;
  expanded: boolean;
  pathname: string;
}) {
  const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
  const Icon = item.icon;
  const link = (
    <Link
      href={item.href}
      className={cn(
        "group relative flex h-9 items-center gap-3 rounded-md px-2.5 outline-none transition-[background-color,color] duration-150 ease-out focus-visible:ring-2 focus-visible:ring-accent/40",
        active
          ? "bg-foreground/[0.06] text-foreground"
          : "text-muted [@media(hover:hover)and(pointer:fine)]:hover:bg-foreground/[0.04] [@media(hover:hover)and(pointer:fine)]:hover:text-foreground",
      )}
    >
      {active && (
        <span className="absolute left-0 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-r-full bg-accent" />
      )}
      <span className="grid h-5 w-5 shrink-0 place-items-center">
        <Icon
          className="h-[17px] w-[17px] transition-transform duration-150 ease-out [@media(hover:hover)and(pointer:fine)]:group-hover:translate-x-px"
          strokeWidth={1.75}
        />
      </span>
      <span
        className={cn(
          "whitespace-nowrap text-[13px] font-medium transition-opacity duration-150",
          expanded ? "opacity-100" : "opacity-0",
        )}
      >
        {item.label}
      </span>
    </Link>
  );
  return expanded ? (
    link
  ) : (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right">{item.label}</TooltipContent>
    </Tooltip>
  );
}

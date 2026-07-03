"use client";

/*
 * ⌘K command palette (Linear/Vercel/Raycast pattern). Keyboard-first navigation
 * and quick actions across the console. Mounted once in the console shell;
 * opens on ⌘K / Ctrl+K (or the top-bar search button). Styling lives in
 * globals.css under `.warg-cmdk` so cmdk's keyboard/mouse [data-selected] state
 * drives a single highlight.
 */

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { Command } from "cmdk";
import {
  House,
  Pulse,
  ListChecks,
  Tray,
  Robot,
  Coins,
  Stack,
  ChartLineUp,
  ArrowCounterClockwise,
  SealCheck,
  GearSix,
  Plugs,
  PlugsConnected,
  Key,
  ShieldCheck,
  BookOpen,
  Sun,
  Moon,
  type Icon as PhosphorIcon,
} from "@phosphor-icons/react";

type Item = {
  label: string;
  icon: PhosphorIcon;
  keywords?: string;
  perform: (ctx: Ctx) => void;
};

type Ctx = {
  go: (href: string) => void;
  toggleTheme: () => void;
};

const GROUPS: { heading: string; items: Item[] }[] = [
  {
    heading: "Overview",
    items: [
      { label: "Overview", icon: House, keywords: "home dashboard health", perform: (c) => c.go("/console") },
    ],
  },
  {
    heading: "Monitor",
    items: [
      { label: "Activity", icon: Pulse, keywords: "monitor events feed log", perform: (c) => c.go("/console/monitor") },
      { label: "Approvals", icon: Tray, keywords: "review queue pending approve", perform: (c) => c.go("/console/monitor/approvals") },
      { label: "Agents", icon: Robot, keywords: "bots", perform: (c) => c.go("/console/monitor/agents") },
      { label: "Costs", icon: Coins, keywords: "spend tokens model usage", perform: (c) => c.go("/console/monitor/costs") },
    ],
  },
  {
    heading: "Governance",
    items: [
      { label: "Rules", icon: ListChecks, keywords: "policies rules intercept block guardrail", perform: (c) => c.go("/console/governance/rules") },
      { label: "Trust tiers", icon: Stack, keywords: "tiers trust agent risk", perform: (c) => c.go("/console/governance/tiers") },
      { label: "Rule activity", icon: ChartLineUp, keywords: "firings caught enforcement log", perform: (c) => c.go("/console/governance/rules/activity") },
    ],
  },
  {
    heading: "Reversibility",
    items: [
      { label: "Reversals", icon: ArrowCounterClockwise, keywords: "reversibility undo reverse compensation rollback", perform: (c) => c.go("/console/reversibility") },
    ],
  },
  {
    heading: "Integrity",
    items: [
      { label: "Checkpoints", icon: SealCheck, keywords: "integrity checkpoints signing key export evidence verify merkle", perform: (c) => c.go("/console/integrity") },
    ],
  },
  {
    heading: "Settings",
    items: [
      { label: "General", icon: GearSix, keywords: "settings workspace name", perform: (c) => c.go("/console/settings") },
      { label: "Connect agents", icon: Plugs, keywords: "gateway base url provider key mcp sdk inbound door", perform: (c) => c.go("/console/settings/connect") },
      { label: "Integrations", icon: PlugsConnected, keywords: "connectors stripe webhook compensation executor runtime undo outbound", perform: (c) => c.go("/console/settings/connectors") },
      { label: "API keys", icon: Key, keywords: "token secret", perform: (c) => c.go("/console/settings/keys") },
      { label: "Security", icon: ShieldCheck, keywords: "auth ingest", perform: (c) => c.go("/console/settings/security") },
    ],
  },
  {
    heading: "Actions",
    items: [
      { label: "Add MCP server", icon: PlugsConnected, keywords: "mcp proxy tool server register connect door", perform: (c) => c.go("/console/settings/connect?path=mcp") },
      { label: "Open documentation", icon: BookOpen, keywords: "docs help guide quickstart", perform: (c) => c.go("/docs") },
      { label: "Toggle theme", icon: Sun, keywords: "dark light appearance mode", perform: (c) => c.toggleTheme() },
    ],
  },
];

export function CommandMenu() {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const run = useCallback(
    (perform: (ctx: Ctx) => void) => {
      setOpen(false);
      perform({
        go: (href) => router.push(href),
        toggleTheme: () => setTheme(resolvedTheme === "dark" ? "light" : "dark"),
      });
    },
    [router, resolvedTheme, setTheme],
  );

  return (
    <Command.Dialog
      open={open}
      onOpenChange={setOpen}
      label="Command menu"
      className="warg-cmdk"
      // cmdk renders its own Radix Dialog; overlay/dialog are styled in globals.css.
    >
      <Command.Input placeholder="Search or jump to…" />
      <Command.List>
        <Command.Empty>No results found.</Command.Empty>
        {GROUPS.map((g) => (
          <Command.Group key={g.heading} heading={g.heading}>
            {g.items.map((it) => {
              const Icon = it.icon;
              return (
                <Command.Item
                  key={it.label}
                  value={`${it.label} ${it.keywords ?? ""}`}
                  onSelect={() => run(it.perform)}
                >
                  <Icon size={16} />
                  {it.label}
                </Command.Item>
              );
            })}
          </Command.Group>
        ))}
      </Command.List>
    </Command.Dialog>
  );
}

/* A search-input-shaped button for the top bar that opens the palette. */
export function CommandSearchButton() {
  const fireOpen = () => {
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "k", metaKey: true, bubbles: true }),
    );
  };
  return (
    <button
      type="button"
      onClick={fireOpen}
      className="flex h-7 items-center gap-2 rounded-md border border-border bg-background pl-2.5 pr-1.5 text-[12.5px] text-muted outline-none transition-colors duration-150 hover:border-border-strong hover:text-foreground focus-visible:border-accent"
    >
      <span>Search…</span>
      <kbd className="rounded border border-border bg-surface px-1 py-px font-sans text-[10px] font-medium text-faint">
        ⌘K
      </kbd>
    </button>
  );
}

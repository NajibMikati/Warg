"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Check, Desktop, Moon, Sun, SidebarSimple, CaretLineLeft, ArrowsOutLineHorizontal } from "@phosphor-icons/react";
import { PageHeader, ScaffoldContainer, ScaffoldSection, SettingsCard, Row, Divider, Switch } from "../ui";
import { useSidebarPref, type SidebarMode } from "@/components/sidebar-pref";
import { cn } from "@/lib/utils";

type ThemeChoice = "system" | "light" | "dark";

const CHOICES: { value: ThemeChoice; label: string; icon: typeof Sun }[] = [
  { value: "system", label: "System", icon: Desktop },
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
];

const SIDEBAR_CHOICES: { value: SidebarMode; label: string; hint: string; icon: typeof Sun }[] = [
  { value: "expanded", label: "Expanded", hint: "Labels always visible", icon: SidebarSimple },
  { value: "hover", label: "Expand on hover", hint: "Icons at rest, labels on hover", icon: ArrowsOutLineHorizontal },
  { value: "collapsed", label: "Collapsed", hint: "Icons only, no expand", icon: CaretLineLeft },
];

export default function AppearancePage() {
  const { theme, setTheme } = useTheme();
  const { mode, setMode, reduceMotion, setReduceMotion } = useSidebarPref();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const active = (mounted ? (theme as ThemeChoice) : "system") ?? "system";

  return (
    <ScaffoldContainer>
      <PageHeader title="Appearance" description="Personalize how the console looks on this device." />
      <ScaffoldSection
        title="Theme"
        description="Match your system, or lock the console to light or dark. Saved to this browser."
      >
        <SettingsCard>
          <div className="grid grid-cols-3 gap-3">
            {CHOICES.map((c) => {
              const selected = active === c.value;
              return (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setTheme(c.value)}
                  aria-pressed={selected}
                  className={cn(
                    "group flex flex-col gap-2.5 rounded-surface border p-2.5 text-left outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-accent/50",
                    selected
                      ? "border-accent ring-1 ring-accent/40"
                      : "border-border hover:border-border-strong",
                  )}
                >
                  <ThemePreview choice={c.value} />
                  <span className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-foreground">
                      <c.icon size={14} weight={selected ? "fill" : "regular"} />
                      {c.label}
                    </span>
                    {selected && <Check size={14} weight="bold" className="text-accent" />}
                  </span>
                </button>
              );
            })}
          </div>
        </SettingsCard>
      </ScaffoldSection>

      <ScaffoldSection
        title="Sidebar"
        description="How the navigation rail behaves. Expand on hover keeps the rail slim while one-click access stays a hover away."
      >
        <SettingsCard>
          <div className="grid grid-cols-3 gap-3">
            {SIDEBAR_CHOICES.map((c) => {
              const selected = mounted && mode === c.value;
              return (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setMode(c.value)}
                  aria-pressed={selected}
                  className={cn(
                    "group flex flex-col gap-2.5 rounded-surface border p-2.5 text-left outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-accent/50",
                    selected ? "border-accent ring-1 ring-accent/40" : "border-border hover:border-border-strong",
                  )}
                >
                  <RailPreview mode={c.value} />
                  <span className="flex flex-col gap-0.5">
                    <span className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-foreground">
                        <c.icon size={14} weight={selected ? "fill" : "regular"} />
                        {c.label}
                      </span>
                      {selected && <Check size={14} weight="bold" className="text-accent" />}
                    </span>
                    <span className="text-[11px] text-muted">{c.hint}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </SettingsCard>
      </ScaffoldSection>

      <ScaffoldSection
        title="Motion"
        description="The console keeps transitions short and purposeful. Reduce motion drops non-essential animation on this device, on top of your operating system setting."
      >
        <SettingsCard>
          <Row label="Reduce motion">
            <Switch
              checked={mounted && reduceMotion}
              onChange={() => setReduceMotion(!reduceMotion)}
              label="Reduce motion"
            />
          </Row>
          <Divider />
          <p className="text-[13px] text-muted">
            We always honor your system Reduce Motion preference. This switch turns it on for the
            console even when your device leaves it off.
          </p>
        </SettingsCard>
      </ScaffoldSection>
    </ScaffoldContainer>
  );
}

/* A tiny rail mock showing each sidebar mode at a glance. */
function RailPreview({ mode }: { mode: SidebarMode }) {
  const wide = mode === "expanded";
  return (
    <span className="relative flex h-16 overflow-hidden rounded-control border border-border bg-[var(--card)]">
      <span
        className={cn(
          "flex flex-col gap-1 border-r border-border bg-foreground/[0.04] transition-[width] duration-150 ease-out-expo p-1.5",
          wide ? "w-2/5" : "w-1/5",
        )}
      >
        {[0, 1, 2].map((i) => (
          <span key={i} className="flex items-center gap-1">
            <span className="h-1.5 w-1.5 shrink-0 rounded-[2px] bg-foreground/25" />
            {wide && <span className="h-1.5 flex-1 rounded-full bg-foreground/15" />}
          </span>
        ))}
        {mode === "hover" && (
          <span className="absolute left-[18%] top-1/2 h-1 w-1 -translate-y-1/2 rounded-full bg-accent" aria-hidden />
        )}
      </span>
      <span className="flex flex-1 flex-col gap-1 p-1.5">
        <span className="h-1.5 w-3/4 rounded-full bg-accent/60" />
        <span className="h-1.5 w-full rounded-full bg-foreground/10" />
        <span className="h-1.5 w-2/3 rounded-full bg-foreground/10" />
      </span>
    </span>
  );
}

/* A tiny chrome mock so each option reads at a glance. "system" is split. */
function ThemePreview({ choice }: { choice: ThemeChoice }) {
  if (choice === "system") {
    return (
      <span className="relative block h-16 overflow-hidden rounded-control border border-border">
        <span className="absolute inset-0 flex">
          <span className="w-1/2 overflow-hidden">
            <Mock dark={false} />
          </span>
          <span className="w-1/2 overflow-hidden border-l border-border">
            <Mock dark />
          </span>
        </span>
      </span>
    );
  }
  return (
    <span className="block h-16 overflow-hidden rounded-control border border-border">
      <Mock dark={choice === "dark"} />
    </span>
  );
}

function Mock({ dark }: { dark: boolean }) {
  return (
    <span className={cn("flex h-full w-full p-1.5", dark ? "bg-[#141619]" : "bg-[#F7F8F9]")}>
      <span className={cn("mr-1.5 h-full w-2 rounded-[3px]", dark ? "bg-white/10" : "bg-black/10")} />
      <span className="flex flex-1 flex-col gap-1">
        <span className="h-1.5 w-3/4 rounded-full bg-accent/70" />
        <span className={cn("h-1.5 w-full rounded-full", dark ? "bg-white/12" : "bg-black/10")} />
        <span className={cn("h-1.5 w-2/3 rounded-full", dark ? "bg-white/12" : "bg-black/10")} />
      </span>
    </span>
  );
}

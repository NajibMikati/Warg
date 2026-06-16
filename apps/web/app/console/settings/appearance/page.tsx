"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Check, Desktop, Moon, Sun } from "@phosphor-icons/react";
import { PageHeader, ScaffoldContainer, ScaffoldSection, SettingsCard } from "../ui";
import { cn } from "@/lib/utils";

type ThemeChoice = "system" | "light" | "dark";

const CHOICES: { value: ThemeChoice; label: string; icon: typeof Sun }[] = [
  { value: "system", label: "System", icon: Desktop },
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
];

export default function AppearancePage() {
  const { theme, setTheme } = useTheme();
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
                    "group flex flex-col gap-2.5 rounded-lg border p-2.5 text-left outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-accent/50",
                    selected
                      ? "border-accent ring-1 ring-accent/40"
                      : "border-border hover:border-border-strong",
                  )}
                >
                  <ThemePreview choice={c.value} />
                  <span className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-foreground">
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
    </ScaffoldContainer>
  );
}

/* A tiny chrome mock so each option reads at a glance. "system" is split. */
function ThemePreview({ choice }: { choice: ThemeChoice }) {
  if (choice === "system") {
    return (
      <span className="relative block h-16 overflow-hidden rounded-md border border-border">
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
    <span className="block h-16 overflow-hidden rounded-md border border-border">
      <Mock dark={choice === "dark"} />
    </span>
  );
}

function Mock({ dark }: { dark: boolean }) {
  return (
    <span className={cn("flex h-full w-full p-1.5", dark ? "bg-[#141619]" : "bg-[#F7F8F9]")}>
      <span className={cn("mr-1.5 h-full w-2 rounded-sm", dark ? "bg-white/10" : "bg-black/10")} />
      <span className="flex flex-1 flex-col gap-1">
        <span className="h-1.5 w-3/4 rounded-full bg-accent/70" />
        <span className={cn("h-1.5 w-full rounded-full", dark ? "bg-white/12" : "bg-black/10")} />
        <span className={cn("h-1.5 w-2/3 rounded-full", dark ? "bg-white/12" : "bg-black/10")} />
      </span>
    </span>
  );
}

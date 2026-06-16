"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Moon, Sun } from "@phosphor-icons/react";
import { PageHeader, ScaffoldContainer, ScaffoldSection, SettingsCard, Row, Divider } from "../ui";
import { useSidebarPref, type SidebarMode } from "@/components/sidebar-pref";
import { cn } from "@/lib/utils";

const SIDEBAR_OPTIONS: { value: SidebarMode; label: string }[] = [
  { value: "hover", label: "Expand on hover" },
  { value: "expanded", label: "Expanded" },
  { value: "collapsed", label: "Collapsed" },
];

export default function AppearancePage() {
  const { resolvedTheme, setTheme } = useTheme();
  const { mode, setMode } = useSidebarPref();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const dark = mounted && resolvedTheme === "dark";

  return (
    <ScaffoldContainer>
      <PageHeader title="Appearance" description="Choose how the console looks and behaves." />
      <ScaffoldSection title="Interface" description="Theme and sidebar behavior for this browser.">
        <SettingsCard>
      <Row label="Theme">
        <button
          type="button"
          onClick={() => setTheme(dark ? "light" : "dark")}
          className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-background px-3 text-[13px] outline-none transition-colors duration-150 hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          {dark ? <Sun size={16} /> : <Moon size={16} />}
          {dark ? "Switch to light" : "Switch to dark"}
        </button>
      </Row>

      <Divider />

      <Row label="Sidebar">
        <div className="inline-flex items-center rounded-md border border-border bg-background p-0.5">
          {SIDEBAR_OPTIONS.map((o) => (
            <button
              key={o.value}
              type="button"
              onClick={() => setMode(o.value)}
              aria-pressed={mode === o.value}
              className={cn(
                "h-7 rounded px-2.5 text-[12.5px] outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-accent/50",
                mode === o.value
                  ? "bg-foreground/[0.08] font-medium text-foreground"
                  : "text-muted hover:text-foreground",
              )}
            >
              {o.label}
            </button>
          ))}
        </div>
      </Row>
        </SettingsCard>
      </ScaffoldSection>
    </ScaffoldContainer>
  );
}

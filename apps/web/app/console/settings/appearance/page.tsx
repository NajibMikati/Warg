"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Moon, Sun } from "@phosphor-icons/react";
import { PageHeader, ScaffoldContainer, ScaffoldSection, SettingsCard, Row } from "../ui";

export default function AppearancePage() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const dark = mounted && resolvedTheme === "dark";

  return (
    <ScaffoldContainer>
      <PageHeader title="Appearance" description="Choose how the console looks and behaves." />
      <ScaffoldSection title="Interface" description="Theme for this browser.">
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
        </SettingsCard>
      </ScaffoldSection>
    </ScaffoldContainer>
  );
}

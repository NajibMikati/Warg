"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";
import { Section, Row } from "../ui";

export default function AppearancePage() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const dark = mounted && resolvedTheme === "dark";

  return (
    <Section title="Appearance" description="Choose how the console looks.">
      <Row label="Theme">
        <button
          type="button"
          onClick={() => setTheme(dark ? "light" : "dark")}
          className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-background px-3 text-[13px] outline-none transition-colors duration-150 hover:bg-foreground/5 active:scale-[0.98] motion-reduce:active:scale-100"
        >
          {dark ? <Sun className="h-4 w-4" strokeWidth={2} /> : <Moon className="h-4 w-4" strokeWidth={2} />}
          {dark ? "Switch to light" : "Switch to dark"}
        </button>
      </Row>
    </Section>
  );
}

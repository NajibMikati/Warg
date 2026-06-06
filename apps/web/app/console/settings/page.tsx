"use client";

import { useEffect, useState } from "react";
import { Section, Row, Divider } from "./ui";

const NAME_KEY = "warg.workspace.name";
const DEFAULT_NAME = "Northwind Trading Co.";

export default function GeneralPage() {
  const [name, setName] = useState(DEFAULT_NAME);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(NAME_KEY);
      if (stored) setName(stored);
    } catch {}
  }, []);

  const save = (v: string) => {
    setName(v);
    try {
      localStorage.setItem(NAME_KEY, v);
    } catch {}
  };

  return (
    <Section title="General" description="Your workspace identity and environment.">
      <Row label="Workspace name">
        <input
          value={name}
          onChange={(e) => save(e.target.value)}
          className="h-9 w-full max-w-xs rounded-md border border-border bg-background px-2.5 text-[13px] outline-none transition-colors duration-150 focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30"
        />
      </Row>
      <Divider />
      <Row label="Environment">
        <div className="flex items-center gap-2">
          <span className="rounded bg-foreground/[0.07] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
            Demo
          </span>
          <span className="rounded border border-verified/40 bg-verified/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-verified">
            Production
          </span>
        </div>
      </Row>
    </Section>
  );
}

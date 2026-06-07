"use client";

import { useEffect, useState } from "react";
import { Section, Row, Divider } from "./ui";
import { useWorkspace } from "@/lib/workspace";

export default function GeneralPage() {
  const { workspace, rename } = useWorkspace();
  const [name, setName] = useState(workspace.name);

  useEffect(() => {
    setName(workspace.name);
  }, [workspace.name]);

  const save = (v: string) => {
    setName(v);
    rename(workspace.id, v);
  };

  const prod = workspace.env === "production";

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
      <Row label="Account ID">
        <span className="font-mono text-[12.5px] text-secondary">{workspace.accountId}</span>
      </Row>
      <Divider />
      <Row label="Environment">
        <span
          className={
            prod
              ? "rounded border border-verified/40 bg-verified/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-verified"
              : "rounded border border-border bg-foreground/[0.05] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted"
          }
        >
          {prod ? "Production" : "Development"}
        </span>
      </Row>
    </Section>
  );
}

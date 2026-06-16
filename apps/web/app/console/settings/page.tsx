"use client";

import { useEffect, useState } from "react";
import { PageHeader, ScaffoldContainer, ScaffoldSection, SettingsCard, Row, Divider, StatusChip } from "./ui";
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
    <ScaffoldContainer>
      <PageHeader title="General" description="Your workspace identity and environment." />
      <ScaffoldSection title="Workspace" description="How this workspace is identified across the console and the evidence it records.">
        <SettingsCard>
        <Row label="Workspace name">
          <input
            value={name}
            onChange={(e) => save(e.target.value)}
            aria-label="Workspace name"
            className="h-9 w-full max-w-xs rounded-md border border-border bg-inset px-2.5 text-[13px] outline-none transition-colors duration-150 focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30"
          />
        </Row>
        <Divider />
        <Row label="Account ID">
          <span className="truncate font-mono text-[12.5px] tabular-nums text-secondary">
            {workspace.accountId}
          </span>
        </Row>
        <Divider />
        <Row label="Environment">
          <StatusChip tone={prod ? "verified" : "neutral"} dot>
            {prod ? "Production" : "Development"}
          </StatusChip>
        </Row>
        </SettingsCard>
      </ScaffoldSection>
    </ScaffoldContainer>
  );
}

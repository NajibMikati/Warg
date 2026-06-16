"use client";

import { useEffect, useState } from "react";
import {
  PageHeader,
  ScaffoldContainer,
  ScaffoldSection,
  SettingsCard,
  CardFooter,
  Row,
  Divider,
  StatusChip,
} from "./ui";
import { CopyField } from "./copy";
import { useWorkspace } from "@/lib/workspace";

export default function GeneralPage() {
  const { workspace, rename } = useWorkspace();
  const [name, setName] = useState(workspace.name);

  useEffect(() => {
    setName(workspace.name);
  }, [workspace.name]);

  const dirty = name.trim() !== workspace.name && name.trim().length > 0;
  const save = () => dirty && rename(workspace.id, name.trim());
  const prod = workspace.env === "production";

  return (
    <ScaffoldContainer>
      <PageHeader title="General" description="Your workspace identity and the scope of the evidence it records." />

      <ScaffoldSection
        title="Workspace"
        description="The display name shown across the console and stamped onto exported evidence."
      >
        <SettingsCard
          footer={
            <CardFooter helper={dirty ? "Unsaved changes" : "This name appears on evidence bundles."}>
              <button
                type="button"
                onClick={save}
                disabled={!dirty}
                className="inline-flex h-8 items-center rounded-md bg-accent px-3.5 text-[12.5px] font-medium text-white outline-none transition-colors duration-150 hover:bg-accent-hover focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50"
              >
                Save changes
              </button>
            </CardFooter>
          }
        >
          <Row label="Workspace name">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && save()}
              aria-label="Workspace name"
              className="h-9 w-full max-w-xs rounded-md border border-border bg-inset px-2.5 text-[13px] outline-none transition-colors duration-150 focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30"
            />
          </Row>
          <Divider />
          <Row label="Environment">
            <StatusChip tone={prod ? "verified" : "accent"} dot>
              {prod ? "Production" : "Development"}
            </StatusChip>
          </Row>
        </SettingsCard>
      </ScaffoldSection>

      <ScaffoldSection
        title="Identifiers"
        description="The account scope every API read and recorded event is bound to. Reference these when you reach out to support."
      >
        <SettingsCard mode="list">
          <div className="flex flex-col gap-1.5 px-3.5 py-3.5">
            <span className="text-[12px] font-medium text-secondary">Account ID</span>
            <CopyField value={workspace.accountId} />
          </div>
          <div className="flex flex-col gap-1.5 px-3.5 py-3.5">
            <span className="text-[12px] font-medium text-secondary">Workspace ID</span>
            <CopyField value={workspace.id} />
          </div>
        </SettingsCard>
      </ScaffoldSection>
    </ScaffoldContainer>
  );
}

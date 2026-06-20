"use client";

import { useEffect, useState } from "react";
import { Warning } from "@phosphor-icons/react";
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
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogClose,
} from "@/components/ui/dialog";
import { useWorkspace } from "@/lib/workspace";

export default function GeneralPage() {
  const { workspace, rename, remove } = useWorkspace();
  const [name, setName] = useState(workspace.name);
  const [deleteOpen, setDeleteOpen] = useState(false);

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
                className="ui-press inline-flex h-8 items-center rounded-lg bg-accent px-3.5 text-[13px] font-medium text-white outline-none [@media(hover:hover)and(pointer:fine)]:hover:bg-accent-hover focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50"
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
              className="h-9 w-full max-w-xs rounded-lg border border-border bg-background px-2.5 text-[13px] outline-none transition-colors duration-150 focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30"
            />
          </Row>
          <Divider />
          <Row label="Environment">
            <StatusChip tone={prod ? "verified" : "accent"}>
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
            <span className="text-[13px] font-medium text-secondary">Account ID</span>
            <CopyField value={workspace.accountId} />
          </div>
          <div className="flex flex-col gap-1.5 px-3.5 py-3.5">
            <span className="text-[13px] font-medium text-secondary">Workspace ID</span>
            <CopyField value={workspace.id} />
          </div>
        </SettingsCard>
      </ScaffoldSection>

      <ScaffoldSection
        title="Danger zone"
        description="Irreversible actions. Deleting a workspace detaches it from this console. Recorded evidence is retained on the backend for your audit trail and is never altered."
      >
        <div className="rounded-xl border border-tampered/30 bg-card">
          <div className="flex items-center justify-between gap-4 p-4">
            <div className="min-w-0">
              <p className="text-[13px] font-medium text-foreground">Delete this workspace</p>
              <p className="mt-0.5 text-pretty text-[13px] text-muted">
                Removes {workspace.name} from the console. You can re-add it later with the same
                account ID to see its evidence again.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              className="ui-press inline-flex h-8 shrink-0 items-center rounded-lg border border-tampered/40 px-3 text-[13px] font-medium text-tampered outline-none [@media(hover:hover)and(pointer:fine)]:hover:bg-tampered/10 focus-visible:ring-2 focus-visible:ring-tampered/40"
            >
              Delete workspace
            </button>
          </div>
        </div>
      </ScaffoldSection>

      <DeleteWorkspaceDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        name={workspace.name}
        onConfirm={() => remove(workspace.id)}
      />
    </ScaffoldContainer>
  );
}

function DeleteWorkspaceDialog({
  open,
  onOpenChange,
  name,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  name: string;
  onConfirm: () => void;
}) {
  const [confirm, setConfirm] = useState("");
  const matches = confirm.trim() === name;

  useEffect(() => {
    if (!open) setConfirm("");
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showClose={false} className="p-0">
        <div className="flex flex-col gap-3 p-5">
          <div className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-tampered/10 text-tampered">
              <Warning size={17} weight="fill" />
            </span>
            <DialogTitle className="text-[14px] font-medium text-foreground">
              Delete {name}?
            </DialogTitle>
          </div>
          <DialogDescription className="text-pretty text-[13px] leading-relaxed text-muted">
            This removes the workspace from your console. Recorded evidence stays intact on the
            backend and is never altered. To continue, type the workspace name below.
          </DialogDescription>
          <input
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder={name}
            aria-label="Type the workspace name to confirm"
            autoFocus
            className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-[13px] outline-none transition-colors duration-150 focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30"
          />
          <div className="mt-1 flex justify-end gap-2">
            <DialogClose asChild>
              <button
                type="button"
                className="inline-flex h-8 items-center rounded-lg border border-border px-3 text-[13px] font-medium text-secondary outline-none transition-colors duration-150 hover:border-border-strong hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
              >
                Cancel
              </button>
            </DialogClose>
            <button
              type="button"
              disabled={!matches}
              onClick={onConfirm}
              className="ui-press inline-flex h-8 items-center rounded-lg bg-tampered px-3 text-[13px] font-medium text-white outline-none [@media(hover:hover)and(pointer:fine)]:hover:bg-tampered/90 focus-visible:ring-2 focus-visible:ring-tampered/50 disabled:opacity-40"
            >
              Delete workspace
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

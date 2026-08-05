"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ArrowCounterClockwise, Warning } from "@phosphor-icons/react";
import {
  PageHeader,
  ScaffoldContainer,
  ScaffoldSection,
  SettingsCard,
  CardFooter,
  Row,
  Input,
  PrimaryButton,
} from "./ui";
import { CopyField } from "./copy";
import { firstGrapheme, workspaceMarkColor } from "@/components/workspace-switcher";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogClose,
} from "@/components/ui/dialog";
import { useWorkspace } from "@/lib/workspace";

export default function GeneralPage() {
  const { workspace, rename, setIcon, remove } = useWorkspace();
  const [name, setName] = useState(workspace.name);
  // Clamp legacy stored values too — the field edits ONE glyph, never a word.
  const [icon, setIconValue] = useState(firstGrapheme(workspace.icon ?? ""));
  const [deleteOpen, setDeleteOpen] = useState(false);

  useEffect(() => {
    setName(workspace.name);
    setIconValue(firstGrapheme(workspace.icon ?? ""));
  }, [workspace.name, workspace.icon]);

  const nameDirty = name.trim() !== workspace.name && name.trim().length > 0;
  // The mark is ONE glyph by contract — whatever was typed, only the first
  // grapheme is stored (pasting a word can't overflow the tile).
  const iconGlyph = firstGrapheme(icon);
  const iconDirty = iconGlyph !== (workspace.icon ?? "");
  const dirty = nameDirty || iconDirty;
  const save = () => {
    if (!dirty) return;
    if (nameDirty) rename(workspace.id, name.trim());
    if (iconDirty) setIcon(workspace.id, iconGlyph);
    toast("Workspace updated", {
      description: nameDirty ? `Now “${name.trim()}”` : "Icon saved",
    });
  };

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
              <PrimaryButton onClick={save} disabled={!dirty}>
                Save changes
              </PrimaryButton>
            </CardFooter>
          }
        >
          <Row label="Workspace icon">
            <IconPicker
              icon={icon}
              fallbackLetter={(name || workspace.name).slice(0, 1).toUpperCase()}
              fallbackColor={workspaceMarkColor(name || workspace.name || "?")}
              onChange={setIconValue}
            />
          </Row>
          <Row label="Workspace name">
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && save()}
              aria-label="Workspace name"
              className="max-w-xs"
            />
          </Row>
        </SettingsCard>
      </ScaffoldSection>

      <ScaffoldSection
        title="Identifiers"
        description="The scope every API read and recorded event is bound to."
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
        description="Irreversible actions. Recorded evidence is never altered."
      >
        <div className="rounded-surface border border-tampered/30 bg-card">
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
              className="ui-press inline-flex h-8 shrink-0 items-center rounded-control border border-tampered/40 px-3 text-[13px] font-medium text-tampered outline-none [@media(hover:hover)and(pointer:fine)]:hover:bg-tampered/10 focus-visible:ring-2 focus-visible:ring-tampered/40"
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

/* ── Icon picker ────────────────────────────────────────────────────────────
 * The mark is CHOSEN, never typed (a text field invited words, overflow, and
 * false dirty states). Click the tile → a popover with the default monogram
 * plus a curated emoji grid. Selection previews immediately; Save commits. */

const ICON_CHOICES = [
  "🏢", "🚀", "🛡️", "⚡", "🤖", "🧠",
  "🔒", "🔑", "📦", "🧭", "⚙️", "🛰️",
  "🧪", "📊", "💳", "🛒", "🏦", "🌐",
  "💬", "🧾", "🪝", "📮", "🧰", "⭐",
] as const;

function IconPicker({
  icon,
  fallbackLetter,
  fallbackColor,
  onChange,
}: {
  icon: string;
  fallbackLetter: string;
  fallbackColor: string;
  onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const pick = (v: string) => {
    onChange(v);
    setOpen(false);
  };

  return (
    <div ref={ref} className="relative flex items-center gap-2.5">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Change workspace icon"
        className="ui-tap relative h-11 w-11 shrink-0 rounded-control outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
      >
        {icon.trim() ? (
          <span className="grid h-full w-full place-items-center rounded-control bg-inset text-[22px] leading-none">
            {icon}
          </span>
        ) : (
          <span
            className="grid h-full w-full place-items-center rounded-control text-[17px] font-semibold leading-none text-white shadow-[inset_0_1px_0_rgb(255_255_255_/_0.25)] ring-1 ring-inset ring-black/[0.06]"
            style={{ backgroundColor: fallbackColor }}
          >
            {fallbackLetter}
          </span>
        )}
      </button>
      <span className="text-[12.5px] text-faint">{icon.trim() ? "Custom icon" : "Auto from name"}</span>

      {open && (
        <div
          role="dialog"
          aria-label="Choose workspace icon"
          className="ui-enter absolute left-0 top-[calc(100%+6px)] z-20 w-[252px] rounded-surface border border-border-strong bg-card p-2 shadow-lg"
        >
          <div className="grid grid-cols-6 gap-0.5">
            {ICON_CHOICES.map((e) => (
              <button
                key={e}
                type="button"
                onClick={() => pick(e)}
                aria-label={`Use ${e}`}
                className={cnPickCell(icon === e)}
              >
                {e}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => pick("")}
            className="ui-tap mt-1.5 flex w-full items-center gap-2 rounded-control border-t border-border px-2 pb-1 pt-2 text-[12.5px] text-muted outline-none [@media(hover:hover)and(pointer:fine)]:hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            <span
              className="grid h-6 w-6 shrink-0 place-items-center rounded-[6px] text-[12px] font-semibold leading-none text-white"
              style={{ backgroundColor: fallbackColor }}
            >
              {fallbackLetter}
            </span>
            Use the letter monogram
            {!icon.trim() && <ArrowCounterClockwise size={13} className="ml-auto text-faint" />}
          </button>
        </div>
      )}
    </div>
  );
}

function cnPickCell(selected: boolean): string {
  return [
    "ui-tap grid h-9 w-9 place-items-center rounded-control text-[19px] leading-none outline-none",
    "[@media(hover:hover)and(pointer:fine)]:hover:bg-foreground/[0.05] focus-visible:ring-2 focus-visible:ring-accent/40",
    selected ? "bg-accent/[0.1] ring-1 ring-accent/40" : "",
  ].join(" ");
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
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-control bg-tampered/10 text-tampered">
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
          <Input
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder={name}
            aria-label="Type the workspace name to confirm"
            autoFocus
          />
          <div className="mt-1 flex justify-end gap-2">
            <DialogClose asChild>
              <button
                type="button"
                className="inline-flex h-8 items-center rounded-control border border-border px-3 text-[13px] font-medium text-secondary outline-none transition-colors duration-150 hover:border-border-strong hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
              >
                Cancel
              </button>
            </DialogClose>
            <button
              type="button"
              disabled={!matches}
              onClick={onConfirm}
              className="ui-press inline-flex h-8 items-center rounded-control bg-tampered px-3 text-[13px] font-medium text-white outline-none [@media(hover:hover)and(pointer:fine)]:hover:bg-tampered/90 focus-visible:ring-2 focus-visible:ring-tampered/50 disabled:opacity-40"
            >
              Delete workspace
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

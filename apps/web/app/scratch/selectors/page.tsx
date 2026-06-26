"use client";

/*
 * THROWAWAY preview — Phase 2 selector family (PRIMITIVES.md step 2).
 * Renders Menu (status selector / trailing-meta grammar / groups + destructive),
 * Pill (trigger / label / toggle), Select, Segmented, Toggle, SubMenu, and the
 * CommandPalette — in light and forced-dark. Delete once the family is signed off.
 *
 * Note: Popover/Dialog content renders in a portal at <body>, so it follows the
 * GLOBAL theme, not the per-panel `.dark` wrapper. Theme verification therefore
 * uses the STATIC inline <Menu> bodies (not portaled); the interactive triggers
 * below demonstrate behavior in the global theme.
 */

import { useState } from "react";
import {
  Plus,
  Copy,
  PencilSimple,
  Tag,
  Bell,
  Trash,
  Robot,
  ArrowsDownUp,
} from "@phosphor-icons/react";
import { StatusGlyph } from "@/components/console/status-glyph";
import {
  Menu,
  MenuGroup,
  MenuItem,
  MenuSeparator,
  MenuPopover,
  SubMenu,
  CommandPalette,
} from "@/components/console/menu";
import { PillTrigger, PillLabel, PillToggle } from "@/components/console/pill";
import { Select } from "@/components/console/select";
import { Segmented } from "@/components/console/segmented";
import { Toggle } from "@/components/console/toggle";

function Box({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex w-[280px] flex-col gap-2">
      <div className="text-[12px] text-muted">{title}</div>
      <div className="overflow-hidden rounded-[8px] border border-border bg-card">{children}</div>
    </div>
  );
}

/** Static status selector — the canonical Linear-style picker. */
function StatusMenu() {
  return (
    <Menu placeholder="Set status…">
      <MenuGroup>
        <MenuItem
          label="Verified"
          leading={<StatusGlyph state="verified" dense />}
          trailing={{ kind: "check", selected: true }}
        />
        <MenuItem
          label="Pending"
          leading={<StatusGlyph state="pending" dense />}
          trailing={{ kind: "numeric", value: "1" }}
        />
        <MenuItem
          label="Held"
          leading={<StatusGlyph state="held" dense />}
          trailing={{ kind: "numeric", value: "2" }}
        />
        <MenuItem
          label="Blocked"
          leading={<StatusGlyph state="blocked" dense />}
          trailing={{ kind: "numeric", value: "3" }}
        />
        <MenuItem
          label="Tampered"
          leading={<StatusGlyph state="tampered" dense />}
          trailing={{ kind: "numeric", value: "4" }}
        />
        <MenuItem
          label="Reversed"
          leading={<StatusGlyph state="reversed" dense />}
          trailing={{ kind: "numeric", value: "5" }}
        />
      </MenuGroup>
    </Menu>
  );
}

/** Static menu exercising every trailing-meta kind + a submenu. */
function GrammarMenu() {
  return (
    <Menu placeholder="Filter actions…" shortcut="⌘K">
      <MenuGroup heading="Actions">
        <MenuItem label="New rule" leading={<Plus size={15} />} trailing={{ kind: "key", keys: "C" }} />
        <MenuItem label="Copy link" leading={<Copy size={15} />} trailing={{ kind: "chord", text: "P then C" }} />
        <MenuItem label="Rename" leading={<PencilSimple size={15} />} trailing={{ kind: "value", value: "checkout" }} />
        <SubMenu label="Apply label" leading={<Tag size={15} />}>
          <MenuGroup>
            <MenuItem label="payments" leading={<span className="h-2 w-2 rounded-full bg-verified" />} />
            <MenuItem label="risk" leading={<span className="h-2 w-2 rounded-full bg-blocked" />} />
            <MenuItem label="refunds" leading={<span className="h-2 w-2 rounded-full bg-accent" />} />
          </MenuGroup>
        </SubMenu>
      </MenuGroup>
      <MenuSeparator />
      <MenuGroup heading="Notify">
        <MenuItem label="Subscribe" leading={<Bell size={15} />} trailing={{ kind: "key", keys: "S" }} />
      </MenuGroup>
      <MenuSeparator />
      <MenuGroup>
        <MenuItem label="Delete rule" leading={<Trash size={15} />} destructive trailing={{ kind: "key", keys: "⌫" }} />
      </MenuGroup>
    </Menu>
  );
}

function Panel({ label, dark }: { label: string; dark?: boolean }) {
  return (
    <div className={dark ? "dark" : undefined}>
      <div className="rounded-xl border border-border bg-background p-8">
        <div className="mb-5 text-[13px] font-medium text-foreground">{label}</div>
        <div className="flex flex-wrap gap-8">
          <Box title="Menu — status selector">
            <StatusMenu />
          </Box>
          <Box title="Menu — trailing-meta grammar + submenu">
            <GrammarMenu />
          </Box>
        </div>
      </div>
    </div>
  );
}

export default function SelectorsPreviewPage() {
  const [range, setRange] = useState<"24h" | "7d" | "30d">("30d");
  const [tog, setTog] = useState(true);
  const [tog2, setTog2] = useState(false);
  const [props, setProps] = useState<Record<string, boolean>>({ priority: true, labels: false, due: false });
  const [status, setStatus] = useState("Verified");
  const [agent, setAgent] = useState("checkout-agent");
  const [palette, setPalette] = useState(false);

  return (
    <div className="min-h-screen bg-background p-10 font-sans text-foreground">
      <h1 className="text-[18px] font-semibold tracking-tight">Selector family — preview</h1>
      <p className="mt-1 text-[13px] text-muted">
        One Menu body in two wrappers (Popover · Dialog); Pill · Select · Segmented · Toggle.
        Throwaway route; delete after sign-off.
      </p>

      {/* Interactive controls — single instance (portals follow the global theme). */}
      <div className="mt-8 rounded-xl border border-border bg-background p-8">
        <div className="mb-5 text-[13px] font-medium text-foreground">Interactive</div>
        <div className="flex flex-wrap items-center gap-x-8 gap-y-6">
          <div className="flex flex-col gap-2">
            <span className="text-[11px] text-muted">Pill · trigger → Menu</span>
            <MenuPopover
              searchable
              placeholder="Set status…"
              trigger={<PillTrigger label={status} leading={<StatusGlyph state="verified" dense />} />}
            >
              <MenuGroup>
                {["Verified", "Pending", "Held", "Blocked", "Tampered", "Reversed"].map((s) => (
                  <MenuItem
                    key={s}
                    label={s}
                    leading={<StatusGlyph state={s.toLowerCase() as never} dense />}
                    trailing={{ kind: "check", selected: s === status }}
                    onSelect={() => setStatus(s)}
                  />
                ))}
              </MenuGroup>
            </MenuPopover>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-[11px] text-muted">Pill · label (dot + text)</span>
            <div className="flex items-center gap-2">
              <PillLabel label="verified" dotClassName="bg-verified" />
              <PillLabel label="blocked" dotClassName="bg-blocked" />
              <PillLabel label="tampered" dotClassName="bg-tampered" />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-[11px] text-muted">Pill · toggle cloud</span>
            <div className="flex items-center gap-2">
              {(["priority", "labels", "due"] as const).map((k) => (
                <PillToggle
                  key={k}
                  label={k}
                  on={props[k]}
                  onClick={() => setProps((p) => ({ ...p, [k]: !p[k] }))}
                />
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-[11px] text-muted">Select (label-left, opens Menu)</span>
            <Select label="Agent" value={agent}>
              <MenuGroup>
                {["checkout-agent", "support-agent", "billing-agent"].map((a) => (
                  <MenuItem
                    key={a}
                    label={a}
                    leading={<Robot size={15} />}
                    trailing={{ kind: "check", selected: a === agent }}
                    onSelect={() => setAgent(a)}
                  />
                ))}
              </MenuGroup>
            </Select>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-[11px] text-muted">Segmented (active = inset wash)</span>
            <Segmented
              ariaLabel="Range"
              value={range}
              onChange={setRange}
              options={[
                { value: "24h", label: "24h" },
                { value: "7d", label: "7d" },
                { value: "30d", label: "30d" },
              ]}
            />
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-[11px] text-muted">Toggle (on / off / disabled)</span>
            <div className="flex items-center gap-3">
              <Toggle checked={tog} onChange={setTog} ariaLabel="one" />
              <Toggle checked={tog2} onChange={setTog2} ariaLabel="two" />
              <Toggle checked={false} onChange={() => {}} disabled ariaLabel="disabled" />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-[11px] text-muted">Command palette (⌘K shell)</span>
            <button
              type="button"
              onClick={() => setPalette(true)}
              className="inline-flex h-7 items-center gap-2 rounded-md border border-border bg-background px-2.5 text-[12.5px] text-muted outline-none hover:border-border-strong hover:text-foreground"
            >
              <ArrowsDownUp size={13} /> Open palette
            </button>
          </div>
        </div>
      </div>

      <div className="mt-8 flex flex-col gap-8 xl:flex-row">
        <Panel label="Light" />
        <Panel label="Dark" dark />
      </div>

      <CommandPalette open={palette} onOpenChange={setPalette}>
        <MenuGroup heading="Navigate">
          <MenuItem label="Approvals" leading={<Bell size={15} />} trailing={{ kind: "chord", text: "G then A" }} />
          <MenuItem label="Costs" leading={<ArrowsDownUp size={15} />} trailing={{ kind: "chord", text: "G then C" }} />
          <MenuItem label="Agents" leading={<Robot size={15} />} trailing={{ kind: "chord", text: "G then R" }} />
        </MenuGroup>
        <MenuSeparator />
        <MenuGroup heading="Actions">
          <MenuItem label="New rule" leading={<Plus size={15} />} trailing={{ kind: "key", keys: "C" }} />
          <MenuItem label="Toggle theme" leading={<PencilSimple size={15} />} trailing={{ kind: "key", keys: "T" }} />
        </MenuGroup>
      </CommandPalette>
    </div>
  );
}

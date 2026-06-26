"use client";

/*
 * THROWAWAY preview — Phase 3 Button + Row formalization (PRIMITIVES.md step 3).
 * Buttons (every variant × size × state) and the List/Row grammar (identity +
 * props, hover/selected wash, default vs dense rhythm, group header, reflow) in
 * light + forced-dark. Delete once signed off.
 */

import { useState } from "react";
import { Plus, ArrowsClockwise } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { StatusGlyph } from "@/components/console/status-glyph";
import {
  ListView,
  ListRow,
  ListIdentity,
  ListProps,
  ListGroupHeader,
  Prop,
} from "@/components/console/list";
import { PillLabel } from "@/components/console/pill";

const VARIANTS = ["primary", "neutral", "ghost", "danger", "dangerSolid", "link"] as const;
const SIZES = ["sm", "md", "lg"] as const;

function Buttons() {
  return (
    <div className="flex flex-col gap-4">
      {SIZES.map((size) => (
        <div key={size} className="flex flex-wrap items-center gap-3">
          <span className="w-8 text-[11px] text-faint">{size}</span>
          {VARIANTS.map((variant) => (
            <Button key={variant} variant={variant} size={size}>
              {variant}
            </Button>
          ))}
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-3">
        <span className="w-8 text-[11px] text-faint">misc</span>
        <Button variant="primary" size="md">
          <Plus size={14} /> With icon
        </Button>
        <Button variant="neutral" size="icon" aria-label="refresh">
          <ArrowsClockwise size={14} />
        </Button>
        <Button variant="primary" disabled>
          Disabled
        </Button>
        <Button variant="primary" loading>
          Loading
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <span className="w-8 text-[11px] text-faint">pair</span>
        <span className="text-[11px] text-muted">decision moment (Approve + Deny) — Deny stays quiet until hover:</span>
        <Button variant="danger" size="sm">Deny</Button>
        <Button variant="primary" size="sm">Approve</Button>
      </div>
    </div>
  );
}

function Rows() {
  const [open, setOpen] = useState(true);
  const [sel, setSel] = useState(1);
  return (
    <div className="flex flex-col gap-6">
      {/* default rhythm, selectable (list-beside-pane) */}
      <div>
        <div className="mb-2 text-[12px] text-muted">Default rhythm · selectable (wash, no edge)</div>
        <ListView>
          {[
            ["checkout-agent", "verified", "refund processed", "$0.12", "6 steps"],
            ["support-agent", "tampered", "integrity failed", "$0.04", "step 6"],
            ["billing-agent", "pending", "awaiting approval", "$1.20", "2 steps"],
          ].map(([name, state, summary, cost, steps], i) => (
            <ListRow key={i} selected={sel === i} onClick={() => setSel(i)}>
              <ListIdentity>
                <StatusGlyph state={state as never} dense />
                <span className="truncate text-foreground">{name}</span>
                <span className="truncate text-muted">· {summary}</span>
              </ListIdentity>
              <ListProps>
                <Prop priority="md" className="text-muted">{steps}</Prop>
                <Prop className="text-foreground">{cost}</Prop>
              </ListProps>
            </ListRow>
          ))}
        </ListView>
      </div>

      {/* grouped, dense instance rows under one quiet header */}
      <div>
        <div className="mb-2 text-[12px] text-muted">Grouped · dense instance rows under one header</div>
        <ListView>
          <ListGroupHeader label="issue_refund · clothing-support" count={27} open={open} onToggle={() => setOpen((v) => !v)}>
            <PillLabel label="tampered 114" dotClassName="bg-tampered" />
          </ListGroupHeader>
          {open &&
            [
              ["$45.00", "2m ago"],
              ["$110.00", "8m ago"],
              ["$22.50", "14m ago"],
            ].map(([amt, age], i) => (
              <ListRow key={i} dense onClick={() => {}} className="pl-6">
                <ListIdentity>
                  <span className="text-foreground">{amt}</span>
                </ListIdentity>
                <ListProps>
                  <Prop className="text-faint">{age}</Prop>
                </ListProps>
              </ListRow>
            ))}
        </ListView>
      </div>
    </div>
  );
}

function Panel({ label, dark }: { label: string; dark?: boolean }) {
  return (
    <div className={dark ? "dark" : undefined}>
      <div className="rounded-xl border border-border bg-background p-8">
        <div className="mb-5 text-[13px] font-medium text-foreground">{label}</div>
        <div className="flex flex-col gap-8">
          <div>
            <div className="mb-3 text-[12px] text-muted">Button — variant × size</div>
            <Buttons />
          </div>
          <div>
            <div className="mb-3 text-[12px] text-muted">List & Row grammar</div>
            <Rows />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ButtonsRowsPreviewPage() {
  return (
    <div className="min-h-screen bg-background p-10 font-sans text-foreground">
      <h1 className="text-[18px] font-semibold tracking-tight">Button + Row — preview</h1>
      <p className="mt-1 text-[13px] text-muted">
        Action primitive + the list/row grammar (no card, no dividers; rhythm + wash).
        Throwaway route; delete after sign-off.
      </p>
      <div className="mt-8 flex flex-col gap-8 xl:flex-row">
        <Panel label="Light" />
        <Panel label="Dark" dark />
      </div>
    </div>
  );
}

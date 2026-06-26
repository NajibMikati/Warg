"use client";

/*
 * THROWAWAY verification route for the frame fixes (LAYOUT.md §1). Not linked anywhere.
 * Verifies, in isolation from real screens:
 *   (a) the rail slot lays out at a fixed 280px when content is present,
 *   (b) content reflows to full width when the rail is absent (no dead column),
 *   (c) below 1024px the rail becomes a right drawer (the master content stays),
 *   (d) the content canvas rounds both top corners (radius-frame) against the chrome.
 * Delete when Approvals ships the first real rail.
 */

import { useState } from "react";
import {
  RailProvider,
  RailSlot,
  ConsoleRail,
  useConsoleRail,
} from "@/components/console/rail";

export default function FrameScratchPage() {
  return (
    <RailProvider>
      <FakeShell />
    </RailProvider>
  );
}

function FakeShell() {
  const [railOn, setRailOn] = useState(true);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-surface text-foreground">
      {/* header (chrome) */}
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-surface px-3 text-[13px]">
        <span className="font-mono text-[15px] font-semibold tracking-tight">
          <span className="text-accent">//</span> warg
        </span>
        <span className="text-border-strong">/</span>
        <span className="text-foreground">Loom &amp; Co</span>
        <span className="ml-auto text-muted">frame scratch · radius + rail slot</span>
      </header>

      <div className="relative flex min-h-0 flex-1 bg-surface">
        {/* nav (chrome) */}
        <aside className="hidden w-[228px] shrink-0 flex-col gap-1 border-r border-border bg-surface px-3 py-3 sm:flex">
          <div className="px-2 pb-1 pt-2 text-[11px] font-medium text-faint">Monitor</div>
          {["Activity", "Runs", "Approvals", "Agents", "Costs"].map((l, i) => (
            <div
              key={l}
              className={
                "flex h-8 items-center rounded-control px-2 text-[13px] " +
                (i === 1 ? "bg-foreground/[0.07] font-medium text-foreground" : "text-muted")
              }
            >
              {l}
            </div>
          ))}
        </aside>

        {/* content canvas (lighter, rounds both top corners against the chrome) */}
        <main className="min-h-0 flex-1 overflow-auto rounded-t-frame bg-background p-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setRailOn((v) => !v)}
              className="h-8 rounded-control bg-accent px-3 text-[13px] font-medium text-white"
            >
              {railOn ? "Remove rail (go full-width)" : "Add rail (280px slot)"}
            </button>
            <MobileDrawerButton />
          </div>

          <h1 className="mt-8 text-[19px] font-semibold tracking-tight">Content canvas</h1>
          <p className="mt-2 max-w-[60ch] text-[14px] text-secondary">
            Both top corners are rounded at <code className="font-mono">radius-frame</code> (12px),
            revealing the chrome behind them so the canvas reads as a floating panel tucked under
            the header between the nav and the rail. The bottom runs flush to the viewport.
          </p>
          <p className="mt-4 max-w-[60ch] text-[14px] text-muted">
            Toggle the rail: when present it takes a fixed 280px; when absent this content reclaims
            the full width — no reserved empty column. Resize below 1024px to see the rail become a
            right drawer (use the “Open details” button).
          </p>

          {railOn && (
            <ConsoleRail>
              <RailDemoContent />
            </ConsoleRail>
          )}
        </main>

        <RailSlot />
      </div>
    </div>
  );
}

function MobileDrawerButton() {
  const { hasRail, openRail } = useConsoleRail();
  if (!hasRail) return null;
  return (
    <button
      type="button"
      onClick={openRail}
      className="h-8 rounded-control border border-border px-3 text-[13px] text-secondary lg:hidden"
    >
      Open details
    </button>
  );
}

function RailDemoContent() {
  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="text-[11px] font-medium text-faint">Rail slot (280px)</div>
      <div className="text-[15px] font-semibold tracking-tight text-foreground">
        Polymorphic rail
      </div>
      <p className="text-[13px] text-muted">
        Same slot, three payloads later (queue summary / row detail / decision pane). Genuine
        container: chrome surface, hairline left border, radius-surface where it meets chrome.
      </p>
      {[
        ["Status", "Held"],
        ["Agent", "refund-bot"],
        ["Amount", "$110.00"],
        ["Age", "18d"],
      ].map(([k, v]) => (
        <div key={k} className="flex items-center justify-between text-[13px]">
          <span className="text-muted">{k}</span>
          <span className="text-foreground tabular-nums">{v}</span>
        </div>
      ))}
    </div>
  );
}

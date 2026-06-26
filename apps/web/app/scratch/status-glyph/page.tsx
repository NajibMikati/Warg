/*
 * THROWAWAY preview — Phase 1 StatusGlyph verification (PRIMITIVES.md step 1).
 * Renders every entity × state at 16px and 14px, in light and forced-dark, so the
 * grid can be screenshotted. Delete once the primitive is signed off. Not linked
 * from anywhere; not part of the console shell.
 */

import {
  StatusGlyph,
  type GlyphEntity,
  type GlyphState,
} from "@/components/console/status-glyph";

const STATES: GlyphState[] = [
  "neutral",
  "pending",
  "held",
  "verified",
  "blocked",
  "tampered",
  "reversed",
];

function Grid() {
  return (
    <div className="inline-block">
      <div className="mb-3 max-w-[480px] text-[12px] leading-relaxed text-muted">
        State is the only visual channel — one shape (circle) for all entities.
        Below: each state at 16px and 14px.
      </div>

      <div className="flex flex-wrap gap-x-2 gap-y-4">
        {STATES.map((state) => (
          <div
            key={state}
            className="flex w-[88px] shrink-0 flex-col items-center gap-2 py-1"
          >
            <div className="flex items-end gap-3">
              <StatusGlyph state={state} />
              <StatusGlyph state={state} dense />
            </div>
            <div className="text-[12px] text-secondary">{state}</div>
            <div className="text-[10px] tabular-nums text-faint">16 · 14</div>
          </div>
        ))}
      </div>

      {/* in-context sample: a dense row using the 14px glyph beside text.
          `entity` is passed only to exercise the (shape-agnostic) optional prop. */}
      <div className="mt-7 flex flex-col gap-1.5">
        <div className="text-[12px] text-muted">in a dense row (14px)</div>
        {(
          [
            ["run", "verified", "checkout-agent · refund processed"],
            ["event", "held", "issue_refund · awaiting approval"],
            ["event", "blocked", "charge · policy blocked"],
            ["run", "tampered", "support-agent · integrity failed at step 6"],
            ["checkpoint", "reversed", "snapshot 04 · rolled back"],
            ["event", "pending", "export · queued"],
          ] as [GlyphEntity, GlyphState, string][]
        ).map(([entity, state, text], i) => (
          <div key={i} className="flex items-center gap-2 py-1 text-[13px] text-secondary">
            <StatusGlyph entity={entity} state={state} dense />
            <span>{text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Panel({ label, dark }: { label: string; dark?: boolean }) {
  return (
    <div className={dark ? "dark" : undefined}>
      <div className="rounded-xl border border-border bg-background p-8">
        <div className="mb-5 text-[13px] font-medium text-foreground">{label}</div>
        <Grid />
      </div>
    </div>
  );
}

export default function StatusGlyphPreviewPage() {
  return (
    <div className="min-h-screen bg-background p-10 font-sans text-foreground">
      <h1 className="text-[18px] font-semibold tracking-tight">StatusGlyph — preview</h1>
      <p className="mt-1 text-[13px] text-muted">
        every state at 16px and 14px (one shape; state is the only channel).
        Throwaway route; delete after sign-off.
      </p>
      {/* TEMP: large reversed render to perfect the U-turn shape. Remove later. */}
      <div className="mt-6 flex items-center gap-6 rounded-xl border border-border p-6">
        <StatusGlyph state="reversed" size={120} />
        <StatusGlyph state="reversed" size={48} />
        <StatusGlyph state="reversed" size={16} />
        <StatusGlyph state="reversed" dense />
      </div>

      <div className="mt-8 flex flex-col gap-8 xl:flex-row">
        <Panel label="Light" />
        <Panel label="Dark" dark />
      </div>
    </div>
  );
}

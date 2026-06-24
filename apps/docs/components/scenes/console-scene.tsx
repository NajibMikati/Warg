"use client";

/**
 * The docs-hero console scene. Today it renders a premium, console-accurate
 * animated fallback (mirrors apps/web events-table.tsx: row index, mono
 * timestamps, agent-prefixed actions, cost, status badges, a reversal receipt).
 * It is already wired for Rive: drop a .riv at CONSOLE_RIVE_SRC and the wrapper
 * swaps to it automatically (inView + hover inputs), no changes here.
 */

import { Check, ArrowUUpLeft as Undo2 } from "@phosphor-icons/react/dist/ssr";
import { RiveScene, type RiveSceneState } from "@/components/rive-scene";

/** Set to "/rive/console.riv" once the asset is authored. Undefined ⇒ fallback. */
const CONSOLE_RIVE_SRC: string | undefined = undefined;

export type BadgeKind = "verified" | "held" | "blocked";

const BADGE: Record<BadgeKind, { label: string; color: string; dot: boolean; check: boolean }> = {
  verified: { label: "Verified", color: "var(--wc-verified)", dot: false, check: true },
  held: { label: "Held", color: "var(--wc-pending)", dot: true, check: false },
  blocked: { label: "Blocked", color: "var(--wc-blocked)", dot: true, check: false },
};

export function Badge({ kind }: { kind: BadgeKind }) {
  const b = BADGE[kind];
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10.5px] font-medium"
      style={{
        color: b.color,
        borderColor: `color-mix(in srgb, ${b.color} 32%, transparent)`,
        backgroundColor: `color-mix(in srgb, ${b.color} 10%, transparent)`,
      }}
    >
      {b.dot && <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: b.color }} />}
      {b.check && <Check size={11} strokeWidth={2.5} />}
      {b.label}
    </span>
  );
}

type Row = {
  time: string;
  agent: string;
  action: string;
  cost: string;
  kind: BadgeKind;
  reversal?: boolean;
};

const ROWS: Row[] = [
  { time: "14:03:02", agent: "billing", action: "stripe.charge", cost: "0.04", kind: "verified" },
  { time: "14:03:05", agent: "billing", action: "stripe.refund", cost: "0.03", kind: "held" },
  { time: "14:03:09", agent: "support", action: "slack.post_message", cost: "0.02", kind: "verified" },
  { time: "14:03:11", agent: "data", action: "db.delete_record", cost: "0.05", kind: "blocked" },
  { time: "14:03:14", agent: "billing", action: "refund.reverse", cost: "0.03", kind: "verified", reversal: true },
];

const GRID = "grid grid-cols-[16px_54px_minmax(0,1fr)_auto_auto] items-center gap-2";

function ConsoleFallback({ active, hovered, reduced }: RiveSceneState) {
  const stateClass = reduced ? "wc-static" : active ? "wc-stream" : "";
  return (
    <div
      className={`wc-panel not-prose overflow-hidden rounded-xl border shadow-sm ${stateClass} ${
        hovered ? "wc-hovered" : ""
      }`}
      style={{ backgroundColor: "var(--wc-card)", borderColor: "var(--wc-border)" }}
    >
      {/* window chrome */}
      <div
        className="flex h-9 items-center justify-between border-b px-3"
        style={{ backgroundColor: "var(--wc-surface)", borderColor: "var(--wc-border)" }}
      >
        <span className="font-mono text-[12px] font-semibold" style={{ color: "var(--wc-fg)" }}>
          warg <span style={{ color: "var(--wc-accent)" }}>//</span> monitor
        </span>
        <span
          className="inline-flex items-center gap-1.5 font-mono text-[11px]"
          style={{ color: "var(--wc-muted)" }}
        >
          <span
            className="wc-live-dot h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: "var(--wc-verified)" }}
          />
          Live
        </span>
      </div>

      {/* column header */}
      <div
        className={`${GRID} border-b px-3 py-1.5 font-mono text-[10px] lowercase`}
        style={{ borderColor: "var(--wc-border)", color: "var(--wc-faint)" }}
      >
        <span>#</span>
        <span>time</span>
        <span>action</span>
        <span className="text-right">cost</span>
        <span>status</span>
      </div>

      {/* rows + capture scan */}
      <div style={{ position: "relative" }}>
        <div className="wc-scan" />
        {ROWS.map((r, i) => (
          <div
            key={r.time}
            className={`wc-row ${GRID} border-b px-3 py-2 last:border-b-0`}
            style={{ borderColor: "var(--wc-border)", animationDelay: `${i * 80 + 120}ms` }}
          >
            <span
              className="text-center font-mono text-[10.5px] tabular-nums"
              style={{ color: "var(--wc-faint)" }}
            >
              {i + 1}
            </span>
            <span className="font-mono text-[11px]" style={{ color: "var(--wc-faint)" }}>
              {r.time}
            </span>
            <span
              className="flex min-w-0 items-center gap-1.5 truncate font-mono text-[11.5px]"
              style={{ color: r.reversal ? "var(--wc-accent)" : "var(--wc-secondary)" }}
            >
              {r.reversal && <Undo2 size={11} strokeWidth={2.25} />}
              <span style={{ color: "var(--wc-muted)" }}>{r.agent}</span>
              <span style={{ color: "var(--wc-faint)" }}>·</span>
              <span className="truncate">{r.action}</span>
            </span>
            <span
              className="text-right font-mono text-[10.5px] tabular-nums"
              style={{ color: "var(--wc-faint)" }}
            >
              ${r.cost}
            </span>
            <Badge kind={r.kind} />
          </div>
        ))}
      </div>

      {/* footer: reversal receipt */}
      <div
        className={`wc-row flex items-center gap-1.5 border-t px-3 py-2 font-mono text-[10.5px] ${stateClass ? "" : ""}`}
        style={{
          backgroundColor: "var(--wc-surface)",
          borderColor: "var(--wc-border)",
          color: "var(--wc-muted)",
          animationDelay: `${ROWS.length * 80 + 240}ms`,
        }}
      >
        <Check size={12} strokeWidth={2.5} style={{ color: "var(--wc-verified)" }} />
        <span>compensate:evt_8f2c</span>
        <span style={{ color: "var(--wc-faint)" }}>· hash verified</span>
        <span className="wc-caret ml-0.5" style={{ color: "var(--wc-accent)" }}>
          ▍
        </span>
      </div>
    </div>
  );
}

export function DocsConsole() {
  return (
    <RiveScene
      src={CONSOLE_RIVE_SRC}
      stateMachine="console"
      ariaLabel="warg monitor: a live feed of governed agent actions, one held for approval, one blocked, and one reversed"
      className="w-full"
      fallback={(state) => <ConsoleFallback {...state} />}
    />
  );
}

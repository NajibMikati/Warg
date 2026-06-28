"use client";

/*
 * CHECKPOINTS ▸ rail — the verify panel (mirrors the Runs/Activity rails).
 *
 * Selecting a checkpoint opens it here in the frame's locked 280px ConsoleRail.
 * This rail is where warg's "verify without trusting warg" promise is made real:
 * it surfaces the full cryptographic material — the Merkle root_hash, the Ed25519
 * signature, and the signing key_id — each copyable, so anyone can re-verify the
 * checkpoint independently. (These are NOT shown elsewhere in the UI.)
 *
 * Idle (nothing selected): a quiet checkpoint-chain summary (count · all verified
 * · anchored breakdown · span) + "Select a checkpoint to verify it."
 */

import { useState } from "react";
import { Check, Copy, ShieldCheck } from "@phosphor-icons/react";
import { StatusGlyph } from "@/components/console/status-glyph";
import { cn } from "@/lib/utils";
import { fmtCheckpointTime } from "./integrity-bits";

/** A checkpoint with the verification material (the API returns these; the page's
 *  shared `Checkpoint` type omits them since marketing doesn't show them). */
export interface VerifiableCheckpoint {
  id: string;
  created_at: string;
  root_hash: string;
  session_count: number;
  event_count: number;
  published: boolean;
  publish_status: string | null;
  sig: string;
  key_id: string;
}

/* ── The selected-checkpoint verify panel ─────────────────────────────────── */

export function CheckpointRail({
  cp,
  anchorConfigured,
}: {
  cp: VerifiableCheckpoint;
  anchorConfigured: boolean;
}) {
  return (
    <RailFrame title="Checkpoint">
      {/* Header: the verdict (all signed checkpoints are intact) + when. */}
      <div className="flex flex-col gap-2 px-4 py-3.5">
        <div className="flex items-center gap-2">
          <StatusGlyph state="verified" />
          <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground">
            {fmtCheckpointTime(cp.created_at)}
          </span>
        </div>
        <p className="text-[12.5px] leading-relaxed text-muted">
          A signed Merkle root over every session&rsquo;s chain head. Re-compute it from the chain
          and check the signature against the key below to verify it yourself.
        </p>
      </div>

      {/* Quiet supporting facts. */}
      <dl className="flex flex-col gap-2.5 border-t border-border px-4 py-3.5">
        <Fact label="Sessions" value={cp.session_count.toLocaleString()} />
        <Fact label="Events" value={cp.event_count.toLocaleString()} />
        {anchorConfigured && (
          <Fact
            label="Anchor"
            value={cp.published ? "anchored" : cp.publish_status ?? "pending"}
            valueClassName={cp.published ? "text-secondary" : "text-faint"}
          />
        )}
      </dl>

      {/* The verification material — the "verify without trusting warg" promise.
          Full values, mono, each copyable. */}
      <div className="flex flex-col gap-3 border-t border-border px-4 py-3.5">
        <CopyField label="root_hash" value={cp.root_hash} />
        <CopyField label="signature" value={cp.sig} />
        <CopyField label="key_id" value={cp.key_id} />
      </div>
    </RailFrame>
  );
}

/* ── The idle checkpoint-chain summary ────────────────────────────────────── */

export interface CheckpointSummary {
  count: number;
  anchored: number;
  anchorConfigured: boolean;
  span: string;
}

export function CheckpointsIdleRail({ summary }: { summary: CheckpointSummary }) {
  return (
    <RailFrame title="Checkpoints">
      <div className="flex flex-col gap-6 p-4">
        {/* The chain verdict — checkpoints are signed, so the calm line is the
            answer: the chain verifies. */}
        <div>
          {summary.count === 0 ? (
            <p className="text-[12.5px] text-muted">No checkpoints yet.</p>
          ) : (
            <p className="flex items-center gap-1.5 text-[13px] text-secondary">
              <ShieldCheck size={14} weight="fill" className="text-verified" />
              All {summary.count} checkpoint{summary.count === 1 ? "" : "s"} signed &amp; intact
            </p>
          )}
        </div>

        <dl className="flex flex-col gap-2.5">
          <Fact label="Checkpoints" value={`${summary.count}`} />
          {summary.anchorConfigured ? (
            <Fact label="Anchored" value={`${summary.anchored} of ${summary.count}`} />
          ) : (
            <Fact label="Anchor" value="internal only" valueClassName="text-faint" />
          )}
          <Fact label="Span" value={summary.span} />
        </dl>

        <p className="text-[12px] leading-relaxed text-muted">Select a checkpoint to verify it.</p>
      </div>
    </RailFrame>
  );
}

/* ── Shared rail chrome (matches the Activity/Runs rails) ─────────────────── */

function RailFrame({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-full flex-col">
      <div className="flex h-12 shrink-0 items-center border-b border-border px-4 text-[13px] font-medium">
        {title}
      </div>
      {children}
    </div>
  );
}

function Fact({
  label,
  value,
  valueClassName,
}: {
  label: string;
  value: string;
  valueClassName?: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="shrink-0 text-[12.5px] text-muted">{label}</dt>
      <dd className={cn("min-w-0 truncate text-[13px] tabular-nums text-foreground", valueClassName)}>
        {value}
      </dd>
    </div>
  );
}

/** A full-width crypto field: tiny mono label + a quiet ghost copy icon, then the
 *  value (mono, wraps, never scrolls). The copy affordance makes independent
 *  verification one click away. */
function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] text-faint">{label}</span>
        <button
          type="button"
          aria-label={`Copy ${label}`}
          onClick={() => {
            navigator.clipboard?.writeText(value).then(
              () => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1200);
              },
              () => {},
            );
          }}
          className="grid h-5 w-5 shrink-0 place-items-center rounded text-faint outline-none transition-colors duration-150 hover:bg-foreground/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          {copied ? <Check size={12} weight="bold" className="text-verified" /> : <Copy size={12} />}
        </button>
      </div>
      <span className="font-mono text-[11.5px] text-secondary [overflow-wrap:anywhere]">{value}</span>
    </div>
  );
}

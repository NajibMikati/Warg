"use client";

/*
 * CHECKPOINTS SHOWCASE - renders the REAL CodeBlock and CheckpointRow from
 * app/console/integrity/integrity-bits.tsx, the same components the console
 * uses, fed mock checkpoints. Non-interactive - on a loop a fresh checkpoint is
 * signed and inserted at the top (Checkpoint now → Checkpointing…), resolving to
 * an anchored row.
 */

import { DownloadSimple, ArrowsClockwise, SealCheck } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { CheckpointRow, CodeBlock, type Checkpoint } from "@/app/console/integrity/integrity-bits";
import { SHOWCASE_NOW, ShowcaseFrame, StreamConveyor, useInViewOnce, useLoopedPhases, useReduce } from "./primitives";

const PUBLIC_KEY = "9oJ2kP3mQ7rT5vW8xY1zA4bC6dE0fG2hI3jK5lM7nO8=";
const KEY_ID = "wk_8a3f2e1b4c5d6e7f";

function iso(hoursAgo: number) {
  return new Date(SHOWCASE_NOW - hoursAgo * 3600 * 1000).toISOString();
}

const SEED: Checkpoint[] = [
  { id: "s0", root_hash: "9f4c8e2a17b3d5f60011", created_at: iso(0), session_count: 24, event_count: 4471, published: true, publish_status: null },
  { id: "s1", root_hash: "7b20a9de1f4c6e83aa20", created_at: iso(6), session_count: 19, event_count: 4102, published: false, publish_status: "internal" },
  { id: "s2", root_hash: "41ab0c62d8e9f1a2cc31", created_at: iso(12), session_count: 31, event_count: 3890, published: true, publish_status: null },
  { id: "s3", root_hash: "2d9f70b13e8a4c615522", created_at: iso(18), session_count: 27, event_count: 3654, published: true, publish_status: null },
];
const HASHES = ["b8e1f0a92c3d4e5f1234", "d4c7a2b1e9f083615678", "5a9e3f1c0b2d64789abc", "c2f80a4d7e1b9356def0"];

function makeCheckpoint(n: number): Checkpoint {
  return {
    id: `c${n}`,
    root_hash: HASHES[n % HASHES.length]!,
    created_at: new Date().toISOString(),
    session_count: 22 + (n % 9),
    event_count: 4500 + n * 37,
    published: true,
    publish_status: null,
  };
}

export function CheckpointsShowcase({ landing = false }: { landing?: boolean }) {
  const reduce = useReduce();
  const { ref, inView } = useInViewOnce<HTMLDivElement>();
  // A short pulse on the "Checkpoint now" badge, in rhythm with the inserts.
  const phase = useLoopedPhases(inView, [2700, 900], reduce);
  const busy = !reduce && phase === 1;

  return (
    <div ref={ref}>
      <ShowcaseFrame landing={landing}>
        <div className="flex h-11 items-center gap-2 border-b border-border bg-surface px-4">
          <span className="text-[13px] font-medium text-foreground">Integrity</span>
          {!landing && (
            <>
              <span className="ml-auto inline-flex h-[26px] items-center gap-1.5 rounded-md bg-accent px-2.5 text-[12px] font-medium text-white">
                <DownloadSimple size={13} weight="bold" /> Export evidence
              </span>
              <span className="grid h-[26px] w-[26px] place-items-center rounded-md border border-border bg-card text-muted">
                <ArrowsClockwise size={14} />
              </span>
            </>
          )}
        </div>

        <div className="bg-background px-4 py-4">
          {!landing && (
            <>
              <div className="mb-1 text-[11px] font-medium text-faint">Signing key</div>
              <p className="mb-2.5 text-[12px] leading-relaxed text-muted">
                The deployment signs decision receipts, checkpoints, and export manifests with this Ed25519 key. Verify them without trusting warg.
              </p>
              <CodeBlock label={`ed25519 · ${KEY_ID}`} code={PUBLIC_KEY} />
            </>
          )}

          <div className={cn("mb-1 flex items-center justify-between", !landing && "mt-4")}>
            <span className="text-[11px] font-medium text-faint">Checkpoints</span>
            <span className={cn("inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2 py-0.5 text-[11px]", busy ? "text-foreground" : "text-muted")}>
              <SealCheck size={12} weight={busy ? "fill" : "regular"} /> {busy ? "Checkpointing…" : "Checkpoint now"}
            </span>
          </div>
          {!landing && (
            <p className="mb-2.5 text-[12px] leading-relaxed text-muted">
              A signed Merkle root over every session&apos;s chain head, every 6 hours. Anchored externally via WARG_ANCHOR_URL.
            </p>
          )}
          <div className="overflow-hidden rounded-lg border border-border">
            <StreamConveyor
              seed={SEED}
              produce={makeCheckpoint}
              idOf={(cp) => cp.id}
              visible={landing ? 3 : 4}
              active={inView && !reduce}
              intervalMs={3600}
              renderRow={(cp) => (
                <div className="border-b border-border last:border-b-0">
                  <CheckpointRow cp={cp} />
                </div>
              )}
            />
          </div>
        </div>
      </ShowcaseFrame>
    </div>
  );
}

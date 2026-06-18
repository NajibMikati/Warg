"use client";

/*
 * CHECKPOINTS SHOWCASE — renders the REAL CodeBlock and CheckpointRow from
 * app/console/integrity/integrity-bits.tsx, the same components the console
 * uses, fed mock checkpoints. Non-interactive — on a loop a fresh checkpoint is
 * signed and inserted at the top (Checkpoint now → Checkpointing…), resolving to
 * an anchored row.
 */

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { DownloadSimple, ArrowsClockwise, SealCheck } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { CheckpointRow, CodeBlock, type Checkpoint } from "@/app/console/integrity/integrity-bits";
import { EXPO, SHOWCASE_NOW, ShowcaseFrame, useInViewOnce, useReduce } from "./primitives";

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

export function CheckpointsShowcase() {
  const reduce = useReduce();
  const { ref, inView } = useInViewOnce<HTMLDivElement>();
  const [rows, setRows] = useState<Checkpoint[]>(SEED);
  const [busy, setBusy] = useState(false);
  const [freshId, setFreshId] = useState<string | null>(null);
  const cursor = useRef(0);

  useEffect(() => {
    if (!inView || reduce) return;
    const id = setInterval(() => {
      setBusy(true);
      setTimeout(() => {
        const n = cursor.current++;
        const newId = `c${n}`;
        setRows((prev) =>
          [
            {
              id: newId,
              root_hash: HASHES[n % HASHES.length]!,
              created_at: new Date().toISOString(),
              session_count: 22 + (n % 9),
              event_count: 4500 + n * 37,
              published: true,
              publish_status: null,
            },
            ...prev,
          ].slice(0, 4),
        );
        setFreshId(newId);
        setBusy(false);
      }, 900);
    }, 3600);
    return () => clearInterval(id);
  }, [inView, reduce]);

  return (
    <div ref={ref}>
      <ShowcaseFrame>
        <div className="flex h-12 items-center gap-2 border-b border-border bg-surface px-4">
          <span className="text-[13px] font-medium text-foreground">Integrity</span>
          <span className="ml-auto inline-flex h-[26px] items-center gap-1.5 rounded-md bg-accent px-2.5 text-[12px] font-medium text-white">
            <DownloadSimple size={13} weight="bold" /> Export evidence
          </span>
          <span className="grid h-[26px] w-[26px] place-items-center rounded-md border border-border bg-card text-muted">
            <ArrowsClockwise size={14} />
          </span>
        </div>

        <div className="bg-background px-4 py-4">
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-faint">Signing key</div>
          <p className="mb-2.5 text-[12px] leading-relaxed text-muted">
            The deployment signs decision receipts, checkpoints, and export manifests with this Ed25519 key. Verify them without trusting warg.
          </p>
          <CodeBlock label={`ed25519 · ${KEY_ID}`} code={PUBLIC_KEY} />

          <div className="mb-1 mt-4 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-faint">Checkpoints</span>
            <span className={cn("inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2 py-0.5 text-[11px]", busy ? "text-accent" : "text-muted")}>
              <SealCheck size={12} weight={busy ? "fill" : "regular"} /> {busy ? "Checkpointing…" : "Checkpoint now"}
            </span>
          </div>
          <p className="mb-2.5 text-[12px] leading-relaxed text-muted">
            A signed Merkle root over every session&apos;s chain head, every 6 hours. Anchored externally via WARG_ANCHOR_URL.
          </p>
          <div className="overflow-hidden rounded-lg border border-border">
            <div className="divide-y divide-border">
              {rows.map((cp) => (
                <motion.div
                  key={cp.id}
                  initial={cp.id === freshId && !reduce ? { opacity: 0, y: -10 } : false}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, ease: EXPO }}
                >
                  <CheckpointRow cp={cp} />
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </ShowcaseFrame>
    </div>
  );
}

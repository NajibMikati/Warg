"use client";

/*
 * CHECKPOINTS SHOWCASE — a faithful slice of the Integrity page
 * (apps/web/app/console/integrity/page.tsx): the deployment's Ed25519 signing
 * key + the Merkle checkpoint history. Not interactive — on a loop a fresh
 * checkpoint is signed and inserted at the top (Checkpoint now → Checkpointing…),
 * resolving to an anchored row.
 */

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { DownloadSimple, ArrowsClockwise, SealCheck, Copy } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { EXPO, ShowcaseFrame, useInViewOnce, useReduce } from "./primitives";

const PUBLIC_KEY = "9oJ2kP3mQ7rT5vW8xY1zA4bC6dE0fG2hI3jK5lM7nO8=";
const KEY_ID = "wk_8a3f2e1b4c5d6e7f";

type CP = { uid: string; root: string; time: string; sessions: number; events: number; anchored: boolean; fresh: boolean };

const SEED: CP[] = [
  { uid: "s0", root: "9f4c8e2a17b3d5f6", time: "Jun 17 12:00", sessions: 24, events: 4471, anchored: true, fresh: false },
  { uid: "s1", root: "7b20a9de1f4c6e83", time: "Jun 17 06:00", sessions: 19, events: 4102, anchored: false, fresh: false },
  { uid: "s2", root: "41ab0c62d8e9f1a2", time: "Jun 16 18:00", sessions: 31, events: 3890, anchored: true, fresh: false },
];
const HASHES = ["b8e1f0a92c3d4e5f", "d4c7a2b1e9f08361", "5a9e3f1c0b2d6478", "c2f80a4d7e1b9356"];
const TIMES = ["Jun 17 18:00", "Jun 18 00:00", "Jun 18 06:00", "Jun 18 12:00"];

export function CheckpointsShowcase() {
  const reduce = useReduce();
  const { ref, inView } = useInViewOnce<HTMLDivElement>();
  const [rows, setRows] = useState<CP[]>(SEED);
  const [busy, setBusy] = useState(false);
  const cursor = useRef(0);

  useEffect(() => {
    if (!inView || reduce) return;
    const id = setInterval(() => {
      setBusy(true);
      setTimeout(() => {
        const n = cursor.current++;
        setRows((prev) =>
          [
            { uid: `c${n}`, root: HASHES[n % HASHES.length]!, time: TIMES[n % TIMES.length]!, sessions: 22 + (n % 9), events: 4500 + n * 37, anchored: true, fresh: true },
            ...prev,
          ].slice(0, 4),
        );
        setBusy(false);
      }, 900);
    }, 3600);
    return () => clearInterval(id);
  }, [inView, reduce]);

  return (
    <div ref={ref}>
      <ShowcaseFrame>
        <div className="flex h-11 items-center gap-2 border-b border-border bg-surface px-4">
          <span className="text-[13px] font-medium text-foreground">Integrity</span>
          <span className="ml-auto inline-flex h-[26px] items-center gap-1.5 rounded-md bg-accent px-2.5 text-[12px] font-medium text-white">
            <DownloadSimple size={13} weight="bold" /> Export evidence
          </span>
          <span className="grid h-[26px] w-[26px] place-items-center rounded-md border border-border bg-card text-muted">
            <ArrowsClockwise size={14} />
          </span>
        </div>

        <div className="bg-background px-4 py-4">
          {/* Signing key */}
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-faint">Signing key</div>
          <p className="mb-2.5 text-[12px] leading-relaxed text-muted">
            The deployment signs decision receipts, checkpoints, and export manifests with this Ed25519 key. Verify them without trusting warg.
          </p>
          <div className="overflow-hidden rounded-md border border-border bg-muted/40">
            <div className="flex h-9 items-center justify-between border-b border-border px-3">
              <span className="font-mono text-[11px] text-faint">ed25519 · {KEY_ID}</span>
              <span className="inline-flex items-center gap-1 text-[11px] text-muted"><Copy size={12} /> Copy</span>
            </div>
            <pre className="overflow-hidden px-3 py-2.5 font-mono text-[11.5px] text-foreground">{PUBLIC_KEY}</pre>
          </div>

          {/* Checkpoints */}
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
                  key={cp.uid}
                  initial={cp.fresh && !reduce ? { opacity: 0, y: -10 } : false}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, ease: EXPO }}
                  className="flex items-center gap-3 px-3 py-2.5"
                >
                  <span className={cn("h-2 w-2 shrink-0 rounded-full", cp.anchored ? "bg-verified" : "bg-muted/50")} />
                  <span className="font-mono text-[12px] tabular-nums text-foreground">{cp.root}…</span>
                  <span className="truncate font-mono text-[11.5px] tabular-nums text-muted">
                    {cp.time} · {cp.sessions} sessions · {cp.events.toLocaleString()} events
                  </span>
                  <span
                    className={cn(
                      "ml-auto shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium",
                      cp.anchored ? "border-verified/30 bg-verified/10 text-verified" : "border-border bg-foreground/[0.04] text-muted",
                    )}
                  >
                    {cp.anchored ? "anchored" : "internal"}
                  </span>
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </ShowcaseFrame>
    </div>
  );
}

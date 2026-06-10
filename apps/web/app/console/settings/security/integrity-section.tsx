"use client";

/*
 * INTEGRITY — the deployment's signing identity and checkpoint history.
 *
 * The public key verifies decision/compensation receipts, checkpoints, and
 * export manifests (read-only here; the seed never reaches the client). The
 * checkpoint list shows each signed Merkle root and, honestly, whether it was
 * anchored externally: without WARG_ANCHOR_URL a checkpoint proves internal
 * consistency, not independence.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowSquareOut, SealCheck } from "@phosphor-icons/react";
import { Skeleton } from "@/components/ui/skeleton";
import { Section, Row, Divider } from "../ui";
import { CopyField } from "../copy";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";

interface Checkpoint {
  id: string;
  created_at: string;
  root_hash: string;
  session_count: number;
  event_count: number;
  published: boolean;
  publish_status: string | null;
}

export function IntegritySection() {
  const [publicKey, setPublicKey] = useState<{ key_id: string; public_key: string } | null>(null);
  const [checkpoints, setCheckpoints] = useState<Checkpoint[] | null>(null);
  const [anchorConfigured, setAnchorConfigured] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch(`/api/checkpoints?account_id=${ACCOUNT}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        setCheckpoints(d.checkpoints ?? []);
        setAnchorConfigured(Boolean(d.anchor_configured));
      })
      .catch(() => setCheckpoints([]));
  }, []);

  useEffect(() => {
    load();
    fetch("/api/integrity/public-key", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => d.public_key && setPublicKey({ key_id: d.key_id, public_key: d.public_key }))
      .catch(() => {});
  }, [load]);

  const checkpointNow = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch("/api/checkpoints", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ account_id: ACCOUNT }),
      });
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        setErr(d.message ?? "Could not create the checkpoint.");
      }
      load();
    } catch {
      setErr("Could not create the checkpoint.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section
      title="Integrity"
      description="The deployment signs decision receipts, checkpoints, and export manifests with this Ed25519 key. Verify them without trusting warg."
    >
      <Row label="Public key">
        <div className="w-full max-w-[340px]">
          {publicKey ? (
            <CopyField value={publicKey.public_key} />
          ) : (
            <Skeleton className="h-9 w-full" />
          )}
        </div>
      </Row>
      {publicKey && (
        <Row label="Key id">
          <code className="font-mono text-[12px] text-muted">{publicKey.key_id}</code>
        </Row>
      )}

      <Divider />

      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] font-medium text-foreground">Checkpoints</p>
          <p className="mt-0.5 text-[12px] text-muted">
            A signed Merkle root over every session&apos;s chain head, every 6 hours.
            {anchorConfigured
              ? " Anchored externally via WARG_ANCHOR_URL."
              : " No external anchor configured: checkpoints prove internal consistency, not independence."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void checkpointNow()}
          disabled={busy}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-border-strong bg-card px-3 text-[12px] font-medium text-foreground outline-none transition-colors duration-150 hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50"
        >
          <SealCheck size={13} weight="bold" />
          {busy ? "Checkpointing…" : "Checkpoint now"}
        </button>
      </div>

      {err && <p className="text-[12px] text-tampered">{err}</p>}

      {checkpoints === null ? (
        <div className="flex flex-col gap-2">
          <Skeleton className="h-7 w-full" />
          <Skeleton className="h-7 w-2/3" />
        </div>
      ) : checkpoints.length === 0 ? (
        <p className="text-[12.5px] text-muted">
          No checkpoints yet. Create one now or wait for the 6-hour schedule.
        </p>
      ) : (
        <div className="flex flex-col">
          {checkpoints.map((cp, i) => (
            <div key={cp.id}>
              {i > 0 && <Divider />}
              <div className="flex items-center justify-between gap-3 py-1.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="shrink-0 font-mono text-[11px] tabular-nums text-faint">
                    {fmtTime(cp.created_at)}
                  </span>
                  <code className="truncate font-mono text-[11.5px] text-secondary">
                    {cp.root_hash.slice(0, 16)}…
                  </code>
                  <span className="shrink-0 font-mono text-[11px] text-faint">
                    {cp.session_count} sessions · {cp.event_count} events
                  </span>
                </div>
                <span
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 font-mono text-[11px]",
                    cp.published
                      ? "bg-verified/10 text-verified"
                      : "bg-foreground/[0.06] text-muted",
                  )}
                >
                  <span className="h-1 w-1 rounded-full bg-current" />
                  {cp.published ? "anchored" : (cp.publish_status ?? "pending")}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      <Link
        href="/docs/evidence-export"
        className="inline-flex w-fit items-center gap-1 text-[12px] text-accent underline-offset-2 hover:underline"
      >
        The evidence pack and how to verify it <ArrowSquareOut size={12} />
      </Link>
    </Section>
  );
}

function fmtTime(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString(undefined, { month: "short", day: "numeric" })} ${d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", hour12: false })}`;
}

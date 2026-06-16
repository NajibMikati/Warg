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
import {
  ScaffoldSection,
  SettingsCard,
  Row,
  CardFooter,
  StateRow,
  StatusDot,
  StatusChip,
  EmptyState,
  CodeBlock,
} from "../ui";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";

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
    <>
      <ScaffoldSection
        title="Signing key"
        description="The deployment signs decision receipts, checkpoints, and export manifests with this Ed25519 key. Verify them without trusting warg."
      >
        <div className="flex flex-col gap-3">
          {publicKey ? (
            <CodeBlock label={`ed25519 · ${publicKey.key_id}`} code={publicKey.public_key} />
          ) : (
            <Skeleton className="h-[88px] w-full rounded-md" />
          )}
          <div className="rounded-lg border border-border bg-card p-4">
            <Row label="Key id">
              <span className="truncate font-mono text-[12px] text-secondary">
                {publicKey?.key_id ?? "—"}
              </span>
            </Row>
          </div>
        </div>
      </ScaffoldSection>

      <ScaffoldSection
        title="Checkpoints"
        description={
          anchorConfigured
            ? "A signed Merkle root over every session’s chain head, every 6 hours. Anchored externally via WARG_ANCHOR_URL."
            : "A signed Merkle root over every session’s chain head, every 6 hours. No external anchor is configured, so checkpoints prove internal consistency, not independence."
        }
      >
        <SettingsCard
          mode="list"
          footer={
            <CardFooter helper={err ? undefined : "Or wait for the 6-hour schedule."}>
              {err && <p className="text-[12px] text-tampered">{err}</p>}
              <button
                type="button"
                onClick={() => void checkpointNow()}
                disabled={busy}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-border-strong bg-card px-3 text-[12px] font-medium text-foreground outline-none transition-colors duration-150 hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50"
              >
                <SealCheck size={13} weight="bold" />
                {busy ? "Checkpointing…" : "Checkpoint now"}
              </button>
            </CardFooter>
          }
        >
        {checkpoints === null ? (
          <EmptyState>
            <Skeleton className="h-7 w-2/3" />
          </EmptyState>
        ) : checkpoints.length === 0 ? (
          <EmptyState>
            <p className="text-[12.5px] text-muted">
              No checkpoints yet. Create one now or wait for the 6-hour schedule.
            </p>
          </EmptyState>
        ) : (
          checkpoints.map((cp) => (
            <StateRow
              key={cp.id}
              leading={<StatusDot tone={cp.published ? "verified" : "muted"} />}
              name={`${cp.root_hash.slice(0, 16)}…`}
              meta={`${fmtTime(cp.created_at)} · ${cp.session_count} sessions · ${cp.event_count} events`}
              trailing={
                <StatusChip tone={cp.published ? "verified" : "neutral"}>
                  {cp.published ? "anchored" : (cp.publish_status ?? "internal")}
                </StatusChip>
              }
            />
          ))
        )}
        </SettingsCard>
        <Link
          href="/docs/evidence-export"
          className="mt-4 inline-flex w-fit items-center gap-1 text-[12px] text-accent underline-offset-2 hover:underline"
        >
          The evidence pack and how to verify it <ArrowSquareOut size={12} />
        </Link>
      </ScaffoldSection>
    </>
  );
}

function fmtTime(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString(undefined, { month: "short", day: "numeric" })} ${d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", hour12: false })}`;
}

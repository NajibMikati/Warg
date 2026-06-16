"use client";

/*
 * INTEGRITY — a first-class Recover destination. The deployment's signing
 * identity and checkpoint history, plus the named home for evidence export.
 *
 * The public key verifies decision/compensation receipts, checkpoints, and
 * export manifests (read-only; the seed never reaches the client). The
 * checkpoint list shows each signed Merkle root and, honestly, whether it was
 * anchored externally: without WARG_ANCHOR_URL a checkpoint proves internal
 * consistency, not independence. "Export evidence" opens the same bundle Sheet
 * reachable from the Activity toolbar.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowSquareOut, ArrowsClockwise, DownloadSimple, SealCheck } from "@phosphor-icons/react";
import { Skeleton } from "@/components/ui/skeleton";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { ExportSheet } from "../export-sheet";

interface Checkpoint {
  id: string;
  created_at: string;
  root_hash: string;
  session_count: number;
  event_count: number;
  published: boolean;
  publish_status: string | null;
}

export default function IntegrityPage() {
  const [publicKey, setPublicKey] = useState<{ key_id: string; public_key: string } | null>(null);
  const [checkpoints, setCheckpoints] = useState<Checkpoint[] | null>(null);
  const [anchorConfigured, setAnchorConfigured] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [agents, setAgents] = useState<string[]>([]);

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
    fetch(`/api/events/facets?account_id=${encodeURIComponent(ACCOUNT)}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { agents?: string[] }) => setAgents(d.agents ?? []))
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
    <div className="flex h-full flex-col">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-surface px-4">
        <span className="text-[13px] font-medium">Integrity</span>
        <button
          onClick={() => setExporting(true)}
          className="ml-auto flex h-[26px] items-center gap-1.5 rounded-md bg-accent px-2.5 text-[12px] font-medium text-white outline-none transition-colors duration-150 hover:bg-accent-hover focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          <DownloadSimple size={14} weight="bold" /> Export evidence
        </button>
        <button
          onClick={load}
          aria-label="Refresh"
          className="grid h-[26px] w-[26px] place-items-center rounded-md border border-border bg-card text-muted outline-none transition-colors duration-150 hover:border-border-strong hover:text-foreground"
        >
          <ArrowsClockwise size={14} />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        <div className="mx-auto max-w-3xl px-6 py-6">
          {/* Signing key */}
          <h2 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-faint">
            Signing key
          </h2>
          <p className="mb-3 max-w-2xl text-[12.5px] leading-relaxed text-muted">
            The deployment signs decision receipts, checkpoints, and export manifests with this
            Ed25519 key. Verify them without trusting warg.
          </p>
          {publicKey ? (
            <CodeBlock label={`ed25519 · ${publicKey.key_id}`} code={publicKey.public_key} />
          ) : (
            <Skeleton className="h-[88px] w-full rounded-md" />
          )}

          {/* Checkpoints */}
          <div className="mb-2 mt-9 flex items-center justify-between">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-faint">
              Checkpoints
            </h2>
            <button
              type="button"
              onClick={() => void checkpointNow()}
              disabled={busy}
              className="inline-flex h-[26px] shrink-0 items-center gap-1.5 rounded-md border border-border bg-card px-2.5 text-[12px] font-medium text-muted outline-none transition-colors duration-150 hover:border-border-strong hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50"
            >
              <SealCheck size={13} weight="bold" />
              {busy ? "Checkpointing…" : "Checkpoint now"}
            </button>
          </div>
          <p className="mb-3 max-w-2xl text-[12.5px] leading-relaxed text-muted">
            {anchorConfigured
              ? "A signed Merkle root over every session’s chain head, every 6 hours. Anchored externally via WARG_ANCHOR_URL."
              : "A signed Merkle root over every session’s chain head, every 6 hours. No external anchor is configured, so checkpoints prove internal consistency, not independence."}
          </p>
          {err && <p className="mb-2 text-[12px] text-tampered">{err}</p>}

          <div className="overflow-hidden rounded-lg border border-border">
            {checkpoints === null ? (
              <div className="flex flex-col gap-2 p-3">
                <Skeleton className="h-6 w-full" />
                <Skeleton className="h-6 w-full" />
              </div>
            ) : checkpoints.length === 0 ? (
              <div className="px-4 py-10 text-center text-[13px] text-muted">
                No checkpoints yet. Create one now or wait for the 6-hour schedule.
              </div>
            ) : (
              <div className="divide-y divide-border">
                {checkpoints.map((cp) => (
                  <div key={cp.id} className="flex items-center gap-3 px-4 py-2.5">
                    <span
                      className={
                        cp.published ? "h-2 w-2 shrink-0 rounded-full bg-verified" : "h-2 w-2 shrink-0 rounded-full bg-muted/50"
                      }
                    />
                    <span className="font-mono text-[12px] tabular-nums text-foreground">
                      {cp.root_hash.slice(0, 16)}…
                    </span>
                    <span className="truncate text-[12px] tabular-nums text-muted">
                      {fmtTime(cp.created_at)} · {cp.session_count} sessions · {cp.event_count} events
                    </span>
                    <span
                      className={
                        cp.published
                          ? "ml-auto shrink-0 rounded-full border border-verified/30 bg-verified/10 px-2 py-0.5 text-[11px] font-medium text-verified"
                          : "ml-auto shrink-0 rounded-full border border-border bg-foreground/[0.04] px-2 py-0.5 text-[11px] font-medium text-muted"
                      }
                    >
                      {cp.published ? "anchored" : (cp.publish_status ?? "internal")}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <Link
            href="/docs/evidence-export"
            className="mt-4 inline-flex w-fit items-center gap-1 text-[12px] text-accent underline-offset-2 hover:underline"
          >
            The evidence pack and how to verify it <ArrowSquareOut size={12} />
          </Link>
        </div>
      </div>

      {exporting && <ExportSheet agents={agents} onClose={() => setExporting(false)} />}
    </div>
  );
}

/* Local labelled, copyable code block (matches the settings grammar). */
function CodeBlock({ label, code }: { label: string; code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="overflow-hidden rounded-md border border-border bg-muted/40">
      <div className="flex h-9 items-center justify-between border-b border-border px-3">
        <span className="font-mono text-[11px] text-faint">{label}</span>
        <button
          type="button"
          aria-label="Copy public key"
          onClick={() => {
            navigator.clipboard?.writeText(code).then(
              () => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1200);
              },
              () => {},
            );
          }}
          className="rounded px-1.5 py-0.5 text-[11px] text-faint outline-none transition-colors duration-150 hover:bg-foreground/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="overflow-x-auto px-3 py-2.5 font-mono text-[11.5px] leading-relaxed text-foreground">
        {code}
      </pre>
    </div>
  );
}

function fmtTime(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString(undefined, { month: "short", day: "numeric" })} ${d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", hour12: false })}`;
}

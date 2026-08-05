"use client";

/*
 * CHECKPOINTS — page thesis (the integrity-anchoring surface; List + verify rail).
 *   JOB:      verify the integrity chain is anchored and intact.
 *   ANSWER:   the checkpoints exist and verify (a calm column of signed roots).
 *   NEXT:     inspect one to copy its root + signature and re-verify it yourself.
 *   SUPPRESS: the constants — the signing key + the anchoring method are stated
 *             ONCE at the top, never stamped on every row.
 *
 * The "12 identical rows" bug is fixed by saying globals once: the signing key and
 * the anchor-honesty note live in a banner on the page ground; rows carry only what
 * VARIES (when · root segment · counts), with the anchored/internal chip shown per
 * row ONLY when an anchor is configured (otherwise it's the same for all → banner).
 * Composed from primitives (ListView/ListRow + StatusGlyph + the rail context).
 * `integrity-bits.tsx` (CodeBlock, fmtCheckpointTime) is shared with marketing and
 * reused as-is. Selecting a checkpoint opens the verify rail (sticky ?checkpoint=).
 */

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowSquareOut, ArrowsClockwise, DownloadSimple, SealCheck } from "@phosphor-icons/react";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { SectionLabel } from "@/components/ui/typography";
import { StatusGlyph } from "@/components/console/status-glyph";
import { ListIdentity, ListProps, ListRow, ListView, Prop } from "@/components/console/list";
import { ConsoleRail, useConsoleRail } from "@/components/console/rail";
import { useListNav } from "@/components/console/use-list-nav";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { ExportSheet } from "../export-sheet";
import { CodeBlock, fmtCheckpointTime } from "./integrity-bits";
import {
  CheckpointRail,
  CheckpointsIdleRail,
  type CheckpointSummary,
  type VerifiableCheckpoint,
} from "./checkpoint-rail";

function rowDomId(id: string): string {
  return `checkpoint-row-${id}`;
}

/** When the 6-hour schedule owes the next checkpoint, from the newest one:
 *  "in ~4h" / "in ~20m" / "overdue" — the is-the-schedule-alive read. */
function nextDue(cps: VerifiableCheckpoint[]): string | null {
  if (cps.length === 0) return null;
  const newest = Math.max(...cps.map((c) => new Date(c.created_at).getTime()));
  if (!Number.isFinite(newest)) return null;
  const ms = newest + 6 * 60 * 60_000 - Date.now();
  if (ms <= 0) return "overdue";
  const m = Math.round(ms / 60_000);
  return m < 60 ? `in ~${m}m` : `in ~${Math.round(m / 60)}h`;
}

/** A human span over the checkpoint set, e.g. "Jun 1 – Jun 29". */
function spanLabel(cps: VerifiableCheckpoint[]): string {
  if (cps.length === 0) return "—";
  const ds = cps.map((c) => new Date(c.created_at).getTime()).filter((n) => !Number.isNaN(n));
  if (ds.length === 0) return "—";
  const fmt = (t: number) =>
    new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const lo = fmt(Math.min(...ds));
  const hi = fmt(Math.max(...ds));
  return lo === hi ? lo : `${lo} – ${hi}`;
}

export default function CheckpointsPage() {
  return (
    <Suspense fallback={<div className="h-full bg-background" />}>
      <CheckpointsInner />
    </Suspense>
  );
}

function CheckpointsInner() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();

  const [publicKey, setPublicKey] = useState<{ key_id: string; public_key: string } | null>(null);
  const [checkpoints, setCheckpoints] = useState<VerifiableCheckpoint[] | null>(null);
  const [anchorConfigured, setAnchorConfigured] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [agents, setAgents] = useState<string[]>([]);

  const selectedId = sp?.get("checkpoint") ?? null;

  const { openRail } = useConsoleRail();
  const openRef = useRef(openRail);
  openRef.current = openRail;

  const load = useCallback(() => {
    fetch(`/api/checkpoints?account_id=${ACCOUNT}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        setCheckpoints((d.checkpoints ?? []) as VerifiableCheckpoint[]);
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

  const select = useCallback(
    (id: string) => {
      if (id !== selectedId) {
        const p = new URLSearchParams(sp?.toString() ?? "");
        p.set("checkpoint", id);
        router.replace(`${pathname}?${p.toString()}`, { scroll: false });
      }
      openRef.current();
    },
    [router, pathname, sp, selectedId],
  );

  const selected = useMemo(
    () => (selectedId ? checkpoints?.find((c) => c.id === selectedId) ?? null : null),
    [checkpoints, selectedId],
  );

  // The shared keyboard-triage gesture over the checkpoint list.
  useListNav({
    ids: useMemo(() => (checkpoints ?? []).map((c) => c.id), [checkpoints]),
    selectedId,
    onSelect: select,
    onClear: useCallback(() => {
      const p = new URLSearchParams(sp?.toString() ?? "");
      p.delete("checkpoint");
      router.replace(`${pathname}${p.toString() ? `?${p.toString()}` : ""}`, { scroll: false });
    }, [sp, router, pathname]),
  });

  // Scroll a returning selection into view.
  useEffect(() => {
    if (!selectedId || checkpoints === null) return;
    document.getElementById(rowDomId(selectedId))?.scrollIntoView({ block: "nearest" });
  }, [selectedId, checkpoints]);

  const summary = useMemo<CheckpointSummary>(
    () => ({
      count: checkpoints?.length ?? 0,
      anchored: (checkpoints ?? []).filter((c) => c.published).length,
      anchorConfigured,
      span: spanLabel(checkpoints ?? []),
    }),
    [checkpoints, anchorConfigured],
  );

  const railInner = useMemo(() => {
    if (selected) return <CheckpointRail cp={selected} anchorConfigured={anchorConfigured} />;
    return <CheckpointsIdleRail summary={summary} />;
  }, [selected, anchorConfigured, summary]);

  return (
    <div className="flex h-full flex-col">
      {/* Toolbar — calm, one hairline. */}
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-8">
        <span className="text-[13px] font-medium">Checkpoints</span>
        {checkpoints && (
          <span className="text-[12px] tabular-nums text-muted">
            {checkpoints.length} checkpoint{checkpoints.length === 1 ? "" : "s"}
            {nextDue(checkpoints) && (
              <span className="text-faint"> · next {nextDue(checkpoints)}</span>
            )}
          </span>
        )}
        <div className="ml-auto flex items-center gap-2">
          <Button onClick={() => setExporting(true)} size="sm">
            <DownloadSimple size={14} weight="bold" /> Export evidence
          </Button>
          <button
            onClick={load}
            aria-label="Refresh"
            className="grid h-7 w-7 place-items-center rounded-md text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.04] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
          >
            <ArrowsClockwise size={14} />
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
        <div className="w-full px-8 py-7">
          {/* ── Constants, stated ONCE (the signing key + the anchoring method) ── */}
          <section className="flex flex-col gap-2.5">
            <SectionLabel>Signing key</SectionLabel>
            <p className="max-w-2xl text-[12.5px] leading-relaxed text-muted">
              The deployment signs decision receipts, checkpoints, and export manifests with this
              Ed25519 key. Verify them without trusting warg.
            </p>
            {publicKey ? (
              <CodeBlock label={`ed25519 · ${publicKey.key_id}`} code={publicKey.public_key} />
            ) : (
              <Skeleton className="h-[88px] w-full rounded-md" />
            )}
          </section>

          {/* ── Checkpoints (the varying part) ──────────────────────────────── */}
          <section className="mt-9 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-3">
              <SectionLabel>Checkpoints</SectionLabel>
              <Button onClick={() => void checkpointNow()} disabled={busy} variant="neutral" size="sm">
                <SealCheck size={13} weight="bold" />
                {busy ? "Checkpointing…" : "Checkpoint now"}
              </Button>
            </div>
            <p className="max-w-2xl text-[12.5px] leading-relaxed text-muted">
              {anchorConfigured
                ? "A signed Merkle root over every session’s chain head, every 6 hours. Anchored externally via WARG_ANCHOR_URL."
                : "A signed Merkle root over every session’s chain head, every 6 hours. No external anchor is configured, so checkpoints prove internal consistency, not independence."}
            </p>
            {err && <p className="text-[12px] text-tampered">{err}</p>}

            {checkpoints === null ? (
              <div className="flex flex-col gap-2.5 px-2 py-1">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-6 w-full" />
                ))}
              </div>
            ) : checkpoints.length === 0 ? (
              <p className="px-2 py-6 text-[13px] text-muted">
                No checkpoints yet. Create one now or wait for the 6-hour schedule.
              </p>
            ) : (
              <ListView>
                {checkpoints.map((cp) => {
                  const isActive = cp.id === selectedId;
                  return (
                    <ListRow
                      key={cp.id}
                      id={rowDomId(cp.id)}
                      onClick={() => select(cp.id)}
                      selected={isActive}
                      ariaCurrent={isActive}
                    >
                      <ListIdentity className="gap-2.5">
                        <StatusGlyph state="verified" dense />
                        <span className="min-w-0 flex-1 truncate text-[13px] text-foreground">
                          {fmtCheckpointTime(cp.created_at)}
                        </span>
                      </ListIdentity>
                      <ListProps>
                        <Prop mono className="text-faint">
                          {cp.root_hash.slice(0, 12)}…
                        </Prop>
                        <Prop priority="md" className="tabular-nums text-muted">
                          {cp.session_count.toLocaleString()} sessions
                        </Prop>
                        <Prop priority="md" className="tabular-nums text-muted">
                          {cp.event_count.toLocaleString()} events
                        </Prop>
                        {anchorConfigured && (
                          <Prop className={cp.published ? "text-secondary" : "text-faint"}>
                            {cp.published ? "anchored" : cp.publish_status ?? "pending"}
                          </Prop>
                        )}
                      </ListProps>
                    </ListRow>
                  );
                })}
              </ListView>
            )}

            <a
              href="/docs/receipts-and-checkpoints"
              className="mt-2 inline-flex w-fit items-center gap-1 text-[12px] text-accent underline-offset-2 hover:underline"
            >
              The evidence pack and how to verify it <ArrowSquareOut size={12} />
            </a>
          </section>
        </div>
      </div>

      {exporting && <ExportSheet agents={agents} onClose={() => setExporting(false)} />}

      <ConsoleRail>{railInner}</ConsoleRail>
    </div>
  );
}

/**
 * ──────────────────────────────────────────────────────────────────────────
 *  THE EVIDENCE BUNDLE — one zip a regulator can verify without warg
 * ──────────────────────────────────────────────────────────────────────────
 *
 * Contents (see /docs/evidence-export):
 *   events.jsonl        every event of every session touched by the filter,
 *                       full sessions in chain order, canonical field order
 *   verification.json   per-session verifyChain results recomputed NOW
 *   decisions.jsonl     approval decisions with approver identity and via
 *   compensations.jsonl compensation events with reverses linkage resolved
 *   policies.json       the current ruleset snapshot
 *   checkpoints.json    signed checkpoints overlapping the range
 *   report.html         self-contained human-readable summary (printable)
 *   manifest.json       SHA-256 of every file + Ed25519 sig over the
 *                       canonicalized manifest
 *   verify.mjs          zero-dependency verifier with the public key embedded
 *
 * Sessions are exported WHOLE (never sliced to the time window) because a
 * partial chain cannot be verified; the window selects which sessions are
 * included. Export never mutates events. Capped at 50k events.
 */

import { createHash } from "node:crypto";
import {
  canonicalize,
  verifyChain,
  HASHABLE_EVENT_KEYS,
  type AgentEvent,
} from "@accountability/core";
import { getStore, type StoredCheckpoint, type StoredPolicy } from "./store";
import { getSigningKeypair, signCanonical } from "./signing";
import { buildZip, type ZipEntry } from "./zip";
import { renderVerifyScript } from "./verify-script";

export const EXPORT_EVENT_CAP = 50_000;

export class ExportTooLargeError extends Error {
  constructor(count: number) {
    super(
      `Export matches ${count} events, above the ${EXPORT_EVENT_CAP} cap. Narrow the date range or agent filter.`,
    );
  }
}

export interface ExportArgs {
  accountId: string;
  agentIds?: string[];
  from: string; // ISO inclusive lower bound
  to: string; // ISO inclusive upper bound
}

export interface ExportResult {
  zip: Buffer;
  filename: string;
  totals: { events: number; sessions: number };
}

/** The event with its keys in the canonical (hashing-contract) order + hash. */
function orderedEvent(e: AgentEvent): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of HASHABLE_EVENT_KEYS) out[k] = (e as Record<string, unknown>)[k] ?? null;
  out.hash = e.hash;
  return out;
}

const jsonl = (rows: unknown[]): string =>
  rows.map((r) => JSON.stringify(r)).join("\n") + (rows.length > 0 ? "\n" : "");

const sha256 = (data: string | Buffer): string =>
  createHash("sha256").update(data).digest("hex");

export async function buildEvidenceBundle(args: ExportArgs): Promise<ExportResult> {
  const store = getStore();

  // (1) Which sessions does the filter touch? Page through matching events
  // (bounded), collect their session ids, then pull every session WHOLE.
  const sessionIds = new Set<string>();
  const PAGE = 1000;
  for (let offset = 0; ; offset += PAGE) {
    const { events, total } = await store.query({
      account_id: args.accountId,
      agent_ids: args.agentIds && args.agentIds.length > 0 ? args.agentIds : undefined,
      from: args.from,
      to: args.to,
      limit: PAGE,
      offset,
    });
    if (total > EXPORT_EVENT_CAP) throw new ExportTooLargeError(total);
    for (const e of events) sessionIds.add(e.session_id);
    if (offset + events.length >= total || events.length === 0) break;
  }

  // (2) Full sessions in chain order + verification recomputed at export time.
  const allEvents: AgentEvent[] = [];
  const verification: {
    session_id: string;
    events: number;
    valid: boolean;
    broken_at: number | null;
    broken_event_id: string | null;
    reason: string | null;
  }[] = [];
  for (const sessionId of [...sessionIds].sort()) {
    const chain = await store.bySession(sessionId);
    allEvents.push(...chain);
    if (allEvents.length > EXPORT_EVENT_CAP) throw new ExportTooLargeError(allEvents.length);
    const result = await verifyChain(chain);
    const broken = result.brokenAt !== null ? result.events[result.brokenAt]! : null;
    verification.push({
      session_id: sessionId,
      events: chain.length,
      valid: result.valid,
      broken_at: result.brokenAt,
      broken_event_id: broken?.id ?? null,
      reason: broken?.reason ?? null,
    });
  }

  // (3) Convenience views over the same evidence.
  const inRange = (e: AgentEvent) => e.timestamp >= args.from && e.timestamp <= args.to;
  const decisions = allEvents
    .filter((e) => e.action_type === "approval_decision" && inRange(e))
    .map((e) => {
      const m = e.metadata as Record<string, unknown>;
      return {
        event: orderedEvent(e),
        decision: m.decision ?? null,
        decided_by: m.decided_by ?? e.authority,
        via: m.approved_via ?? "console",
        approver: m.approver ?? null,
        pending_event_id: m.pending_event_id ?? null,
      };
    });

  const byId = new Map(allEvents.map((e) => [e.id, e]));
  const compensations = await Promise.all(
    allEvents
      .filter(
        (e) =>
          (e.action_type === "compensation" || e.action_type === "compensation_failed") &&
          inRange(e),
      )
      .map(async (e) => {
        const reversesId = (e.metadata as { reverses?: string })?.reverses ?? null;
        const original =
          reversesId != null
            ? (byId.get(reversesId) ?? (await store.getById(reversesId).catch(() => null)))
            : null;
        return {
          event: orderedEvent(e),
          reverses: original
            ? {
                id: original.id,
                action_type: original.action_type,
                tool_name: original.tool_name,
                status: original.status,
              }
            : reversesId
              ? { id: reversesId }
              : null,
        };
      }),
  );

  const policies: StoredPolicy[] = await store.listPolicies(args.accountId);
  const checkpoints: StoredCheckpoint[] = (await store.listCheckpoints(args.accountId, 100)).filter(
    (cp) => cp.created_at >= args.from && cp.created_at <= args.to,
  );

  // (4) Assemble files, then the signed manifest over their hashes.
  const kp = await getSigningKeypair();
  const generatedAt = new Date().toISOString();
  const brokenSessions = verification.filter((v) => !v.valid);

  const files: Record<string, string> = {
    "events.jsonl": jsonl(allEvents.map(orderedEvent)),
    "verification.json": JSON.stringify(
      {
        generated_at: generatedAt,
        method:
          "verifyChain recomputed at export time: per-event linkage (prev_hash) + SHA-256 over the canonical event form",
        totals: {
          sessions: verification.length,
          events: allEvents.length,
          valid_sessions: verification.length - brokenSessions.length,
          broken_sessions: brokenSessions.length,
        },
        sessions: verification,
      },
      null,
      2,
    ),
    "decisions.jsonl": jsonl(decisions),
    "compensations.jsonl": jsonl(compensations),
    "policies.json": JSON.stringify({ generated_at: generatedAt, policies }, null, 2),
    "checkpoints.json": JSON.stringify(
      {
        generated_at: generatedAt,
        note: "Signed Merkle-root checkpoints created within the export range. publish_status records external anchoring; without an anchor target a checkpoint proves internal consistency, not independence.",
        checkpoints,
      },
      null,
      2,
    ),
    "report.html": renderReport({
      accountId: args.accountId,
      from: args.from,
      to: args.to,
      generatedAt,
      events: allEvents,
      verification,
      decisions,
      compensations,
      checkpoints,
      keyId: kp.key_id,
    }),
    "verify.mjs": renderVerifyScript(kp.public_key),
  };

  const manifestUnsigned = {
    format: "warg-evidence-pack/1",
    generated_at: generatedAt,
    account_id: args.accountId,
    range: { from: args.from, to: args.to },
    agent_ids: args.agentIds ?? null,
    totals: { events: allEvents.length, sessions: verification.length },
    key_id: kp.key_id,
    public_key: kp.public_key,
    files: Object.fromEntries(Object.entries(files).map(([name, data]) => [name, sha256(data)])),
  };
  const { sig } = await signCanonical(canonicalize(manifestUnsigned));
  const manifest = { ...manifestUnsigned, sig };

  const entries: ZipEntry[] = [
    ...Object.entries(files).map(([name, data]) => ({ name, data })),
    { name: "manifest.json", data: JSON.stringify(manifest, null, 2) },
  ];

  const day = (iso: string) => iso.slice(0, 10);
  return {
    zip: buildZip(entries),
    filename: `warg-evidence-${args.accountId}-${day(args.from)}-${day(args.to)}.zip`,
    totals: { events: allEvents.length, sessions: verification.length },
  };
}

/* ── report.html — plain, hairline, printable, zero external assets ────────*/

function esc(v: unknown): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderReport(p: {
  accountId: string;
  from: string;
  to: string;
  generatedAt: string;
  events: AgentEvent[];
  verification: {
    session_id: string;
    events: number;
    valid: boolean;
    broken_event_id: string | null;
    reason: string | null;
  }[];
  decisions: {
    event: Record<string, unknown>;
    decision: unknown;
    decided_by: unknown;
    via: unknown;
    approver: unknown;
  }[];
  compensations: { event: Record<string, unknown>; reverses: { id: string } | null }[];
  checkpoints: StoredCheckpoint[];
  keyId: string;
}): string {
  const agents = new Set(p.events.map((e) => e.agent_id));
  const broken = p.verification.filter((v) => !v.valid);
  const statusCounts = p.events.reduce<Record<string, number>>((acc, e) => {
    acc[e.status] = (acc[e.status] ?? 0) + 1;
    return acc;
  }, {});

  const verRows = p.verification
    .map(
      (v) => `<tr>
  <td class="mono">${esc(v.session_id)}</td>
  <td class="num">${v.events}</td>
  <td>${v.valid ? '<span class="okc">valid</span>' : '<span class="badc">broken</span>'}</td>
  <td class="mono">${esc(v.broken_event_id ?? "")}</td>
  <td>${esc(v.reason ?? "")}</td>
</tr>`,
    )
    .join("\n");

  const decRows = p.decisions
    .map((d) => {
      const e = d.event as { timestamp?: string; tool_name?: string; id?: string };
      const approver = d.approver as { slack_user_name?: string } | null;
      return `<tr>
  <td class="mono">${esc(e.timestamp)}</td>
  <td class="mono">${esc(e.tool_name)}</td>
  <td>${d.decision === "approved" ? '<span class="okc">approved</span>' : '<span class="badc">denied</span>'}</td>
  <td class="mono">${esc(d.decided_by)}${approver?.slack_user_name ? ` (${esc(approver.slack_user_name)})` : ""}</td>
  <td class="mono">${esc(d.via)}</td>
</tr>`;
    })
    .join("\n");

  const compRows = p.compensations
    .map((c) => {
      const e = c.event as {
        timestamp?: string;
        tool_name?: string;
        action_type?: string;
        status?: string;
      };
      return `<tr>
  <td class="mono">${esc(e.timestamp)}</td>
  <td class="mono">${esc(e.tool_name)}</td>
  <td>${e.action_type === "compensation" ? '<span class="okc">compensation</span>' : '<span class="badc">failed</span>'}</td>
  <td class="mono">${esc(c.reverses?.id ?? "")}</td>
  <td class="mono">${esc(e.status)}</td>
</tr>`;
    })
    .join("\n");

  const cpRows = p.checkpoints
    .map(
      (cp) => `<tr>
  <td class="mono">${esc(cp.created_at)}</td>
  <td class="mono">${esc(cp.root_hash.slice(0, 24))}…</td>
  <td class="num">${cp.session_count}</td>
  <td class="num">${cp.event_count}</td>
  <td>${cp.published ? '<span class="okc">anchored</span>' : esc(cp.publish_status ?? "not anchored")}</td>
</tr>`,
    )
    .join("\n");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>warg evidence report — ${esc(p.accountId)}</title>
<style>
  :root { color-scheme: light; }
  body { font: 14px/1.5 -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
         color: #16181d; margin: 48px auto; max-width: 880px; padding: 0 24px; }
  h1 { font-size: 20px; font-weight: 500; margin: 0 0 4px; }
  h2 { font-size: 15px; font-weight: 500; margin: 36px 0 8px; }
  p  { color: #494f59; margin: 6px 0; }
  .mono { font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace; font-size: 12px; }
  .muted { color: #8a909a; }
  table { border-collapse: collapse; width: 100%; margin-top: 8px; }
  th { text-align: left; font-weight: 500; font-size: 12px; color: #8a909a;
       border-bottom: 1px solid #e8e9ec; padding: 6px 10px 6px 0; }
  td { border-bottom: 1px solid #f0f1f3; padding: 6px 10px 6px 0; font-size: 13px;
       vertical-align: top; word-break: break-all; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  .okc  { color: #1a7f4b; }
  .badc { color: #b3261e; }
  .kv { display: grid; grid-template-columns: 220px 1fr; gap: 4px 16px; margin-top: 8px; }
  .kv dt { color: #8a909a; font-size: 13px; }
  .kv dd { margin: 0; font-size: 13px; }
  @media print { body { margin: 0; } }
</style>
</head>
<body>
<h1>Evidence report</h1>
<p class="muted mono">account ${esc(p.accountId)} · ${esc(p.from)} to ${esc(p.to)} · generated ${esc(p.generatedAt)}</p>
<p>This report summarizes the machine-verifiable evidence in this bundle. Do not take it
on trust: run <span class="mono">node verify.mjs</span> in this folder to recompute every
hash chain and verify the manifest signature (key id <span class="mono">${esc(p.keyId)}</span>).</p>

<h2>Totals</h2>
<dl class="kv">
  <dt>Events</dt><dd>${p.events.length}</dd>
  <dt>Sessions</dt><dd>${p.verification.length}</dd>
  <dt>Agents</dt><dd>${agents.size}</dd>
  <dt>By status</dt><dd class="mono">${esc(
    Object.entries(statusCounts)
      .map(([k, v]) => `${k} ${v}`)
      .join(" · "),
  )}</dd>
  <dt>Integrity</dt><dd>${
    broken.length === 0
      ? '<span class="okc">all session chains valid at export time</span>'
      : `<span class="badc">${broken.length} of ${p.verification.length} session chains broken</span>`
  }</dd>
</dl>

<h2>Integrity by session</h2>
<table>
  <thead><tr><th>Session</th><th class="num">Events</th><th>Chain</th><th>First break</th><th>Reason</th></tr></thead>
  <tbody>${verRows || '<tr><td colspan="5" class="muted">No sessions in range.</td></tr>'}</tbody>
</table>

<h2>Decision log</h2>
<p class="muted">Each decision is itself a hash-chained event; approver identity is recorded in its metadata.</p>
<table>
  <thead><tr><th>Time</th><th>Action</th><th>Decision</th><th>Decided by</th><th>Via</th></tr></thead>
  <tbody>${decRows || '<tr><td colspan="5" class="muted">No approval decisions in range.</td></tr>'}</tbody>
</table>

<h2>Reversal log</h2>
<table>
  <thead><tr><th>Time</th><th>Inverse</th><th>Kind</th><th>Reverses event</th><th>Status</th></tr></thead>
  <tbody>${compRows || '<tr><td colspan="5" class="muted">No compensations in range.</td></tr>'}</tbody>
</table>

<h2>Checkpoints in range</h2>
<p class="muted">A checkpoint is a signed Merkle root over every session's chain head. Without an
external anchor target it proves internal consistency, not independence.</p>
<table>
  <thead><tr><th>Created</th><th>Root</th><th class="num">Sessions</th><th class="num">Events</th><th>Anchor</th></tr></thead>
  <tbody>${cpRows || '<tr><td colspan="5" class="muted">No checkpoints in range.</td></tr>'}</tbody>
</table>

<p class="muted" style="margin-top: 36px">Produced by warg. The bundle is designed to support
EU AI Act Article 12 logging obligations; it is evidence tooling, not legal advice.</p>
</body>
</html>
`;
}

/**
 * Phase 4: the Article 12 evidence pack.
 *
 *   - Receipts: approval decisions carry metadata.receipt whose Ed25519
 *     signature verifies against the deployment public key, and fails when a
 *     signed field is altered.
 *   - Checkpoints: the Merkle root is deterministic for the same sessions,
 *     changes when a session head changes, and the checkpoint signature
 *     verifies over the canonical payload.
 *   - The export bundle: the manifest signature verifies and fails on a
 *     flipped byte; verify.mjs (run as a real child process) passes on a good
 *     bundle and reports the EXACT tampered event when one byte of
 *     events.jsonl is altered.
 *
 * Runs against the dev file store in a temp directory. The only fetch surface
 * (the Slack notify fired by decideApproval's pending paths — none here) is
 * irrelevant; no fetch is stubbed because nothing on these paths calls out.
 */

import { describe, it, expect, beforeAll } from "vitest";
import { mkdtempSync, writeFileSync, mkdirSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  computeHash,
  canonicalize,
  type AgentEvent,
  type SealedEvent,
} from "@accountability/core";
import type { EventStore } from "../lib/store";

const ACCOUNT = "default";

let store: EventStore;
let signing: typeof import("../lib/signing");
let checkpointLib: typeof import("../lib/checkpoint");
let exportLib: typeof import("../lib/export-bundle");
let decisionLib: typeof import("../lib/approval-decision");

beforeAll(async () => {
  process.chdir(mkdtempSync(path.join(tmpdir(), "warg-evidence-")));
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.SUPABASE_ANON_KEY;
  delete process.env.INGEST_SECRET;
  delete process.env.WARG_ANCHOR_URL;
  process.env.APP_ENCRYPTION_KEY = "evidence-pack-test-key";
  // Pin a constant Ed25519 seed so the deployment key (and therefore every
  // signature and the embedded verify.mjs public key) is deterministic.
  process.env.WARG_SIGNING_KEY = Buffer.alloc(32, 7).toString("base64");

  store = (await import("../lib/store")).getStore();
  signing = await import("../lib/signing");
  checkpointLib = await import("../lib/checkpoint");
  exportLib = await import("../lib/export-bundle");
  decisionLib = await import("../lib/approval-decision");
});

/* ── helpers: REAL hash chains so verifyChain and verify.mjs pass ───────────*/

let seq = 0;
async function seedChain(
  sessionId: string,
  specs: { action: string; inputs?: Record<string, unknown>; status?: AgentEvent["status"] }[],
): Promise<SealedEvent[]> {
  const out: SealedEvent[] = [];
  let prev: string | null = null;
  for (const spec of specs) {
    seq += 1;
    const draft: AgentEvent = {
      id: `evt-${seq}-${crypto.randomUUID()}`,
      timestamp: new Date(Date.now() - 3_600_000 + seq * 1000).toISOString(),
      agent_id: "evidence-agent",
      session_id: sessionId,
      action_type: spec.action,
      tool_name: spec.action,
      inputs: spec.inputs ?? { amount_usd: 100 + seq },
      reasoning: null,
      authority: "account:default",
      outcome: { ok: true },
      status: spec.status ?? "completed",
      metadata: { account_id: ACCOUNT },
      prev_hash: prev,
      hash: null,
    };
    const hash = await computeHash(draft, prev);
    const sealed = { ...draft, hash } as SealedEvent;
    out.push(sealed);
    prev = hash;
  }
  const res = await store.appendBatch(sessionId, null, out);
  expect(res.status).toBe("ok");
  return out;
}

/** Minimal reader for the stored-method zips lib/zip.ts produces. */
function readZipEntries(buf: Buffer): Map<string, Buffer> {
  const out = new Map<string, Buffer>();
  let off = 0;
  while (off + 4 <= buf.length && buf.readUInt32LE(off) === 0x04034b50) {
    const size = buf.readUInt32LE(off + 22);
    const nameLen = buf.readUInt16LE(off + 26);
    const extraLen = buf.readUInt16LE(off + 28);
    const name = buf.toString("utf8", off + 30, off + 30 + nameLen);
    const start = off + 30 + nameLen + extraLen;
    out.set(name, Buffer.from(buf.subarray(start, start + size)));
    off = start + size;
  }
  return out;
}

/* ── Receipts ───────────────────────────────────────────────────────────────*/

describe("ed25519 receipts on decisions", () => {
  it("a decision event's receipt verifies against the deployment public key", async () => {
    const [pending] = await seedChain("receipt-sess", [
      { action: "issue_refund", inputs: { amount_usd: 4200 }, status: "pending" },
    ]);
    const result = await decisionLib.decideApproval({
      accountId: ACCOUNT,
      eventId: pending!.id,
      decision: "approve",
      identity: { via: "console", decided_by: "console:reviewer" },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const meta = result.event.metadata as { receipt?: { key_id: string; sig: string } };
    expect(meta.receipt?.sig).toBeTruthy();

    const kp = await signing.getSigningKeypair();
    expect(meta.receipt!.key_id).toBe(kp.key_id);
    expect(signing.verifyEventReceipt(result.event, kp.public_key)).toBe(true);

    // Tampering any signed field invalidates the receipt.
    const tampered = { ...result.event, authority: "console:someone-else" } as AgentEvent;
    expect(signing.verifyEventReceipt(tampered, kp.public_key)).toBe(false);
  });
});

/* ── Checkpoints ────────────────────────────────────────────────────────────*/

describe("integrity checkpoints", () => {
  it("the root is deterministic for the same sessions and the signature verifies", async () => {
    await seedChain("cp-sess-a", [{ action: "create_record" }, { action: "update_record" }]);
    await seedChain("cp-sess-b", [{ action: "send_email" }]);

    const first = await checkpointLib.createCheckpoint(ACCOUNT);
    const second = await checkpointLib.createCheckpoint(ACCOUNT);
    expect(second.root_hash).toBe(first.root_hash);
    expect(second.session_count).toBe(first.session_count);

    // The signature covers the canonical payload exactly as stored.
    const kp = await signing.getSigningKeypair();
    const payload = {
      account_id: first.account_id,
      created_at: first.created_at,
      root_hash: first.root_hash,
      session_count: first.session_count,
      event_count: first.event_count,
    };
    expect(signing.verifyCanonical(canonicalize(payload), first.sig, kp.public_key)).toBe(true);
    expect(first.publish_status).toBe("no anchor configured");

    // A new event moves a session head and therefore the root.
    await seedChain("cp-sess-c", [{ action: "lookup" }]);
    const third = await checkpointLib.createCheckpoint(ACCOUNT);
    expect(third.root_hash).not.toBe(first.root_hash);
  });
});

/* ── The export bundle ──────────────────────────────────────────────────────*/

describe("the evidence bundle", () => {
  const from = new Date(Date.now() - 86_400_000).toISOString();
  const to = new Date(Date.now() + 86_400_000).toISOString();

  it("manifest signature verifies and fails on a flipped byte", async () => {
    const bundle = await exportLib.buildEvidenceBundle({ accountId: ACCOUNT, from, to });
    const entries = readZipEntries(bundle.zip);
    expect([...entries.keys()].sort()).toEqual(
      [
        "checkpoints.json",
        "compensations.jsonl",
        "decisions.jsonl",
        "events.jsonl",
        "manifest.json",
        "policies.json",
        "report.html",
        "verification.json",
        "verify.mjs",
      ].sort(),
    );

    const manifest = JSON.parse(entries.get("manifest.json")!.toString("utf8")) as {
      sig: string;
      public_key: string;
      files: Record<string, string>;
      generated_at: string;
    } & Record<string, unknown>;
    const { sig, ...unsigned } = manifest;
    expect(signing.verifyCanonical(canonicalize(unsigned), sig, manifest.public_key)).toBe(true);

    // Tamper must alter bytes the signature covers: bump a signed field by a
    // guaranteed-different value (the old generated_at slice could re-create
    // the same string ~10% of runs).
    const flipped = {
      ...unsigned,
      totals: {
        ...(unsigned.totals as { events: number; sessions: number }),
        events: ((unsigned.totals as { events?: number }).events ?? 0) + 1,
      },
    };
    expect(signing.verifyCanonical(canonicalize(flipped), sig, manifest.public_key)).toBe(false);
  });

  it("decisions.jsonl carries approver identity and via", async () => {
    const bundle = await exportLib.buildEvidenceBundle({ accountId: ACCOUNT, from, to });
    const entries = readZipEntries(bundle.zip);
    const lines = entries
      .get("decisions.jsonl")!
      .toString("utf8")
      .split("\n")
      .filter(Boolean)
      .map((l) => JSON.parse(l) as { decision: string; decided_by: string; via: string });
    expect(lines.length).toBeGreaterThan(0);
    expect(lines[0]!.decision).toBe("approved");
    expect(lines[0]!.decided_by).toBe("console:reviewer");
    expect(lines[0]!.via).toBe("console");
  });

  it("verify.mjs passes on a good bundle and names the exact tampered event", async () => {
    const bundle = await exportLib.buildEvidenceBundle({ accountId: ACCOUNT, from, to });
    const entries = readZipEntries(bundle.zip);

    const dir = mkdtempSync(path.join(tmpdir(), "warg-bundle-"));
    mkdirSync(dir, { recursive: true });
    for (const [name, data] of entries) writeFileSync(path.join(dir, name), data);

    // (a) Pristine bundle verifies with exit code 0.
    let goodOut = "";
    let goodExit = 0;
    try {
      goodOut = execFileSync("node", ["verify.mjs"], { cwd: dir, encoding: "utf8" });
    } catch (err) {
      const e = err as { status?: number; stdout?: string };
      goodExit = e.status ?? 1;
      goodOut = e.stdout ?? "";
    }
    expect(goodExit).toBe(0);
    expect(goodOut).toContain("RESULT: VERIFIED");

    // (b) Alter ONE byte inside an event's inputs (JSON stays parseable):
    // amount 4200 -> 4209 on the held refund event.
    const eventsPath = path.join(dir, "events.jsonl");
    const original = readFileSync(eventsPath, "utf8");
    const lines = original.split("\n").filter(Boolean);
    const idx = lines.findIndex((l) => l.includes('"amount_usd":4200'));
    expect(idx).toBeGreaterThanOrEqual(0);
    const tamperedEventId = (JSON.parse(lines[idx]!) as { id: string }).id;
    lines[idx] = lines[idx]!.replace('"amount_usd":4200', '"amount_usd":4209');
    writeFileSync(eventsPath, lines.join("\n") + "\n");

    let failedOut = "";
    let exitCode = 0;
    try {
      failedOut = execFileSync("node", ["verify.mjs"], { cwd: dir, encoding: "utf8" });
    } catch (err) {
      const e = err as { status?: number; stdout?: string };
      exitCode = e.status ?? 1;
      failedOut = e.stdout ?? "";
    }
    expect(exitCode).not.toBe(0);
    expect(failedOut).toContain("RESULT: FAILED");
    // The file-hash check flags the altered file…
    expect(failedOut).toContain("events.jsonl: hash mismatch");
    // …and the chain check names the exact event that was tampered with.
    expect(failedOut).toContain(`breaks at event ${tamperedEventId}`);
    expect(failedOut).toContain("hash mismatch (a field of this event was tampered with)");
  });
});

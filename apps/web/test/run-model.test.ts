/**
 * THE RUN OBJECT (Observe) contract:
 *
 *   • deriveRun / deriveRuns are PURE: session grouping (with the agent+window
 *     fallback for session-less legacy events), status derivation, the
 *     count/cost rollups, intent merge, and integrity merge — and they never
 *     fetch.
 *   • /api/runs LIST derives run summaries on read, newest first, paginates by
 *     a started_at cursor, filters by agent_id + status, and never leaks events
 *     across accounts.
 *   • /api/runs/[id] returns the run summary + ordered events + the recomputed
 *     verify verdicts for exactly that run (a planted tamper surfaces as
 *     tamperedAtStep), and a session-less legacy run still groups + verifies.
 *
 * No Supabase env → the dev LocalFileStore is used, scoped to a temp dir.
 */

import { describe, it, expect, beforeAll, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { computeHash, type AgentEvent, type SealedEvent } from "@accountability/core";
import type { EventStore } from "../lib/store";

const ACCOUNT = "acct-runs";
const OTHER = "acct-other";

let store: EventStore;
let run: typeof import("../lib/run");
let runsRoute: typeof import("../app/api/runs/route");
let runRoute: typeof import("../app/api/runs/[id]/route");

beforeAll(async () => {
  process.chdir(mkdtempSync(path.join(tmpdir(), "warg-runs-")));
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.SUPABASE_ANON_KEY;

  store = (await import("../lib/store")).getStore();
  run = await import("../lib/run");
  runsRoute = await import("../app/api/runs/route");
  runRoute = await import("../app/api/runs/[id]/route");
});

/* ── seeding: REAL hash chains so verifyChain passes (or fails where planted) ─ */

let seq = 0;
interface Spec {
  action: string;
  status?: AgentEvent["status"];
  inputs?: Record<string, unknown>;
  outcome?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
  /** Alter the stored inputs AFTER hashing → verifyChain flags this event. */
  corruptInputs?: Record<string, unknown>;
}

function draftOf(
  account: string,
  sessionId: string,
  agentId: string,
  spec: Spec,
  prev: string | null,
  ts: number,
): AgentEvent {
  seq += 1;
  return {
    id: `evt-${seq}-${crypto.randomUUID()}`,
    timestamp: new Date(ts).toISOString(),
    agent_id: agentId,
    session_id: sessionId,
    action_type: spec.action,
    tool_name: spec.action === "llm_completion" ? "gpt-4o" : spec.action,
    inputs: spec.inputs ?? {},
    reasoning: null,
    authority: `account:${account}`,
    outcome: spec.outcome ?? { ok: true },
    status: spec.status ?? "completed",
    metadata: { account_id: account, ...(spec.metadata ?? {}) },
    prev_hash: prev,
    hash: null,
  };
}

async function sealChain(
  account: string,
  sessionId: string,
  agentId: string,
  specs: Spec[],
  baseMs: number,
): Promise<SealedEvent[]> {
  const out: SealedEvent[] = [];
  let prev: string | null = null;
  for (let i = 0; i < specs.length; i++) {
    const draft = draftOf(account, sessionId, agentId, specs[i]!, prev, baseMs + i * 1000);
    const hash = await computeHash(draft, prev);
    const stored = { ...draft, hash } as SealedEvent;
    if (specs[i]!.corruptInputs) stored.inputs = specs[i]!.corruptInputs!;
    out.push(stored);
    prev = hash;
  }
  return out;
}

async function seedSession(
  account: string,
  sessionId: string,
  agentId: string,
  specs: Spec[],
  baseMs: number,
): Promise<SealedEvent[]> {
  const sealed = await sealChain(account, sessionId, agentId, specs, baseMs);
  const res = await store.appendBatch(sessionId, null, sealed, account);
  expect(res.status).toBe("ok");
  return sealed;
}

const HOUR = 3_600_000;
const llmSpec: Spec = {
  action: "llm_completion",
  inputs: { model: "gpt-4o" },
  outcome: { usage: { prompt_tokens: 600, completion_tokens: 400, total_tokens: 1000 } },
};

/* ── deriveRun / deriveRuns (pure) ──────────────────────────────────────────*/

describe("deriveRun — derived summary fields", () => {
  const events: AgentEvent[] = [
    { ...stub("a1", "s-x", "agent-x", "llm_completion", "completed", 0), inputs: { model: "gpt-4o" }, outcome: { usage: { total_tokens: 1000 } }, tool_name: "gpt-4o" },
    stub("a2", "s-x", "agent-x", "issue_refund", "completed", 1000),
    { ...stub("a3", "s-x", "agent-x", "process_return", "pending", 2000) },
    { ...stub("a4", "s-x", "agent-x", "reverse_refund", "completed", 3000), metadata: { reverses: "a2" } },
  ];

  it("rolls up counts, cost, id and by_session", () => {
    const r = run.deriveRun(events, { now: 4000 + run.ACTIVE_WINDOW_MS + 1 });
    expect(r.id).toBe("s-x");
    expect(r.by_session).toBe(true);
    expect(r.event_count).toBe(4);
    // actions = everything except the single llm_completion
    expect(r.action_count).toBe(3);
    // one held (pending) action
    expect(r.approval_count).toBe(1);
    // one compensation (metadata.reverses)
    expect(r.undo_count).toBe(1);
    expect(r.cost_usd).toBeGreaterThan(0);
  });

  it("derives status: pending → active", () => {
    const r = run.deriveRun(events, { now: 10 * HOUR });
    expect(r.status).toBe("active");
  });

  it("derives status: recent last event → active, old → completed, terminal failed → failed", () => {
    const done = [stub("b1", "s-y", "agent-y", "lookup", "completed", 0)];
    const old = run.deriveRun(done, { now: run.ACTIVE_WINDOW_MS + 100 });
    expect(old.status).toBe("completed");
    const fresh = run.deriveRun(done, { now: 100 });
    expect(fresh.status).toBe("active");

    const failed = [
      stub("c1", "s-z", "agent-z", "lookup", "completed", 0),
      stub("c2", "s-z", "agent-z", "charge", "failed", 1000),
    ];
    expect(run.deriveRun(failed, { now: 10 * HOUR }).status).toBe("failed");
  });

  it("merges integrity from the verdicts (intact vs tamperedAtStep)", () => {
    const intact = run.deriveRun(events, { integrityOf: () => true });
    expect(intact.integrity).toEqual({ state: "intact", total: 4 });

    const tampered = run.deriveRun(events, {
      integrityOf: (e) => (e.id === "a3" ? false : true),
    });
    expect(tampered.integrity).toEqual({ state: "tampered", step: 3, total: 4 });

    const verifying = run.deriveRun(events, { integrityOf: () => null });
    expect(verifying.integrity).toEqual({ state: "verifying" });
  });

  it("is pure — never fetches", () => {
    const spy = vi.spyOn(globalThis, "fetch");
    run.deriveRun(events, { integrityOf: () => true, now: 5000 });
    run.deriveRuns(events, { integrityOf: () => true, now: 5000 });
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe("deriveRuns — grouping, fallback, intent merge", () => {
  it("groups by session, falls back to agent+window, and merges intent", () => {
    const t = 1_000_000_000_000; // fixed epoch base
    const events: AgentEvent[] = [
      stub("s1a", "s-1", "agent-1", "lookup", "completed", t),
      stub("s1b", "s-1", "agent-1", "charge", "completed", t + 1000),
      stub("s2a", "s-2", "agent-2", "lookup", "completed", t + 2000),
      // two session-less events for one agent inside one fallback window
      stub("f1", "", "legacy", "lookup", "completed", t + 3000),
      stub("f2", "", "legacy", "charge", "completed", t + 4000),
      // a session-less event far outside that window → a second fallback bucket
      stub("f3", "", "legacy", "send_email", "completed", t + 2 * run.FALLBACK_WINDOW_MS),
    ];

    const runs = run.deriveRuns(events, { intents: { "s-1": "refund order 9" }, now: t });
    // 2 sessions + 2 fallback buckets
    expect(runs.length).toBe(4);

    const s1 = runs.find((r) => r.id === "s-1")!;
    expect(s1.by_session).toBe(true);
    expect(s1.event_count).toBe(2);
    expect(s1.intent).toBe("refund order 9");

    const s2 = runs.find((r) => r.id === "s-2")!;
    expect(s2.intent).toBeNull();

    const fallbacks = runs.filter((r) => !r.by_session);
    expect(fallbacks.length).toBe(2);
    expect(fallbacks.every((r) => r.id.startsWith("f:legacy:"))).toBe(true);
    expect(fallbacks.every((r) => r.intent === null)).toBe(true);
  });

  it("orders runs newest-first by started_at", () => {
    const t = 1_000_000_500_000;
    const events: AgentEvent[] = [
      stub("old", "s-old", "agent-o", "lookup", "completed", t),
      stub("new", "s-new", "agent-o", "lookup", "completed", t + 10_000),
    ];
    const runs = run.deriveRuns(events, { now: t });
    expect(runs[0]!.id).toBe("s-new");
    expect(runs[1]!.id).toBe("s-old");
  });
});

/* ── /api/runs — list ───────────────────────────────────────────────────────*/

describe("GET /api/runs — list, derived on read", () => {
  it("paginates newest-first by a started_at cursor", async () => {
    const base = Date.now() - 4 * HOUR;
    await seedSession(ACCOUNT, "page-1", "pager", [{ action: "lookup" }], base);
    await seedSession(ACCOUNT, "page-2", "pager", [{ action: "lookup" }], base + HOUR);
    await seedSession(ACCOUNT, "page-3", "pager", [{ action: "lookup" }], base + 2 * HOUR);

    const first = await json(
      runsRoute.GET(req(`/api/runs?account_id=${ACCOUNT}&agent_id=pager&limit=2`)),
    );
    expect(first.runs.map((r: { id: string }) => r.id)).toEqual(["page-3", "page-2"]);
    expect(first.nextCursor).toBeTruthy();

    const second = await json(
      runsRoute.GET(
        req(`/api/runs?account_id=${ACCOUNT}&agent_id=pager&limit=2&cursor=${encodeURIComponent(first.nextCursor)}`),
      ),
    );
    expect(second.runs.map((r: { id: string }) => r.id)).toEqual(["page-1"]);
  });

  it("filters by status and never leaks across accounts", async () => {
    const base = Date.now() - 6 * HOUR;
    await seedSession(ACCOUNT, "act-1", "statuser", [{ action: "issue_refund", status: "pending" }], base);
    await seedSession(ACCOUNT, "done-1", "statuser", [{ action: "lookup", status: "completed" }], base + HOUR);
    // a same-named-agent run owned by ANOTHER account must not appear.
    await seedSession(OTHER, "leak-1", "statuser", [{ action: "lookup" }], base + 2 * HOUR);

    const active = await json(
      runsRoute.GET(req(`/api/runs?account_id=${ACCOUNT}&agent_id=statuser&status=active`)),
    );
    const ids = active.runs.map((r: { id: string }) => r.id);
    expect(ids).toContain("act-1");
    expect(ids).not.toContain("done-1");
    expect(ids).not.toContain("leak-1");

    const all = await json(
      runsRoute.GET(req(`/api/runs?account_id=${ACCOUNT}&agent_id=statuser&limit=50`)),
    );
    expect(all.runs.map((r: { id: string }) => r.id)).not.toContain("leak-1");
  });

  it("requires account_id", async () => {
    const res = await runsRoute.GET(req(`/api/runs`));
    expect(res.status).toBe(400);
  });
});

/* ── /api/runs/[id] — single ────────────────────────────────────────────────*/

describe("GET /api/runs/[id] — summary + ordered events + verdicts", () => {
  it("returns a clean run with intact verdicts and the merged intent", async () => {
    const base = Date.now() - 8 * HOUR;
    await seedSession(ACCOUNT, "single-clean", "solo", [llmSpec, { action: "issue_refund" }], base);
    await store.saveSessionIntent(ACCOUNT, "single-clean", "issue a refund for order 12");

    const d = await json(runRoute.GET(req(`/api/runs/single-clean?account_id=${ACCOUNT}`), { params: { id: "single-clean" } }));
    expect(d.run.id).toBe("single-clean");
    expect(d.run.intent).toBe("issue a refund for order 12");
    expect(d.run.integrity).toEqual({ state: "intact", total: 2 });
    expect(d.events.length).toBe(2);
    expect(d.verify.valid).toBe(true);
  });

  it("surfaces a planted tamper as tamperedAtStep", async () => {
    const base = Date.now() - 9 * HOUR;
    await seedSession(ACCOUNT, "single-bad", "solo", [
      { action: "lookup" },
      { action: "issue_refund", inputs: { amount_usd: 100 }, corruptInputs: { amount_usd: 9999 } },
      { action: "send_email" },
    ], base);

    const d = await json(runRoute.GET(req(`/api/runs/single-bad?account_id=${ACCOUNT}`), { params: { id: "single-bad" } }));
    expect(d.verify.valid).toBe(false);
    expect(d.run.integrity.state).toBe("tampered");
    expect(d.run.integrity.step).toBe(2);
  });

  it("scopes by account — another account's session is a 404", async () => {
    const res = await runRoute.GET(req(`/api/runs/single-clean?account_id=${OTHER}`), { params: { id: "single-clean" } });
    expect(res.status).toBe(404);
  });

  it("groups + verifies a session-less legacy run via the fallback id", async () => {
    const base = Date.now() - 10 * HOUR;
    // Session-less legacy events: a real chain stored directly (no session_id).
    const sealed = await sealChain(ACCOUNT, "", "legacy-agent", [
      { action: "lookup" },
      { action: "charge" },
    ], base);
    await store.insert(sealed, ACCOUNT);

    const bucket = Math.floor(base / run.FALLBACK_WINDOW_MS);
    const id = `f:legacy-agent:${bucket}`;
    const d = await json(runRoute.GET(req(`/api/runs/${encodeURIComponent(id)}?account_id=${ACCOUNT}`), { params: { id } }));
    expect(d.run.by_session).toBe(false);
    expect(d.run.id).toBe(id);
    expect(d.events.length).toBe(2);
    expect(d.verify.valid).toBe(true);
  });
});

/* ── helpers ────────────────────────────────────────────────────────────────*/

function stub(
  id: string,
  sessionId: string,
  agentId: string,
  action: string,
  status: AgentEvent["status"],
  ts: number,
): AgentEvent {
  return {
    id,
    timestamp: new Date(ts).toISOString(),
    agent_id: agentId,
    session_id: sessionId,
    action_type: action,
    tool_name: action,
    inputs: {},
    reasoning: null,
    authority: "account:test",
    outcome: { ok: true },
    status,
    metadata: {},
    prev_hash: null,
    hash: null,
  };
}

function req(url: string): Request {
  return new Request(`http://localhost${url}`);
}

async function json(resOrPromise: Response | Promise<Response>) {
  const res = await resOrPromise;
  return res.json();
}

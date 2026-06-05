/**
 * Unit tests for the integrity module.
 *
 * These tests are the proof behind the product claim: a valid chain verifies,
 * and ANY tampered field (or reordering, insertion, deletion, or edited hash)
 * breaks verification at the right point.
 */

import { describe, it, expect } from "vitest";
import {
  canonicalize,
  computeHash,
  verifyChain,
} from "../src/integrity.js";
import type { AgentEvent } from "../src/schema.js";

/** Build a minimal valid event with the given overrides. */
function makeEvent(overrides: Partial<AgentEvent>): AgentEvent {
  return {
    id: "00000000-0000-0000-0000-000000000000",
    timestamp: "2026-01-01T00:00:00.000Z",
    agent_id: "agent-1",
    session_id: "session-1",
    action_type: "tool_call",
    tool_name: "send_email",
    inputs: { to: "a@b.com" },
    reasoning: "because",
    authority: "user:42",
    outcome: { ok: true },
    status: "completed",
    metadata: {},
    prev_hash: null,
    hash: null,
    ...overrides,
  };
}

/**
 * Build a correctly-chained list of events: each event's prev_hash points at the
 * previous event's hash, and each hash is computed canonically.
 */
async function buildChain(n: number): Promise<AgentEvent[]> {
  const events: AgentEvent[] = [];
  let prevHash: string | null = null;
  for (let i = 0; i < n; i++) {
    const event = makeEvent({
      id: `id-${i}`,
      action_type: i % 2 === 0 ? "tool_call" : "llm_completion",
      inputs: { index: i },
      prev_hash: prevHash,
    });
    event.hash = await computeHash(event, prevHash);
    prevHash = event.hash;
    events.push(event);
  }
  return events;
}

describe("canonicalize", () => {
  it("is order-independent for object keys", () => {
    expect(canonicalize({ a: 1, b: 2 })).toBe(canonicalize({ b: 2, a: 1 }));
  });

  it("sorts nested object keys deterministically", () => {
    const a = canonicalize({ z: { y: 1, x: 2 }, a: [3, { d: 4, c: 5 }] });
    const b = canonicalize({ a: [3, { c: 5, d: 4 }], z: { x: 2, y: 1 } });
    expect(a).toBe(b);
  });

  it("preserves array order (order is meaningful)", () => {
    expect(canonicalize([1, 2, 3])).not.toBe(canonicalize([3, 2, 1]));
  });
});

describe("computeHash", () => {
  it("is deterministic for identical content", async () => {
    const e = makeEvent({});
    expect(await computeHash(e, null)).toBe(await computeHash(e, null));
  });

  it("changes when prevHash changes", async () => {
    const e = makeEvent({});
    const h1 = await computeHash(e, null);
    const h2 = await computeHash(e, "deadbeef");
    expect(h1).not.toBe(h2);
  });

  it("is independent of JSON key order in inputs", async () => {
    const e1 = makeEvent({ inputs: { a: 1, b: 2 } });
    const e2 = makeEvent({ inputs: { b: 2, a: 1 } });
    expect(await computeHash(e1, null)).toBe(await computeHash(e2, null));
  });
});

describe("verifyChain", () => {
  it("verifies a valid chain", async () => {
    const chain = await buildChain(5);
    const result = await verifyChain(chain);
    expect(result.valid).toBe(true);
    expect(result.brokenAt).toBeNull();
    expect(result.events.every((e) => e.valid)).toBe(true);
  });

  it("verifies a single-event chain", async () => {
    const chain = await buildChain(1);
    const result = await verifyChain(chain);
    expect(result.valid).toBe(true);
  });

  it("verifies an empty chain", async () => {
    const result = await verifyChain([]);
    expect(result.valid).toBe(true);
    expect(result.events).toHaveLength(0);
  });

  // The central property: tampering ANY field breaks verification.
  const tamperFields: Array<[string, (e: AgentEvent) => void]> = [
    ["inputs", (e) => ((e.inputs as Record<string, unknown>).index = 999)],
    ["outcome", (e) => ((e.outcome as Record<string, unknown>).ok = false)],
    ["reasoning", (e) => (e.reasoning = "different reason")],
    ["authority", (e) => (e.authority = "user:attacker")],
    ["action_type", (e) => (e.action_type = "db_write")],
    ["tool_name", (e) => (e.tool_name = "delete_everything")],
    ["status", (e) => (e.status = "failed")],
    ["timestamp", (e) => (e.timestamp = "2030-01-01T00:00:00.000Z")],
    ["agent_id", (e) => (e.agent_id = "imposter")],
    ["metadata", (e) => (e.metadata = { injected: true })],
  ];

  for (const [field, mutate] of tamperFields) {
    it(`detects tampering of "${field}" at the tampered event`, async () => {
      const chain = await buildChain(5);
      mutate(chain[2]!); // tamper the 3rd event WITHOUT recomputing its hash
      const result = await verifyChain(chain);
      expect(result.valid).toBe(false);
      expect(result.brokenAt).toBe(2);
      expect(result.events[2]!.valid).toBe(false);
    });
  }

  it("detects an edited hash", async () => {
    const chain = await buildChain(4);
    chain[1]!.hash = "f".repeat(64);
    const result = await verifyChain(chain);
    expect(result.valid).toBe(false);
    expect(result.brokenAt).toBe(1);
  });

  it("detects a tampered prev_hash (linkage break)", async () => {
    const chain = await buildChain(4);
    chain[2]!.prev_hash = "0".repeat(64);
    const result = await verifyChain(chain);
    expect(result.valid).toBe(false);
    expect(result.brokenAt).toBe(2);
  });

  it("detects a deleted event (reorder break propagates)", async () => {
    const chain = await buildChain(5);
    chain.splice(2, 1); // remove the 3rd event
    const result = await verifyChain(chain);
    expect(result.valid).toBe(false);
    // event that previously pointed at the removed event now mis-links
    expect(result.brokenAt).toBe(2);
  });

  it("detects an inserted (forged) event", async () => {
    const chain = await buildChain(5);
    const forged = makeEvent({
      id: "forged",
      inputs: { evil: true },
      prev_hash: chain[1]!.hash, // forger links it correctly off event[1]
    });
    forged.hash = await computeHash(forged, chain[1]!.hash);
    chain.splice(2, 0, forged); // splice forged event in at position 2
    const result = await verifyChain(chain);
    expect(result.valid).toBe(false);
    // forged event links fine off chain[1], but chain's original event[2] (now 3)
    // still carries the old prev_hash, so the break surfaces there
    expect(result.brokenAt).toBe(3);
  });

  it("reports only the FIRST break point", async () => {
    const chain = await buildChain(6);
    (chain[1]!.inputs as Record<string, unknown>).index = -1;
    (chain[4]!.outcome as Record<string, unknown>).ok = false;
    const result = await verifyChain(chain);
    expect(result.brokenAt).toBe(1);
  });
});

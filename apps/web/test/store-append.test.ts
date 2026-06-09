/**
 * Fallback-gating contract for SupabaseStore.appendBatch (Phase 0.5):
 *   - RPC present  -> atomic path used, no legacy insert.
 *   - RPC missing without WARG_ALLOW_NON_ATOMIC_APPEND -> throws the exact message.
 *   - RPC missing with the env var -> legacy insert plus an error-level log PER write.
 *
 * The Supabase client is stubbed; no network involved.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import type { SealedEvent } from "@accountability/core";
import { SupabaseStore, MISSING_APPEND_BATCH_MESSAGE } from "../lib/store";

const SEALED: SealedEvent = {
  id: "11111111-1111-4111-8111-111111111111",
  timestamp: "2026-06-10T00:00:00.000Z",
  agent_id: "test-agent",
  session_id: "sess-1",
  action_type: "tool_call",
  tool_name: "lookup",
  inputs: { q: "order o_1" },
  reasoning: null,
  authority: "account:default",
  outcome: { ok: true },
  status: "completed",
  metadata: { account_id: "default" },
  prev_hash: null,
  hash: "deadbeef",
};

const MISSING_FN_ERROR = {
  code: "PGRST202",
  message: "Could not find the function public.append_batch",
};

interface StubCalls {
  rpc: number;
  insert: number;
}

/** Build a store whose client either has the RPC or reports it missing. */
function stubbedStore(rpcAvailable: boolean): { store: SupabaseStore; calls: StubCalls } {
  const store = new SupabaseStore("http://localhost:54321", "test-service-key");
  const calls: StubCalls = { rpc: 0, insert: 0 };
  const client = {
    rpc: async () => {
      calls.rpc += 1;
      return rpcAvailable ? { data: true, error: null } : { data: null, error: MISSING_FN_ERROR };
    },
    from: () => ({
      insert: async () => {
        calls.insert += 1;
        return { error: null, count: 1 };
      },
    }),
  };
  // The client is private; tests swap in the stub directly.
  (store as unknown as { client: unknown }).client = client;
  return { store, calls };
}

describe("SupabaseStore.appendBatch fallback gating", () => {
  const ENV = "WARG_ALLOW_NON_ATOMIC_APPEND";
  let savedEnv: string | undefined;

  beforeEach(() => {
    savedEnv = process.env[ENV];
    delete process.env[ENV];
  });

  afterEach(() => {
    if (savedEnv === undefined) delete process.env[ENV];
    else process.env[ENV] = savedEnv;
    vi.restoreAllMocks();
  });

  it("uses the atomic RPC path when append_batch is present", async () => {
    const { store, calls } = stubbedStore(true);
    const res = await store.appendBatch("sess-1", null, [SEALED]);
    expect(res).toEqual({ status: "ok" });
    expect(calls.rpc).toBe(1);
    expect(calls.insert).toBe(0);
  });

  it("throws the exact error when the RPC is missing and the env var is unset", async () => {
    const { store, calls } = stubbedStore(false);
    await expect(store.appendBatch("sess-1", null, [SEALED])).rejects.toThrow(
      MISSING_APPEND_BATCH_MESSAGE,
    );
    expect(calls.insert).toBe(0);
  });

  it("falls back to the legacy insert with an error log on EVERY write when the env var is set", async () => {
    process.env[ENV] = "true";
    const { store, calls } = stubbedStore(false);
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const r1 = await store.appendBatch("sess-1", null, [SEALED]);
    const r2 = await store.appendBatch("sess-1", "deadbeef", [{ ...SEALED, id: "22222222-2222-4222-8222-222222222222", prev_hash: "deadbeef", hash: "cafebabe" }]);

    expect(r1).toEqual({ status: "ok" });
    expect(r2).toEqual({ status: "ok" });
    expect(calls.insert).toBe(2);
    // Loud on every fallback write, not once.
    expect(errSpy).toHaveBeenCalledTimes(2);
    expect(String(errSpy.mock.calls[0]?.[0])).toContain("NON-ATOMIC fallback write");
  });

  it("probeAtomicAppend reports ok / missing", async () => {
    expect(await stubbedStore(true).store.probeAtomicAppend()).toBe("ok");
    expect(await stubbedStore(false).store.probeAtomicAppend()).toBe("missing");
  });
});

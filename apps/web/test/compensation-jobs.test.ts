/**
 * SDK job-queue semantics on the LocalFileStore plus the end-to-end SDK
 * compensation flow through compensateEvent / completeSdkJob:
 *
 *   - idempotency: repeated undo of the same event -> exactly one job,
 *     exactly one execution, exactly one compensation event.
 *   - claim atomicity: two concurrent claims -> disjoint winners.
 *   - timeout: expired job -> hash-chained compensation_failed.
 *
 * Runs entirely against the dev file store in a temp directory; no network.
 */

import { describe, it, expect, beforeAll } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { AgentEvent, SealedEvent } from "@accountability/core";
import type { EventStore } from "../lib/store";

const ACCOUNT = "default";
const AGENT = "support-agent";

let store: EventStore;
let reversibility: typeof import("../lib/reversibility");
let runtimes: typeof import("../lib/executors/runtime-registry");

beforeAll(async () => {
  // Root the LocalFileStore in a throwaway directory and force the dev store.
  process.chdir(mkdtempSync(path.join(tmpdir(), "warg-jobs-")));
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.SUPABASE_ANON_KEY;
  store = (await import("../lib/store")).getStore();
  reversibility = await import("../lib/reversibility");
  runtimes = await import("../lib/executors/runtime-registry");
});

let seq = 0;
function seedEvent(actionType: string, inputs: Record<string, unknown>): SealedEvent {
  seq += 1;
  return {
    id: `evt-${seq}-${crypto.randomUUID()}`,
    timestamp: new Date(Date.now() - 60_000 + seq).toISOString(),
    agent_id: AGENT,
    session_id: `sess-${seq}`,
    action_type: actionType,
    tool_name: actionType,
    inputs,
    reasoning: null,
    authority: "account:default",
    outcome: { ok: true },
    status: "completed",
    metadata: { account_id: ACCOUNT },
    prev_hash: null,
    hash: `seed-hash-${seq}`,
  };
}

async function seed(actionType: string, inputs: Record<string, unknown>): Promise<SealedEvent> {
  const e = seedEvent(actionType, inputs);
  const res = await store.appendBatch(e.session_id, null, [e]);
  expect(res.status).toBe("ok");
  return e;
}

describe("job queue idempotency (store level)", () => {
  it("the same idempotency key never creates a second job", async () => {
    const original = await seed("issue_refund", { amount_usd: 20, order_id: "o_1" });
    const args = {
      accountId: ACCOUNT,
      agentId: AGENT,
      sessionId: original.session_id,
      originalEventId: original.id,
      descriptor: { action_type: "charge", inputs: { amount_usd: 20 } },
      idempotencyKey: `compensate:${original.id}`,
    };
    const first = await store.createCompensationJob(args);
    const second = await store.createCompensationJob(args);
    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(second.job.id).toBe(first.job.id);
  });

  it("a failed job is reopened as pending, never duplicated", async () => {
    const original = await seed("issue_refund", { amount_usd: 5 });
    const args = {
      accountId: ACCOUNT,
      agentId: AGENT,
      sessionId: original.session_id,
      originalEventId: original.id,
      descriptor: { action_type: "charge", inputs: {} },
      idempotencyKey: `compensate:${original.id}`,
    };
    const { job } = await store.createCompensationJob(args);
    await store.completeCompensationJob(job.id, "failed", { executed: false, error: "boom" });

    const retry = await store.createCompensationJob(args);
    expect(retry.job.id).toBe(job.id);
    expect(retry.job.status).toBe("pending");
  });
});

describe("claim atomicity", () => {
  it("two concurrent claims split the queue with no double-claim", async () => {
    const ids: string[] = [];
    for (let i = 0; i < 6; i++) {
      const original = await seed("issue_refund", { amount_usd: i + 1 });
      const { job } = await store.createCompensationJob({
        accountId: ACCOUNT,
        agentId: "claim-agent",
        sessionId: original.session_id,
        originalEventId: original.id,
        descriptor: { action_type: "charge", inputs: {} },
        idempotencyKey: `compensate:${original.id}`,
      });
      ids.push(job.id);
    }
    const [a, b] = await Promise.all([
      store.claimCompensationJobs(ACCOUNT, "claim-agent", 10),
      store.claimCompensationJobs(ACCOUNT, "claim-agent", 10),
    ]);
    const claimedA = a.map((j) => j.id).filter((id) => ids.includes(id));
    const claimedB = b.map((j) => j.id).filter((id) => ids.includes(id));
    const overlap = claimedA.filter((id) => claimedB.includes(id));
    expect(overlap).toEqual([]); // one winner per job
    expect(claimedA.length + claimedB.length).toBe(ids.length);
  });
});

describe("end-to-end SDK compensation", () => {
  it("repeated undo -> one job, one execution, mode executed on the compensation", async () => {
    const original = await seed("issue_refund", { amount_usd: 42, order_id: "o_42" });
    // A live runtime covers the inverse ("charge"), so dispatch picks the SDK.
    runtimes.touchRuntime(ACCOUNT, AGENT, ["charge"]);

    const first = await reversibility.compensateEvent(ACCOUNT, original.id);
    expect(first.status).toBe("waiting");
    expect(first.job_id).toBeTruthy();

    // Undo clicked again while the runtime is still working: same job, no dupe.
    const second = await reversibility.compensateEvent(ACCOUNT, original.id);
    expect(second.status).toBe("waiting");
    expect(second.job_id).toBe(first.job_id);

    // The runtime reports success exactly once.
    const settle = await reversibility.completeSdkJob(ACCOUNT, first.job_id!, {
      executed: true,
      outcome: { charge_id: "ch_real_1" },
    });
    expect(settle.status).toBe("executed");

    // A duplicate report is rejected: the unique settle is structural.
    const dupe = await reversibility.completeSdkJob(ACCOUNT, first.job_id!, {
      executed: true,
      outcome: { charge_id: "ch_real_2" },
    });
    expect(dupe.status).toBe("already_settled");

    // Exactly one compensation event, executed via the runtime.
    const comps = await store.eventsReversing(ACCOUNT, original.id);
    expect(comps.length).toBe(1);
    const comp = comps[0]! as AgentEvent;
    expect(comp.action_type).toBe("compensation");
    const execMeta = (comp.metadata as { execution?: { mode?: string; executor?: string } })
      .execution;
    expect(execMeta?.mode).toBe("executed");
    expect(execMeta?.executor).toBe("sdk");
    const outcome = comp.outcome as { executor_outcome?: { charge_id?: string } };
    expect(outcome.executor_outcome?.charge_id).toBe("ch_real_1");

    // And a third undo short-circuits on the recorded compensation.
    const third = await reversibility.compensateEvent(ACCOUNT, original.id);
    expect(third.status).toBe("already_compensated");
  });

  it("an expired job records a hash-chained compensation_failed and stops", async () => {
    const original = await seed("issue_refund", { amount_usd: 7, order_id: "o_7" });
    runtimes.touchRuntime(ACCOUNT, AGENT, ["charge"]);

    const res = await reversibility.compensateEvent(ACCOUNT, original.id);
    expect(res.status).toBe("waiting");

    // Negative ttl puts the cutoff in the future: everything pending/claimed
    // is overdue, including jobs created within the current millisecond.
    const swept = await reversibility.sweepExpiredSdkJobs(ACCOUNT, -50);
    expect(swept).toBeGreaterThanOrEqual(1);

    const job = await store.getCompensationJob(res.job_id!);
    expect(job?.status).toBe("expired");

    const comps = await store.eventsReversing(ACCOUNT, original.id);
    const failed = comps.find((e) => e.action_type === "compensation_failed");
    expect(failed).toBeTruthy();
    expect(failed!.status).toBe("failed");
    expect(String((failed!.outcome as { error?: string }).error)).toContain("timeout");
    // Hash-chained like any event.
    expect(failed!.hash).toBeTruthy();

    // A late report can no longer settle the job.
    const late = await reversibility.completeSdkJob(ACCOUNT, res.job_id!, { executed: true });
    expect(late.status).toBe("already_settled");
  });
});

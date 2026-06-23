# Build 014 — Reversible execution

Make "reverse" act on the real external system, with the customer's own credentials,
recorded as a governed event, and guaranteed to run at most once.

---

## 1. Summary

Before this build, warg could record, govern, and compute the inverse of any agent
action, but pressing "reverse" only wrote a record saying the reversal happened. It did
not act on the outside world. This build closes that gap: reversal now executes the
inverse through one of four arms (the customer's SDK runtime, a signed webhook, an MCP
inverse tool, or a native connector such as Stripe), records the result as a
hash-chained event linked to the original, and is structurally incapable of executing
the same compensation twice. The at-most-once guarantee lives in the database, not in
application discipline.

Touched: `packages/core/src/compensation.ts`, `apps/web/lib/compensation-dispatch.ts`,
`apps/web/lib/executors/registry.ts`, `apps/web/lib/reversibility.ts`, and
`supabase/migrations/20260620000000_compensation_jobs.sql`. Not touched: hashing,
canonicalization, the append path, the policy engine, and the events table shape.

---

## 2. Where it stands, and what we are after

warg now provides accountability for AI agents. Point an agent at it and every action the
agent takes is captured as tamper-evident evidence, governed before it runs, and provable
after the fact, over one verifiable chain, with no changes to the agent itself. That is the
spine of the product, and as of this build it holds up under audit: capture, governance,
and the ability to compute the inverse of anything we have seen are all in place and
tested.

The goal of this build is the last promise on that list that was still only half true:
**reversibility.** We could already say, correctly, what the inverse of an action *is*. We
could not yet make that inverse *happen* on the real external system. So the goal is to
turn reversal from a statement on the record into an executed effect on the outside world,
performed with the customer's own credentials, recorded as a governed event, and — this is
the part that carries the weight — guaranteed to run at most once across every concurrent
trigger and every mid-flight crash. Accountability that cannot safely act on what it
observes is only half of accountability.

The rest of this section audits exactly where the three working pillars stood, so the gap
is precise rather than rhetorical.

warg's value rests on three things being true of every action an agent takes:

- **Captured.** Each action is sealed into an append-only, hash-chained event
  (`prev_hash` → `hash`), tamper-evident by construction.
- **Governed.** A policy engine evaluates each action (and each proposed compensation)
  and decides allow / deny / hold before anything proceeds.
- **Invertible.** `deriveWorld` (`apps/web/lib/world-state.ts`) folds a session's events
  into a world-state projection, and `executeInverse` computes the correct inverse of a
  given action against that projection.

Those three were solid and tested. The reversal entry point, `compensateEvent` in
`apps/web/lib/reversibility.ts`, did the right governance work: it resolved the rule,
checked policy, derived the world, computed the inverse, and appended a `compensation`
event into the chain. The compensation event was real evidence — correctly linked to the
original via `metadata.reverses`, correctly hash-chained.

But the projection update was the *only* thing that happened. No call left warg. A refund
"reversed" in the console was still live on Stripe. The system's own record said the
action was undone while the external world still reflected it. For a product whose
promise is a trustworthy record, the most damaging possible state is a record that
confidently disagrees with reality. That was the state we shipped with, and it was the
single highest-leverage thing to fix.

---

## 3. Problem analysis

Splitting the work honestly: performing the inverse call is the easy half. Refunding a
charge or cancelling a subscription is a couple of lines against an API. The hard half is
the **exactly-once** property, because a single logical "undo this event" can be
triggered from many independent places, and several of them overlap in time:

1. An operator clicks "reverse" in the console.
2. They click again because the spinner looked stuck.
3. A retry worker re-drives a reversal that appeared to fail but actually succeeded.
4. The customer's SDK runtime claims the job, executes it, then crashes before reporting
   back — so from warg's side it looks unfinished.
5. A second runtime instance (horizontal scaling) polls the same queue concurrently.
6. A cone walk re-enters the same node while rolling back downstream effects.

Every one of these is a path to running the same refund twice. And "twice" is not a
rounding error: it is refunding a real customer real money a second time, the kind of
defect that lands in a postmortem. So the correctness bar is not "usually once," it is
"provably at most once under concurrency and crashes."

The tempting answer is "write a careful idempotent handler." We rejected that as the
*primary* mechanism. "The handler is idempotent" is a sentence in a design doc that
depends on the author, and every future editor, never getting it wrong. It does not
survive a new code path added a year later. We wanted a guarantee that holds even when
someone is careless.

---

## 4. Goals and non-goals

**Goals**

- Execute the inverse against the real system using the **customer's own credentials**.
- **At most once** per logical undo, under concurrent triggers and mid-flight crashes.
- Record every execution (and every failure) as a governed, hash-chained event linked to
  the original, with an honest label of how it was performed.
- Support multiple execution substrates without the reversal logic caring which ran.
- Never claim success that did not happen.

**Non-goals**

- No change to the trust core: hashing, canonicalization, the append path, the policy
  engine, the events schema. A capability that moves money must not widen the blast
  radius of the thing that makes the record trustworthy.
- No "best effort, fix later" duplicate handling. The guarantee is structural or it does
  not count.

---

## 5. Design reasoning

### 5.1 Put the guarantee in the database, not the code

The decision that shapes everything else: make a double execution **impossible to
represent**, rather than something code must remember to avoid.

Every undo has one natural identity — the event being reversed. We derive a deterministic
idempotency key, `compensate:<original_event_id>`, and put a **unique index** on it in the
`compensation_jobs` table
(`supabase/migrations/20260620000000_compensation_jobs.sql`). The first undo creates the
row; any second undo of the same event collides on that index and lands on the *same*
row. There is no "check then insert" race because the uniqueness is enforced by Postgres
at write time, not by a read in application code.

This converts a distributed-systems problem ("coordinate N triggers so only one acts")
into a local invariant ("this key is unique"), which is the kind of guarantee a database
is built to keep.

### 5.2 Claiming is a single atomic statement

Uniqueness stops duplicate *jobs*; we also need to stop duplicate *claims* of one job by
concurrent pollers. `claim_compensation_jobs()` is one SQL statement:

```sql
update public.compensation_jobs j
   set status = 'claimed', claimed_at = now()
 where j.id in (
   select id from public.compensation_jobs
    where account_id = p_account and agent_id = p_agent and status = 'pending'
    order by created_at limit p_limit
      for update skip locked
 )
returning j.*;
```

`FOR UPDATE SKIP LOCKED` means two pollers running this at the same instant select
disjoint rows: each locks the rows it is about to flip and skips rows the other already
locked. There is exactly one winner per job, with no application-level lock, no advisory
lock bookkeeping, and no lease timer to get wrong.

### 5.3 First match wins, mirroring the policy model

Execution reuses a mental model the product already has. Policy *rules* decide **if** a
compensation may run; *executors* decide **how**. The executor registry is ordered and
first-match-wins, exactly like rule evaluation, so there is never ambiguity about which
arm acted. The order (`apps/web/lib/executors/registry.ts`) is:

1. **SDK runtime** — a live poller the customer registered for this action type. Liveness
   is read from the durable `sdk_runtimes` table, not just in-memory, so it survives a
   server restart. This arm is asynchronous: dispatch enqueues a job instead of executing
   inline.
2. **Webhook** — the account's enabled compensation endpoint, HMAC-signed, idempotency
   key in the header.
3. **MCP** — when the rule declares an inverse tool on a registered, enabled MCP server,
   the compensation runs as a real tool call through warg's MCP forwarding path.
4. **Native connectors** — Stripe, GitHub, Shopify, Postgres, …, in registry order, each
   acting with the customer's own decrypted credentials, when those credentials exist and
   the connector supports the action type.

No match is not an error. It returns **recorded mode**: the projection is updated and the
event is labeled honestly as recorded-only, so the product never pretends an external
effect occurred when no arm could produce one.

### 5.4 One pure function feeds both the executor and the UI

`executionModeFor` is a pure lookup: given an account, an action type, and an optional
inverse tool, it returns which arm *would* run, with no execution and no decryption beyond
existence checks. The dispatcher uses it to choose an arm; the console's coverage panel
and the per-rule cone-preview labels are computed from the *same* function (and its batch
sibling `executionModesFor`). The labels therefore cannot drift from behavior — the thing
the UI shows is literally the thing the executor consults.

---

## 6. Implementation

End to end, a reversal now threads five layers in a fixed sequence: the rule resolver and
policy engine decide the inverse is allowed; `executionModeFor` resolves which arm *would*
act (a pure, side-effect-free lookup); the dispatcher either enqueues a job (SDK arm,
asynchronous) or runs a synchronous executor against a JSON-safe world-state snapshot; the
result collapses into one of four discriminated outcomes; and the reversal core projects
that outcome onto the chain as a hash-chained event whose `metadata.execution` is the
canonical record of how the effect was produced. The asynchronous and synchronous paths
converge on the same recording code, so the evidence shape is identical regardless of which
substrate moved the money. Idempotency is enforced at two independent layers — a unique key
at insert time and an atomic `SKIP LOCKED` claim at execution time — so neither a duplicate
intent nor a duplicate worker can produce a duplicate effect.

### 6.1 Data layer

`compensation_jobs` holds the SDK queue: `idempotency_key` (unique), a `status` enum
(`pending` → `claimed` → `executed` / `failed` / `expired`), the `compensation_descriptor`
JSON (`action_type`, `inputs`, the full `original` event, `cone_root`), and the `result`.
RLS is on; only the service role touches it. Two indexes: the unique idempotency index and
a claim index on `(account_id, agent_id, status, created_at)`.

### 6.2 Shared contract — `packages/core/src/compensation.ts`

Runtime-neutral types so the server registry, the SDK poller, and tests cannot disagree
about the contract: `CompensationContext` (original event, descriptor, idempotency key,
projection snapshot), `CompensationResult` (`executed`, `outcome`, optional `error`), the
ordered `ExecutorRegistry` (`register` / `match` / first-match-wins), and the
`CompensationPoller`.

The poller is the SDK side of the SDK arm. It is lazy (starts on first handler
registration), claims pending jobs for its agent, runs the registered handler, and posts
the result back. Three handler return shapes are normalized by `normalizeHandlerResult`: a
full `CompensationResult`, a bare object (treated as `executed: true`), or nothing
(treated as `executed: true` with empty outcome). A throw becomes
`{ executed: false, error }`, which warg turns into `compensation_failed`. Failures back
off exponentially with jitter (`scheduleBackoff`), a success resets the window, and errors
**never** propagate into the host agent — instrumentation must not be able to crash the
thing it instruments.

### 6.3 Dispatch — `apps/web/lib/compensation-dispatch.ts`

`dispatchCompensation` runs after policy allows the inverse and before the projection
update. It returns one of four outcomes, and the reversal logic branches only on these:

- `recorded` — no arm matched; projection-only, labeled honestly.
- `executed` — a synchronous arm (webhook / MCP / connector) changed the real system.
- `failed` — an arm matched but could not act; the caller records `compensation_failed`
  and stops the cone.
- `waiting` — the SDK arm matched; a job is enqueued (or already exists) and the cone
  waits for the runtime to report back.

The crash window is handled explicitly. If creating the job finds it already in status
`executed` (the runtime ran the inverse but the compensation record never landed because
something crashed in between), dispatch returns `executed` with the stored outcome so the
caller records the evidence **now without re-executing**. This is the one case where "it
already happened" must be believed rather than retried, and the unique key plus the stored
status is what lets us believe it safely.

Synchronous arms receive a JSON-safe `projection` snapshot (`present` + `ledger` from
`deriveWorld`) so an executor can make a final precondition check against warg's view of
the world. Secrets are decrypted transiently inside `buildAccountRegistry` and live only
inside the executor closures; they are never returned or logged.

### 6.4 Reversal wiring — `apps/web/lib/reversibility.ts`

`compensateEvent` now calls `dispatchCompensation` right after policy allows the inverse,
then branches:

- **waiting** → return `waiting` with the `job_id`; the cone pauses for the runtime.
- **failed** → append a hash-chained `compensation_failed` event, do **not** touch the
  projection, and stop the cone rather than marching downstream on a false premise.
- **executed / recorded** → set `metadata.execution` and apply the inverse to the derived
  world via `executeInverse`. A real precondition can still fail (you cannot delete a
  record that no longer exists); that failure is recorded and the rollback stops instead
  of being left half-done.

`metadata.execution` (`{ mode: "executed" | "recorded", executor, at }`) is the **single
source of truth** for the executed-vs-recorded UI; `outcome.applied` / `outcome.executed`
retain their projection meaning. The compensation event is appended through
`appendToSession`, an atomic append that reads `prev_hash` and seals the new event, so a
compensation cannot fork the session chain when other writes land concurrently.
`completeSdkJob` settles a claimed job exactly once and resumes the cone; a duplicate
report returns `already_settled`. `sweepExpiredSdkJobs` settles overdue jobs (past the
10-minute TTL) the same way, each as a hash-chained `compensation_failed` with reason
`timeout`.

### 6.5 Footprint

The trust core is untouched. The new failure type (`compensation_failed`) and the
`metadata.execution` block ride the existing event schema; the events table did not change
shape. A capability that moves money was added without widening the surface of the code
that makes the record trustworthy.

---

## 7. Edge cases and failure modes addressed

- **Double click / double trigger** → same idempotency key, same row, one job.
- **Two pollers, one job** → `FOR UPDATE SKIP LOCKED`, one winner.
- **Runtime crashes after executing, before reporting** → job is `executed`; re-dispatch
  records evidence without re-executing.
- **Runtime never reports** → TTL sweep settles to `compensation_failed (timeout)`; a late
  report is rejected (`already_settled`).
- **Executor matched but the call failed** → `compensation_failed`, projection untouched,
  cone stopped.
- **Executor declines with a reason** (e.g. a refund cannot itself be reversed) → falls
  back to recorded mode with the reason attached, never a false "executed."
- **No arm configured** → recorded mode, labeled, no silent pretending.
- **Missing / unreadable credentials** → that connector is skipped (recorded for its
  actions) rather than throwing.
- **Concurrent writes to the same session** → atomic append prevents a forked chain.

---

## 8. Tests

`apps/web/test/compensation-jobs.test.ts`, run against the dev file store in a temp
directory with no network, asserting the guarantees rather than the implementation:

- **Idempotency (store level):** the same idempotency key never creates a second job
  (`second.created === false`, same job id); a failed job is reopened as `pending`, never
  duplicated.
- **Claim atomicity:** six jobs, two concurrent `claimCompensationJobs` calls → disjoint
  claim sets, zero overlap, every job claimed exactly once.
- **End-to-end, repeated undo:** the same event reversed twice yields one job, then the
  runtime reports success once → status `executed`, a duplicate report → `already_settled`,
  exactly one `compensation` event with `metadata.execution.mode === "executed"` and
  `executor === "sdk"`, the real `charge_id` recorded; a third undo → `already_compensated`.
- **Timeout:** an expired job records a hash-chained `compensation_failed` whose
  `outcome.error` contains `timeout`, the job ends `expired`, and a late report can no
  longer settle it.

These are written as the argument for correctness: each one corresponds to a failure mode
from section 3, so a regression in the guarantee fails a named test rather than slipping
through.

---

## 9. Outcome and results

- Pressing "reverse" now changes the external system. Verified end to end through the
  support agent: it registers an SDK handler for the inverse of a refund, a console undo
  travels to its runtime and back, and the external effect happens — once.
- Double execution is structurally impossible on the SDK path (unique key + atomic claim)
  and deduped downstream on the synchronous paths (the same idempotency key is sent to the
  webhook and to Stripe as an `Idempotency-Key`).
- Every reversal is now a governed, hash-chained event carrying how it was performed
  (`executed` via a named executor, or `recorded`), so the record and the world agree, and
  the UI's coverage labels are computed from the same function the executor uses.
- Failures are honest and bounded: a failed or timed-out compensation is recorded as
  `compensation_failed` and stops the cone instead of leaving a half-applied rollback.
- The trust core did not move. The diff that introduced money-moving execution did not
  touch hashing, canonicalization, the append path, or the policy engine.

Net: "reversible" moved from a claim on the record to a button that acts on the real world
with a guarantee — backed by the database — that it acts at most once.

---

## 10. Deliberately deferred

- Connector breadth: more native executors behind the same `CompensationExecutor`
  interface (the registry already iterates `CONNECTORS`; adding one is additive).
- Operator-facing retry controls for `compensation_failed` events (today the path is
  reopen-as-pending plus the TTL sweep).
- Surfacing per-arm execution latency in the coverage panel alongside the mode label.

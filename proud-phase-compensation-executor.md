# Phase log: the compensation executor

Written in the moment, at the end of the build.

## What we set out to do

Up to today, warg could tell you exactly what an agent did and, for any action,
what its inverse would be. The map was real. The undo was not. Pressing "reverse"
recorded an intention; nothing on the other system actually moved. That gap is the
whole product. An accountability layer that can describe the undo but not perform
it is a very good audit log, and we are not building an audit log.

So this phase has one job: make reversal execute. When an action must be undone,
warg should run its declared inverse against the real system, with the customer's
own credentials, as a new governed event linked to the original. And it must do
this without ever being able to fire the same compensation twice.

## The hard part

The hard part was never the Stripe call. It was idempotency under a queue.

A compensation can be triggered, retried, polled by a runtime that crashed
mid-flight, and triggered again, all for the same original event. If any of those
paths can lead to two executions, we have built a machine that double-refunds
customers. "Be careful in the handler" is not an answer. We wanted double
execution to be structurally impossible, not merely unlikely.

The decision we are proud of: push the guarantee into the database, not the code.
The `compensation_jobs` table carries a UNIQUE index on the idempotency key, and
claiming is an atomic RPC (`claim_compensation_jobs`) that moves a job from
pending to claimed in one statement. Two workers racing for the same job cannot
both win. A retry cannot create a second job. The undo can be requested a hundred
times and the inverse runs once. The structure enforces it; the handler does not
have to be clever.

## Shape of the thing

We landed on four executors behind one registry, matched in a fixed order so the
result is never ambiguous:

1. SDK runtime, the customer's own process registers a handler and we hand it the
   job over a poll/claim/report loop.
2. Webhook, an HMAC-signed POST to a URL the account configured, with an
   idempotency key in the header and a small retry budget.
3. Stripe built-in, refunds, subscription cancels, and balance debits with an
   Idempotency-Key on every call.
4. (and an honest recorded fallback when nothing can actually act, so we never
   pretend.)

The registry is assembled per account and the mode lookup is pure: given a rule,
we can say in advance whether its inverse would execute or merely record, and
that is what drives the coverage panel and the mode labels in the console. The
labels cannot lie because they are derived from the same matching the executor
uses.

The core types (`CompensationExecutor`, `CompensationContext`,
`CompensationResult`) and the SDK poller live in `packages/core` so the SDK and
the server share one definition. The dispatch layer matches an executor, executes
or enqueues, and interprets the outcome as recorded, executed, failed, or
waiting. Reversal then inserts the compensation surgically, after the policy
allows it, records `metadata.execution` so the world can see how it happened, and
on failure writes `compensation_failed` and stops the cone instead of marching on.

## What we deliberately did not touch

This is the part that keeps the system trustworthy. Hashing and canonicalization,
the append path, the policy engine, the gateway forwarding, and the projection
internals are all untouched. The events table schema did not change. The new
`compensation_failed` action type and the `metadata.execution` block ride the
existing schema. `metadata.execution.mode` is the single source of truth for the
executed-versus-recorded label, so nothing downstream has to guess.

A phase that adds a dangerous capability should shrink its blast radius, not
spread. We added the ability to act on the outside world and changed none of the
guarantees that make the record believable.

## Proof it works

The tests are the argument:

- repeated undo of the same event results in exactly one execution
- concurrent claims of the same job: one winner, atomically
- a failed job reopens for retry without duplicating
- expiry settles to `compensation_failed` rather than hanging
- the webhook signature round-trips and a tampered body is rejected
- Stripe carries its idempotency header on every call, with an honest fallback

The end-to-end path is wired through the support agent: it registers an SDK
handler for the inverse of a refund and can stay alive long enough for a console
undo to travel out to the runtime and back. You press reverse in the console, and
something real happens on the other side, once.

## Why this one mattered

Before today, "reversible" was a promise. After today, it is a button that moves
money back. The line we crossed is the difference between a system that watches
agents and a system that can clean up after them. Everything else in the product
points at this, and now it holds.

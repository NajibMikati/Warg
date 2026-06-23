# Session: the undo that runs exactly once

A Cursor agent session, captured in the moment.

---

**Task given to me:**

> warg can already map any agent action to its inverse. But pressing "reverse"
> only records the intention. Nothing moves on the real system. Make reversal
> actually execute the inverse, with the customer's own credentials, as a new
> governed event linked to the original. Do not let it ever fire the same
> compensation twice.

---

## Reading the ground first

Before writing anything, I traced what "reverse" does today. The cone builder
(`deriveWorld` / `executeInverse` in the projection) already computes the inverse
of an event correctly. The reversibility path validates it against policy and
then writes a record. That is where the trail goes cold: it writes intent and
returns. The outside world never hears about it.

So the shape of the work is clear. I do not need to touch the map. I need to add
an act, slotted in after policy allows the inverse, that performs it for real and
writes back how it went. The smaller I keep the footprint, the more the existing
guarantees survive.

## The part that actually scared me

The integration call (refund a charge, cancel a subscription) is the easy half.
The dangerous half is everything around it.

A reversal can be triggered from the console, retried by a worker, polled by a
customer runtime that died halfway through claiming it, and then triggered again.
Every one of those is a path to running the same refund twice. And "twice" here
means double-refunding a real customer's real money. I sat with this for a while.
Comments like "the handler should be idempotent" are how you end up paged at 3am.

Then the realization that made the whole phase click:

**Do not defend against double execution in code. Make it unrepresentable in the
database.**

If the queue physically cannot hold two live jobs for the same logical undo, and
claiming a job is a single atomic transition, then there is no sequence of
retries, races, or crashes that produces two executions. The property stops being
something I have to remember and becomes something the schema enforces.

## What I built around that idea

I created a `compensation_jobs` table with a UNIQUE index on the idempotency key,
so a second insert for the same undo is rejected by the database, not by my code.
Claiming is an atomic RPC (`claim_compensation_jobs`) that flips pending to
claimed in one statement, so two workers racing for the same job cannot both win.
Failed jobs reopen for retry without spawning a duplicate. Expired jobs settle to
`compensation_failed` instead of hanging forever.

On top of that floor I put four executors behind one registry, matched in a fixed
order so the outcome is never ambiguous:

1. the customer's own SDK runtime (poll, claim, run their handler, report back)
2. a signed webhook (HMAC, idempotency key in the header, small retry budget)
3. the built-in Stripe connector (refund, cancel, debit, Idempotency-Key on every
   call)
4. an honest recorded fallback when nothing can truly act, so warg never pretends

The mode lookup is pure: given a rule, I can say in advance whether its inverse
would execute or merely record. That same function drives the coverage panel and
the mode labels in the console, which means the labels cannot lie. They are
computed from the exact matching the executor uses.

The core types and the SDK poller went into `packages/core` so the SDK and the
server share one definition instead of drifting. Reversal now inserts the
compensation surgically after the policy allow, records `metadata.execution` so
the world can see how the undo happened, and on failure writes
`compensation_failed` and stops the cone rather than marching on.

## What I refused to touch

This is the discipline I am most pleased with. Hashing, canonicalization, the
append path, the policy engine, the gateway forwarding, the projection internals,
all untouched. The events table schema did not change. The new
`compensation_failed` action type and the `metadata.execution` block ride the
existing schema. `metadata.execution.mode` is the single source of truth for the
executed-versus-recorded label.

I added the ability to act on the real world and changed none of the properties
that make the record believable. A phase that introduces a dangerous capability
should shrink its blast radius, not widen it.

## Proving it, not claiming it

I wrote the tests as the argument, and watched them go green:

- the same undo requested a hundred times runs the inverse once
- two workers claim the same job concurrently, exactly one wins
- a failed job reopens and retries without duplicating
- expiry settles to `compensation_failed` instead of hanging
- the webhook signature round-trips and a tampered body is rejected
- Stripe carries its idempotency header on every call, with an honest fallback

Then I wired the whole path end to end through the support agent: it registers an
SDK handler for the inverse of a refund and stays alive long enough for a console
undo to travel out to its runtime and back. I pressed reverse. Something real
happened on the other side. Once.

## Why I am proud of this one

When I started the session, "reversible" was a word in the marketing. When I
finished, it was a button that moves money back and a database that will not let
it move twice. That is the line between a system that watches agents and a system
that can clean up after them. The clever part was not the code. It was deciding
that the most important guarantee should not live in the code at all.

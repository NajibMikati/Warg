# Reversibility: making "reverse" actually act on the real system

## Where things stood

By this point warg already had the hard parts of reversibility in place. The
projection layer (`deriveWorld` / `executeInverse`) could take any recorded action
and compute its correct inverse, and it understood causality well enough to walk
the cone of downstream effects. The policy engine could decide whether a given
inverse was allowed. The append path, hashing, and verification were all solid and
trusted.

What it couldn't do was actually perform the undo. When you hit "reverse" in the
console, the system validated the inverse against policy and then wrote a record
saying the reversal was intended. That's where it stopped. Nothing went out to
Stripe or anywhere else. So a refund you "reversed" in our UI was still sitting
there in the real world. The model was right; the action was missing.

## What we wanted to change

Make reversal actually execute the inverse on the real system, using the customer's
own credentials, recorded as a new governed event linked to the original. The one
hard requirement: it must never run the same compensation twice. A double execution
here isn't a glitch, it's refunding a real customer's money a second time.

I also wanted to keep the footprint small. The existing guarantees are what make the
record trustworthy, so the goal was to add the ability to act without touching the
parts that already worked.

## How I changed it

The execution call itself is the easy half. The hard half is doing it exactly once
across every way a reversal can get triggered: a console click, a retry worker, a
customer runtime that claims a job and crashes mid-flight, a re-queue, a second
click. Every one of those is a path to running the refund twice.

The instinct is to write a careful idempotent handler. I decided that's the wrong
place for the guarantee, because it depends on me and everyone after me never making
a mistake. Instead I made the bad state impossible in the database: a
`compensation_jobs` table with a unique index on the idempotency key, so a duplicate
insert is rejected by Postgres, not by my code. Claiming a job is a single atomic
RPC (`claim_compensation_jobs`) that flips pending to claimed in one statement, so if
two workers race, exactly one wins. Failures reopen for retry without spawning a
twin, and timeouts settle to `compensation_failed` instead of hanging.

On top of that I added four ways to actually run the undo, tried in a fixed order so
it's never ambiguous which one fired:

1. the customer's own SDK runtime (polls, claims, runs their handler, reports back)
2. a signed webhook (HMAC, idempotency key in the header, small retry budget)
3. the built-in Stripe connector (refund / cancel / debit, Idempotency-Key on every call)
4. an honest "recorded only" fallback when nothing can truly act, so we never pretend

The function that picks the mode is pure: given a rule, I can say up front whether its
inverse will really execute or just get recorded. The console's coverage panel and the
mode labels are computed from that same function, so they can't drift from what the
executor actually does.

Shared types and the SDK poller went into `packages/core` so the SDK and server can't
disagree about the contract. Reversal now inserts the execution right after policy
allows it, stamps `metadata.execution` so the record shows how the undo happened, and
on failure writes `compensation_failed` and stops instead of marching down the cone.

I deliberately left the rest alone: hashing, canonicalization, the append path, the
policy engine, the gateway, and the projection internals are all untouched, and the
events table didn't change shape. The new failure type and execution metadata ride
the existing schema.

## Verifying it

I wrote the tests as the argument before trusting the code:

- the same undo fired a hundred times runs the inverse once
- two workers claim one job concurrently, exactly one wins
- a failed job retries without duplicating
- expiry lands on `compensation_failed` and doesn't hang
- the webhook signature round-trips, a tampered body is rejected
- Stripe sends its idempotency header on every call, with the honest fallback

Then I ran it end to end through the support agent: it registers an SDK handler for the
inverse of a refund and stays up long enough for a console undo to reach its runtime
and come back. I clicked reverse and something moved on the other side, once. That was
the line I wanted to cross, "reversible" going from a word on the site to a button that
moves money back and a database that won't let it move twice.

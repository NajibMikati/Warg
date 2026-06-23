# Making "reverse" actually reverse

Quick writeup of the reversibility work, while it's fresh.

## Where we started

We'd been telling people warg can undo what an agent did. That was half true. We
could already compute the inverse of any action correctly, the cone builder
(`deriveWorld` / `executeInverse`) was solid. But when you hit "reverse" in the
console, all that happened was we wrote down that you wanted to. We recorded the
intention and returned. Nothing actually moved on Stripe, or anywhere else.

So a refund you reversed in our UI was still sitting there in the real world. The
demo looked great and the thing didn't work. I wanted to close that gap.

## The actual hard part

Doing the integration call is easy. Refunding a charge, cancelling a sub, that's
a couple lines against an API. The scary part is doing it exactly once.

Think about all the ways a single reversal can get triggered: someone clicks it
in the console, a retry worker picks it up, a customer's SDK runtime claims it and
then crashes mid-flight, a health check re-queues it, someone clicks again because
the spinner looked stuck. Every one of those is a path to running the same refund
twice. And twice isn't a rounding error here, it's refunding a real customer real
money a second time. That's the kind of bug that ends up in a postmortem with your
name on it.

I went in assuming I'd write a careful idempotent handler. I sat with it for a bit
and realized that's exactly the wrong instinct. "The handler should be idempotent"
is a sentence in a design doc, not a guarantee. It relies on me, and every future
person, never getting it wrong.

So I flipped it: don't try to be careful in code, make the bad state impossible in
the database. If the queue physically can't hold two live jobs for the same logical
undo, and claiming one is a single atomic flip, then no amount of retries or races
or crashes can produce a double execution. It stops being something anyone has to
remember.

## What I built

A `compensation_jobs` table with a unique index on the idempotency key. A second
insert for the same undo just bounces off the database. Claiming is one atomic RPC
(`claim_compensation_jobs`) that moves a job from pending to claimed in a single
statement, so if two workers grab for the same job, exactly one wins and the other
gets nothing. Failures reopen for retry without spawning a twin. Anything that
times out settles to `compensation_failed` instead of hanging around forever.

On top of that I put four ways to actually execute the undo, tried in a fixed order
so there's never ambiguity about which one ran:

1. the customer's own SDK runtime (it polls, claims, runs their handler, reports back)
2. a signed webhook (HMAC, idempotency key in the header, small retry budget)
3. our built-in Stripe connector (refund / cancel / debit, with an Idempotency-Key
   on every call)
4. an honest "recorded only" fallback for when nothing can truly act, so we never
   pretend something happened that didn't

One detail I like: the function that decides which mode applies is pure. Given a
rule, I can tell you up front whether its inverse will really execute or just get
recorded. The console's coverage panel and the mode labels are computed from that
same function, so the labels can't drift from reality, they're literally the thing
the executor uses.

Shared types and the SDK poller live in `packages/core` so the SDK and server can't
disagree about the contract. Reversal now drops the execution in right after policy
allows it, stamps `metadata.execution` so you can see how the undo happened, and on
failure writes `compensation_failed` and stops instead of marching down the cone.

## What I didn't touch

I'm honestly more proud of this part than the feature. The hashing,
canonicalization, the append path, the policy engine, the gateway, the projection,
all untouched. The events table didn't change shape. The new failure type and the
execution metadata ride the schema we already had. I added a genuinely dangerous
capability (it moves money) without widening the blast radius of anything that
makes our record trustworthy.

## How I know it works

I wrote the tests as the argument before I trusted the code:

- fire the same undo a hundred times, the inverse runs once
- two workers claim one job at the same time, one wins
- a failed job retries without duplicating
- expiry lands on `compensation_failed`, doesn't hang
- the webhook signature round-trips, a tampered body is rejected
- Stripe sends its idempotency header on every call, with the honest fallback

Then I ran the whole thing end to end through our support agent: it registers an SDK
handler for the inverse of a refund and stays up long enough for a console undo to
travel out to its runtime and back. I clicked reverse. Something moved on the other
side. Once.

That's the part that mattered to me. "Reversible" went from a word on the site to a
button that moves money back and a database that won't let it move twice.

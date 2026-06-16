# warg — the accountability layer for AI agents

warg is one verifiable plane that sits between your AI agents and the world.
It **records** every action as tamper-evident evidence, **intercepts** the ones
that break your rules before they run, **routes** the risky ones to a human,
**reverses** the ones that should not have happened, and **proves** the whole
history to an auditor who does not have to trust warg.

One canonical event schema. One per-session hash chain. One policy engine. One
approvals queue. One reversibility model. One console. Agents connect through
three doors; warg acts on the world through executors; everything it does is
recorded as evidence on the same chain.

```
  Your agents (OpenAI · Anthropic · LangChain/Graph · Vercel AI · MCP · custom)
        │                       │                        │
   ┌────▼─────┐          ┌──────▼──────┐          ┌──────▼──────┐
   │ GATEWAY  │          │  MCP PROXY  │          │     SDK     │   ← three doors
   │ gate the │          │  gate the   │          │  gate your  │
   │  model   │          │   action    │          │    code     │
   └────┬─────┘          └──────┬──────┘          └──────┬──────┘
        └───────────────────────┼────────────────────────┘
                                ▼
        RECORD → INTERCEPT (policy) → GOVERN (approvals) ──► forward / block / hold
                                │
                                ▼
              one hash-chained, account-scoped evidence ledger
                                │
            ┌───────────────────┼────────────────────┐
            ▼                   ▼                     ▼
        REVERSE             PROVE                  CONSOLE
   (causal-cone undo,   (Ed25519 receipts,    (live feed, integrity
    executor layer)      Merkle checkpoints,   badges, approvals,
                         export bundle)         reversibility, costs)
```

> Voice note: warg is monochrome, status-first, and honest. The UI and docs
> never imply an external system changed when it did not; "executed" vs
> "recorded only" is always visible.

---

## The plane in five verbs

| Verb | What it does | Where |
| --- | --- | --- |
| **Record** | Every action becomes a canonical, hash-chained event: what the agent did, its reasoning, the authority it acted under, the inputs, and the outcome. Sensitive values (cards, SSNs, secrets, custom rules) are redacted *before* hashing, so only the redacted form is ever stored; forwarded traffic is never altered. | `packages/core` integrity chain + redaction; `/api/events` |
| **Intercept** | A first-match policy engine evaluates each action *before* it runs and can block it or hold it for approval. Rules can match a numeric input, the action's reversibility class (e.g. require approval for anything irreversible), or its **intent drift** from the session goal (an optional, off-by-default LLM judge that scores how far an action strays from what the run set out to do). Fails open by default; a rule (`on_error`) or an agent (failure mode) can opt into fail-closed. | `lib/gateway`, MCP proxy, `lib/governance`, `lib/intent-drift` |
| **Govern** | Held actions land in an approvals queue. Decide in the console or from Slack with one click — same decision event, same evidence. | `/api/approvals`, `/api/slack/interactions` |
| **Reverse** | Undo an action along its causal cone. The inverse runs through the first matching executor (SDK handler → webhook → MCP tool → Stripe), or is recorded-only and labeled as such. | `lib/reversibility`, `lib/executors` |
| **Prove** | Sign decisions and compensations with an Ed25519 receipt, anchor the whole account with periodic Merkle checkpoints, and export a bundle anyone can verify offline. | `lib/signing`, `lib/checkpoint`, `/api/export` |

---

## Three doors, one chain

All three doors emit the **same** event schema into the **same** hash chain, so
you can mix them freely.

- **Gateway** — a transparent LLM proxy. Swap your agent's base URL to warg and
  it captures completions, intended tool calls, reasoning, and token cost with
  zero code changes. Policies run before the call is forwarded to the provider.
- **MCP proxy** — put warg in front of any MCP server (`/api/mcp/<slug>`, or the
  `npx warg-mcp` stdio wrapper for local servers). Every `tools/call` is
  policy-checked at the moment of execution, recorded, and reversible.
- **SDK** (`@accountability/core`) — in-process capture of custom code (DB
  writes, shell, bespoke tools) via `track(agent, options)` and `t.wrap(fn)`.
  The SDK is also the runtime hook that executes compensations and resumes
  approvals.

---

## Repository layout

```
packages/core/        @accountability/core — the framework-neutral capture core
  src/schema.ts          the one universal event schema (zod) + HASHABLE_EVENT_KEYS
  src/integrity.ts       canonicalize, computeHash, verifyChain (tamper-evident chain)
  src/policy.ts          the first-match policy engine
  src/recorder.ts        builds + seals + chains events
  src/transport.ts       fail-safe, async, retry-with-backoff delivery
  src/compensation.ts    compensation types + the SDK poller (executes inverses)
  src/approval.ts        waitForDecision / awaitApproval bridges
  src/adapters/          OpenAI · Anthropic · LangChain/Graph · Vercel AI · generic
  src/track.ts           track(agent, options) — the single entry point

packages/mcp-proxy/   @accountability/mcp — `npx warg-mcp` stdio wrapper for local MCP servers

apps/web/             the console + every API route (Next.js)
  app/api/              events, gateway, mcp, approvals, slack, compensations,
                        connectors, checkpoints, export, integrity, verify, health
  app/console/          the dense, status-first dashboard
  lib/                  gateway, governance, reversibility, executors, signing,
                        checkpoint, merkle, export-bundle, store, crypto, …
  pages/docs/           the product documentation (Nextra)

supabase/             schema.sql (idempotent full state) + migrations/*
examples/             runnable OpenAI + LangChain demos and a tamper script
docs/internal/        ARCHITECTURE.md (north star) + DESIGN.md (binding UI spec)
```

---

## Quick start

```bash
pnpm install
pnpm build            # builds @accountability/core (the web app + demos consume it)
pnpm test             # core integrity unit tests + the web suite

# Terminal 1 — console + API. No Supabase required: it falls back to a local
# file store so the whole loop runs out of the box.
pnpm web              # http://localhost:3000/console

# Terminal 2 — run a demo; the console fills in live with Verified ✓ badges
pnpm demo:openai
pnpm demo:langchain
```

For production storage, apply `supabase/schema.sql` (idempotent — safe to paste
into the SQL editor and re-run) and set `SUPABASE_URL` +
`SUPABASE_SERVICE_ROLE_KEY`. See `.env.example` for the full set, including
`APP_ENCRYPTION_KEY` (encrypts provider keys and connector secrets at rest) and
`WARG_SIGNING_KEY` (the deployment signing seed).

---

## The universal event schema (the contract)

Every adapter, every door, the API, and the UI speak exactly this shape:

```ts
{
  id, timestamp, agent_id, session_id,
  action_type, tool_name, inputs,
  reasoning, authority, outcome,
  status,                       // completed | failed | pending | blocked
  metadata,                     // free-form, per-integration (receipts, grants, …)
  prev_hash, hash               // the tamper-evident chain
}
```

New capabilities ride `metadata` and new `action_type` values — never new
top-level fields. `HASHABLE_EVENT_KEYS` and the canonicalization are **frozen**,
so the same logical event hashes identically in TypeScript today and in a future
Python SDK.

---

## Integrity — provably correct, never trusted

Events form a per-session hash chain:

```
e0.hash = SHA-256( canonical(e0) , prev = null   )
e1.hash = SHA-256( canonical(e1) , prev = e0.hash )
e2.hash = SHA-256( canonical(e2) , prev = e1.hash )
```

`verifyChain(events)` recomputes the entire chain and reports per-event validity
and the **first** break point. Because each hash binds the event's content *and*
its predecessor's hash, tampering with any field — or reordering, inserting, or
deleting events — is detectable. Appends are atomic per session
(`append_batch`), so concurrent writers can never fork a chain. The console's
integrity badges come from `/api/verify`, recomputed, never read from a stored
flag.

```bash
# With the local file store, run a demo then tamper with one event:
pnpm --filter @accountability/examples exec tsx tamper.ts <session_id>
# Refresh the console: that event flips to Tampered ✗ and everything after it
# shows the broken chain — exactly as verifyChain reports.
```

---

## Intercept & govern

- **Policies** are first-match-wins by ascending priority, evaluated
  synchronously before an action is forwarded. Outcomes: `block`,
  `require_approval`, `alert`, `log`, `allow`. Authored in the console (rule
  builder + Governance Canvas) and compiled into the one policy engine the
  gateway, MCP door, and SDK all use.
- **Trust tiers** grade each agent's autonomy from its own verified history and
  apply a baseline (most restrictive wins against explicit rules).
- **Approvals** hold an action as a `pending` event and surface it in
  Observe → Approvals. Approve or deny in the console, or from **Slack** with one
  click — both route through one shared decision writer, so the decision event,
  the approver identity, and the evidence are identical regardless of surface.
- **Approve-then-retry grants** — approval never re-executes an action (warg
  does not own your agent). It arms a one-shot grant fingerprinted to the exact
  call (tool + arguments + agent); the agent's next identical retry, through any
  door, consumes it atomically and executes exactly once.

---

## Reverse — undo that acts on real systems

Undo computes the **causal cone** of an action and reverses it in order, stopping
at any pivot (point of no return). Each inverse runs through the first matching
executor:

1. **SDK-registered handler** — your `registerCompensation` runs in your runtime.
2. **Compensation webhook** — an HMAC-SHA256 signed POST to your endpoint.
3. **MCP inverse tool** — the inverse executes as a tool call through a
   registered MCP server.
4. **Built-in connector** — Stripe first (refund, cancel, debit).

No match → warg records the undo against its derived world-state projection only,
labeled honestly as "recorded only". Every compensation is itself a hash-chained,
policy-checked event linked to the original via `reverses` / `reversed_by`.

---

## Prove — the Article 12 evidence pack

One click produces a bundle a regulator or auditor can verify **without trusting
warg**:

- **Ed25519 receipts** — every approval decision and compensation carries
  `metadata.receipt = { key_id, sig }`, signed over the canonical payload. The
  receipt rides inside `metadata`, so the event hash covers it too.
- **Checkpoints** — every 6 hours (and on demand) warg signs a Merkle root over
  every session's chain head. Point `WARG_ANCHOR_URL` at any external
  append-only location to make the anchor independent; without one, a checkpoint
  proves internal consistency, not independence (and says so).
- **The export bundle** (`POST /api/export`) — a zip with `events.jsonl` (full
  sessions, chain order), recomputed `verification.json`, decision and reversal
  logs, the policy snapshot, in-range checkpoints, a printable `report.html`, a
  signed `manifest.json`, and **`verify.mjs`**: a zero-dependency Node script
  that re-checks every file hash, verifies the manifest signature against an
  embedded public key, and recomputes every chain — naming the exact event if
  one was tampered with.

```bash
unzip warg-evidence-*.zip -d evidence && cd evidence && node verify.mjs
# RESULT: VERIFIED — file hashes, manifest signature, and hash chains all check out.
```

The deployment's public key is served at `/api/integrity/public-key` and shown
on **Recover → Integrity** (`/console/integrity`) for out-of-band comparison,
alongside the checkpoint history and the **Export evidence** entry point. See
`/docs/evidence-export`.

---

## Adapters — adding a framework is ~50 lines

An adapter only **intercepts** a framework's actions and **translates** them into
universal events via the recorder. It never hashes, chains, validates, or
transports — those are shared.

```ts
interface AgentAdapter<Target, Instrumented> {
  name: string;
  detect(target: unknown): boolean;                              // auto-selection
  instrument(target: Target, recorder: Recorder): Instrumented;  // wrap + record
}
```

Built-in: **OpenAI**, **Anthropic**, **LangChain / LangGraph**, **Vercel AI
SDK**, and a **generic** fallback (`record()` + `wrap(fn)`) so any custom agent
can be instrumented without a dedicated adapter.

---

## Why capture never breaks your agent

The transport enqueues synchronously and returns immediately, flushes in the
background, swallows network errors, queues locally, and retries with exponential
backoff. The recorder, adapters, Slack notifications, and signing are all
fail-safe: a recording, notify, or signature error can never throw into your
agent's execution path, and never delays a response.

---

## Build & test

```bash
pnpm build                         # build @accountability/core (+ workspace packages)
pnpm test                          # core unit tests + the full web suite
pnpm --filter web build            # production Next.js build (typechecks everything)
```

The web suite covers verdict mapping, the grant lifecycle, MCP session mapping,
the executor layer, Slack approvals (signature, idempotency, fire-and-forget),
and the evidence pack (receipts, deterministic checkpoints, manifest signing, and
`verify.mjs` run end-to-end as a child process).

---

## Documentation

Run `pnpm web` and open `/docs`, or read the source under `apps/web/pages/docs/`:
Quickstart, Gateway, MCP proxy, SDK, Authentication, How warg works,
Reversibility, Policies, Trust tiers, Approvals, Evidence export, and the API
reference. `docs/internal/ARCHITECTURE.md` is the north star; `DESIGN.md` is the
binding UI spec.

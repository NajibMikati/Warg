# warg — the accountability layer for AI agents

warg is one verifiable plane that sits between your AI agents and the world.
It **records** every action as tamper-evident evidence, **intercepts** the ones
that break your rules before they run, **routes** the risky ones to a human,
**reverses** the ones that should not have happened, and **proves** the whole
history to an auditor who does not have to trust warg.

One canonical event schema. One per-session hash chain. One policy engine. One
approvals queue. One reversibility model. One console, organized into **four
areas — Monitor, Governance, Reversibility, and Integrity**. Agents connect
through three doors; warg acts on the world through executors; everything it does
is recorded as evidence on the same chain.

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
   (causal-cone undo,   (Ed25519 receipts,    (the four areas:
    executor layer)      Merkle checkpoints,   Monitor · Governance
                         export bundle)        · Reversibility · Integrity)
```

> Voice note: warg is monochrome, status-first, and honest. The UI and docs
> never imply an external system changed when it did not; "executed" vs
> "recorded only" is always visible.

---

## The product in four pillars

The console — and the way to reason about warg — is **four areas**. Each owns one
stage of an action's life and is a top-level place in the UI:

| Pillar | What it is | Built from |
| --- | --- | --- |
| **Monitor** (`/console/monitor`) | The live, tamper-evident feed of every action, plus **runs** (each agent execution as a queryable, linkable entity derived from the chain — `/api/runs`), **agents**, **costs**, and the approvals queue. Sensitive values (cards, SSNs, secrets, custom patterns) are redacted *before* hashing, so only the redacted form is ever stored; forwarded traffic is never altered. | `packages/core` integrity chain + redaction · `lib/run` · `/api/events` · `/api/runs` |
| **Governance** (`/console/governance`) | The guardrails that judge actions *before* they run: a first-match policy engine (match a numeric input, the action's reversibility class, or its optional **intent drift** from the session goal), trust tiers, and the rule-activity log. Held actions land in the approvals queue; decide in the console or from Slack. Fails open by default; a rule (`on_error`) or an agent (failure mode) can opt into fail-closed. | `lib/gateway`, MCP proxy · `lib/governance` · `lib/intent-drift` · `/api/approvals` |
| **Reversibility** (`/console/reversibility`) | Undo that acts on real systems. Every action is classified (idempotent / reversible / compensable / pivot / irreversible); undo runs the inverse along its causal cone through the first matching executor (SDK handler → webhook → MCP tool → Stripe), or is recorded-only and labeled as such. | `lib/reversibility` · `lib/executors` |
| **Integrity** (`/console/integrity`) | Proof nothing was altered. An Ed25519 receipt on every decision and compensation, periodic Merkle checkpoints, and the one-click evidence pack anyone can verify offline. | `lib/signing` · `lib/checkpoint` · `/api/export` |

Under the hood a single action flows **record → intercept → hold for approval →
reverse if needed → prove**. The four pillars are simply where you see and
control each part of that flow.

Each pillar also has a **product tour** on the marketing site (`/product/monitor`,
`/product/governance`, `/product/reversibility`, `/product/integrity`): a
sub-feature walkthrough built from real console components, with Screen.studio
slots reserved for the one or two mechanism moments per page where motion is the
point (the feed streaming, a rule firing, an undo executing, the chain breaking).

---

## Settings — workspace configuration

Settings is organized by direction so inbound and outbound never read as the
same thing:

| Setting | Route | What it is |
| --- | --- | --- |
| **Connect agents** | `/console/settings/connect` | Inbound activation. A focused, live three-step flow (Gateway · MCP · SDK): choose provider + client, add keys, send the first request while warg polls for the first governed event. References your workspace key; **API keys** is the source of truth for create/rotate/revoke. |
| **Outbound connectors** | `/console/settings/connectors` | Outbound executors. How warg acts on the world when you undo (Stripe, GitHub, Shopify, Postgres, Slack, SDK handler, webhook) and where it asks humans to approve. One-click OAuth via Composio where configured; API-key paste as fallback. |
| **API keys** | `/console/settings/keys` | Workspace keys (`warg_sk_…`). Create, roll, revoke. Shown once at creation; stored hashed server-side. |
| **Security** | `/console/settings/security` | Redaction patterns, checkpoint controls, access posture. |
| **Integrity** | `/console/integrity` | Signing key, checkpoint history, export evidence (promoted out of Settings). |

The settings toolbar shows the **current section name** on scroll (e.g. "Connect
agents", "Outbound connectors"), not a generic "Settings" label.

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
  lib/                  gateway, governance, reversibility, executors, connectors,
                        signing, checkpoint, merkle, export-bundle, store, crypto, …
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
`APP_ENCRYPTION_KEY` (encrypts provider keys and connector secrets at rest),
`WARG_SIGNING_KEY` (the deployment signing seed), and the optional Composio vars
(`COMPOSIO_API_KEY`, `COMPOSIO_GITHUB_AUTH_CONFIG_ID`, `COMPOSIO_SHOPIFY_AUTH_CONFIG_ID`)
that enable one-click OAuth connect for GitHub and Shopify.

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

## The hash chain — provably correct, never trusted

This is the mechanism under **Monitor**'s integrity badges and **Integrity**'s
checkpoints. Events form a per-session hash chain:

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

## Governance — judge actions before they run

- **Policies** are first-match-wins by ascending priority, evaluated
  synchronously before an action is forwarded. Outcomes: `block`,
  `require_approval`, `alert`, `log`, `allow`. Authored in the console (rule
  builder + Governance Canvas) and compiled into the one policy engine the
  gateway, MCP door, and SDK all use.
- **Trust tiers** grade each agent's autonomy from its own verified history and
  apply a baseline (most restrictive wins against explicit rules).
- **Approvals** hold an action as a `pending` event and surface it in
  Monitor → Approvals. Approve or deny in the console, or from **Slack** with one
  click — both route through one shared decision writer, so the decision event,
  the approver identity, and the evidence are identical regardless of surface.
- **Approve-then-retry grants** — approval never re-executes an action (warg
  does not own your agent). It arms a one-shot grant fingerprinted to the exact
  call (tool + arguments + agent); the agent's next identical retry, through any
  door, consumes it atomically and executes exactly once.

---

## Reversibility — undo that acts on real systems

Undo computes the **causal cone** of an action and reverses it in order, stopping
at any pivot (point of no return). Each inverse runs through the first matching
executor:

1. **SDK-registered handler** — your `registerCompensation` runs in your runtime.
2. **Compensation webhook** — an HMAC-SHA256 signed POST to your endpoint.
3. **MCP inverse tool** — the inverse executes as a tool call through a
   registered MCP server.
4. **Native connector** — resolved through the connector registry (Stripe,
   GitHub, Shopify, Postgres, …), each acting with the **customer's own**
   credentials, never warg's.

No match → warg records the undo against its derived world-state projection only,
labeled honestly as "recorded only". Every compensation is itself a hash-chained,
policy-checked event linked to the original via `reverses` / `reversed_by`.

### The connector platform

A connector is one declarative descriptor of an external system: what it
**captures**, where it **routes approvals**, and crucially what it can
**reverse**. The executor resolves an inverse through the connector registry
(`lib/connectors/`) instead of a hardcoded per-service switch, so adding a system
is a descriptor plus one registry line.

- **Native connectors** ship clean, tested inverses: **Stripe** (refund, cancel,
  balance debit), **GitHub** (close a PR/issue it opened, delete a ref it
  created), **Shopify** (refund an order, restock inventory), and **Postgres** —
  the careful one, which restores a row inside a transaction from captured prior
  state and **refuses to act** when no prior state was captured rather than guess.
- **MCP is the universal connector.** Anything without a native connector is
  still captured and governed through the MCP proxy, so breadth is never a wall.
- The console catalog shows real breadth honestly: each card's capability labels
  are derived from its descriptor, and a roadmap card says "Coming soon" — it
  never pretends to execute. Google connectors are deferred (OAuth verification).
- Credentials are always the customer's own, read from their per-account config;
  a dev/test sandbox is wired via each connector's `apiBaseEnv`.
- **One-click connect.** OAuth-capable connectors (GitHub, Shopify) show a single
  **Connect** button that redirects straight to the provider's consent screen via
  [Composio](https://composio.dev), the agent-native unified OAuth layer. Composio
  holds and refreshes the customer's token scoped per warg account; on return the
  granted token is mapped onto the same `credentialKeys` a pasted key fills and
  encrypted with the same key — the execute path cannot tell the difference. If
  Composio is unconfigured, oauth2 connectors fall back to the API-key paste path.
  Authentication is *how*; the descriptor is *what*.

---

## Integrity — the Article 12 evidence pack

The **Integrity** pillar turns the chain into portable proof. One click produces
a bundle a regulator or auditor can verify **without trusting warg**:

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
on **Integrity** (`/console/integrity`) for out-of-band comparison, alongside the
checkpoint history and the canonical **Export evidence** entry point. See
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
Reversibility, Connectors, Policies, Trust tiers, Approvals, Evidence export,
and the API reference. The marketing site also ships product tours at
`/product/monitor`, `/product/governance`, `/product/reversibility`, and
`/product/integrity`. `docs/internal/ARCHITECTURE.md` is the north star;
`DESIGN.md` is the binding UI spec.

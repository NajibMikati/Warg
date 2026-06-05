# Ledger — the accountability layer for AI agents

Infrastructure that captures **every action an autonomous agent takes** as
**tamper-evident, verifiable evidence**: what it did, its reasoning, the
authority it acted under, the data it touched, and the outcome.

This is v0, architected for **broad, multi-framework compatibility** from the
foundation. Every layer is decoupled so it can evolve independently.

```
┌──────────────────────────────────────────────────────────────────────────┐
│  Your agent (OpenAI · Anthropic · LangChain · Vercel AI · custom)         │
│                            │ track(agent, options)                        │
│                            ▼                                              │
│  ADAPTER  ──►  RECORDER  ──►  INTEGRITY (hash chain)  ──►  TRANSPORT      │
│  (per framework)   (universal event)    (tamper-evident)   (fail-safe)    │
│                                                              │ async POST  │
└──────────────────────────────────────────────────────────────┼───────────┘
                                                                 ▼
                          INGESTION API ──► STORAGE (Supabase / dev file)
                                                                 │
                                                                 ▼
                                                          THE CONSOLE
                                              (live feed + integrity badges)
```

## Layout

| Path | What |
| --- | --- |
| `packages/core/src/schema.ts` | The **one** universal, language-neutral event schema (zod). |
| `packages/core/src/integrity.ts` | Tamper-evident hash chain: `computeHash`, `verifyChain`. |
| `packages/core/test/integrity.test.ts` | Unit tests proving any tampered field breaks the chain. |
| `packages/core/src/transport.ts` | Fail-safe, async, retry-with-backoff delivery. |
| `packages/core/src/recorder.ts` | Builds + seals + chains events, hands them to transport. |
| `packages/core/src/adapters/` | `AgentAdapter` interface + concrete adapters. |
| `packages/core/src/track.ts` | `track(agent, options)` — the single entry point. |
| `apps/web/app/api/events/route.ts` | Ingestion API (validate → verify → store; filter/paginate). |
| `apps/web/app/console/` | The dark, premium console UI. |
| `supabase/schema.sql` | `events` table + indexes. |
| `examples/` | Runnable demos for the OpenAI and LangChain adapters. |

## Quick start

```bash
pnpm install
pnpm build            # builds @accountability/core (the web app + demos consume it)
pnpm test             # runs the integrity unit tests

# Terminal 1 — the console + API (no Supabase needed; falls back to a local file store)
pnpm web              # http://localhost:3000/console

# Terminal 2 — run either demo; the console fills in live with Verified ✓ badges
pnpm demo:openai
pnpm demo:langchain
```

To use Supabase instead of the dev file store, run `supabase/schema.sql` and set
`SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` (see `.env.example`).

## The universal event schema (the contract)

Every adapter, the API, and the UI speak exactly this shape:

```ts
{
  id, timestamp, agent_id, session_id,
  action_type, tool_name, inputs,
  reasoning, authority, outcome, status,    // status: completed | failed | pending
  metadata,                                  // free-form, per-integration
  prev_hash, hash                            // the tamper-evident chain
}
```

Per-integration specifics ALWAYS go in `metadata` — never as new top-level
fields. That keeps the schema stable and language-neutral (a Python SDK emits
byte-identical JSON).

## The adapter interface (adding a framework is ~50 lines)

An adapter's only job is to **intercept** a framework's actions and **translate**
them into universal events via the recorder. It never hashes, chains, validates,
or transports — those are shared.

```ts
interface AgentAdapter<Target, Instrumented> {
  name: string;
  detect(target: unknown): boolean;                       // auto-selection
  instrument(target: Target, recorder: Recorder): Instrumented; // wrap + record
}
```

To add `myframework`:

1. Create `packages/core/src/adapters/myframework.ts` exporting an `AgentAdapter`.
2. `detect()` — cheap structural check returning true for that framework's object.
3. `instrument()` — wrap the target so each action calls `recorder.record({...})`.
   Reuse `instrumentTool(...)` from `adapters/base.ts` for the common "wrap a
   tool function" case (records inputs, outcome, status, and is fail-safe).
4. Register it in `adapters/index.ts` **above** `genericAdapter`.

Nothing downstream changes. The generic adapter (`record()` + `wrap(fn)`) means
ANY custom agent can be instrumented even without a dedicated adapter.

Built-in adapters: **OpenAI**, **Anthropic**, **LangChain / LangGraph**,
**Vercel AI SDK**, and the **generic** fallback.

## The integrity module (provably correct)

Events form a hash chain per session:

```
e0.hash = SHA-256( canonical(e0) , prev = null     )
e1.hash = SHA-256( canonical(e1) , prev = e0.hash   )
e2.hash = SHA-256( canonical(e2) , prev = e1.hash   )
```

`verifyChain(events)` recomputes the whole chain and reports per-event validity
and the first break point. Because each hash binds the event's content **and**
its predecessor's hash, tampering with any field — or reordering, inserting, or
deleting events — is detectable. Canonical (key-sorted) serialization guarantees
the same logical event always hashes identically across languages.

See `packages/core/test/integrity.test.ts` for the proofs.

## Why capture never breaks your agent (Principle #1)

The transport enqueues synchronously and returns immediately; it flushes in the
background, swallows network errors, queues locally, and retries with
exponential backoff. The recorder and adapters are fail-safe too — a recording
error can never throw into your agent's execution path.

## Try tampering

With the local file store (default), run a demo, then:

```bash
pnpm --filter @accountability/examples exec tsx tamper.ts <session_id>
```

Refresh the console: the tampered event flips to **Tampered ✗**, and every event
after it shows the broken chain — exactly as `verifyChain` reports.
```

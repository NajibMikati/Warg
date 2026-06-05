# @accountability/core

The capture + interception SDK for the **accountability layer for AI agents**.
Wrap your agent with `track()` and every tool call becomes tamper-evident,
verifiable evidence — and you get a synchronous, fail-open policy check that can
**block** dangerous actions before they run.

- **Framework-neutral.** One universal event schema. Adapters for OpenAI,
  Anthropic, LangChain/LangGraph, Vercel AI, plus a generic `record()` / `wrap()`.
- **Tamper-evident.** Per-session SHA-256 hash chain (`verifyChain`).
- **Fail-safe.** Capture never blocks, slows, or throws into your agent. The
  policy check is synchronous and **fails open** (a broken rule never denies).
- **ESM + CJS + types.**

## Install

```bash
npm install @accountability/core
```

## Quickstart

Point the SDK at your hosted ingestion endpoint (or set `ACCOUNTABILITY_API_URL`):

```ts
import OpenAI from "openai";
import { track, PolicyBlockedError } from "@accountability/core";

const client = new OpenAI();

const t = track(client, {
  agentId: "support-agent",
  sessionId: crypto.randomUUID(),
  authority: "user:ops@acme.com",
  endpoint: process.env.ACCOUNTABILITY_API_URL, // e.g. https://your-app.vercel.app/api/events
  secret: process.env.INGEST_SECRET,            // optional shared secret (Bearer)
  // accountId: "default",                       // structured for future multi-tenancy
});

// Wrap your tool executors — calls are recorded, and policy rules can block them.
const tools = t.instrumented.tools({
  async issue_refund({ customer, amount_usd }) {
    /* ... real side effect ... */
    return { refund_id: "re_123", amount_usd };
  },
});

try {
  await tools.issue_refund({ customer: "cus_1", amount_usd: 9000 });
} catch (err) {
  if (err instanceof PolicyBlockedError) {
    // The tool did NOT run; a "blocked" event was recorded as evidence.
    console.warn(err.message); // Action "issue_refund" blocked by policy: amount_usd > 4000 (observed 9000)
  } else {
    throw err;
  }
}

await t.flush(); // optional: drain queued evidence before a short script exits
```

Any framework works the same way; the adapter is auto-detected. No dedicated
adapter? Use the generic API:

```ts
const t = track({}, { agentId, sessionId, authority, endpoint });
const refund = t.wrap(myRefundFn, { tool_name: "issue_refund" });
await t.record({ action_type: "note", reasoning: "manual annotation" });
```

## Interception (policies)

Rules live in your backend's `policies` table and are fetched into an in-memory
engine at `track()` time (background, non-blocking). v0 supports one rule type: a
numeric input field compared to a threshold.

```jsonc
{ "action_type": "issue_refund", "field": "amount_usd", "operator": ">", "threshold": 4000, "mode": "block" }
```

- `mode: "block"` → tool does not run; a `blocked` event is recorded; a catchable
  `PolicyBlockedError` is thrown.
- `mode: "require_approval"` → stubbed: the action is held and recorded `pending`.

If rules can't be loaded, the engine allows everything (fail-open).

## Verify a chain

```ts
import { verifyChain } from "@accountability/core";
const result = await verifyChain(events); // { valid, brokenAt, events: [{ id, valid, reason }] }
```

## API surface

`track`, `Tracked`, `PolicyEngine`, `Policy`, `PolicyBlockedError`,
`Recorder`, `Transport`, `verifyChain`, `computeHash`, `canonicalize`,
`EventSchema`, `SealedEventSchema`, and the adapters
(`openaiAdapter`, `anthropicAdapter`, `langchainAdapter`, `vercelAdapter`,
`genericAdapter`, `resolveAdapter`).

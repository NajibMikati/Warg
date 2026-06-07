# test-agents

Real runnable bots that drive **live traffic** through the warg gateway. They are
not seeders. Each bot makes real LLM calls routed through warg and runs real tool
actions captured by the `@accountability/core` SDK, so the console fills with
genuine events, runs, costs, guardrail firings, and reversals.

## What's in here

| Agent | What it does |
| --- | --- |
| `support-agent` | Answers customer questions (LLM), then issues refunds. One refund trips the "needs approval" rule. |
| `data-sync-agent` | `create_record` / `update_record` / `delete_record` in sequence. Feeds reversibility + run timelines. |
| `research-agent` | A multi-step LLM chain (summarize, analyze, recommend). Clean cost/token traffic. |
| `ops-agent` | Mixed benign ops: notification emails + a bulk update. |
| `rogue-agent` | Attempts a $5,000 refund the guardrail must **block**. Proves interception stops a real call. |

## How traffic flows

There are two capture paths, both feeding the same hash-chained event log:

- **LLM calls** go to the gateway base URL (`/api/gateway/v1/chat/completions`) with
  your warg key plus `x-warg-agent-id` / `x-warg-session-id` headers. The gateway
  forwards to the real provider using a key stored in warg, and records an
  `llm_completion` event with token usage. Agents are not slowed except at the
  synchronous policy check.
- **Tool actions** (`issue_refund`, `create_record`, `send_email`, …) go through the
  `@accountability/core` SDK. Policy is evaluated in-process before the tool runs
  (a block throws and is recorded as `blocked`); recording itself is async.

## Setup

1. Run the warg web app (the gateway lives inside it):

   ```bash
   pnpm install
   pnpm build          # builds @accountability/core (required)
   pnpm web            # serves http://localhost:3000
   ```

   For live LLM forwarding, the server needs `APP_ENCRYPTION_KEY` set (it encrypts
   the provider key at rest).

2. Configure this package:

   ```bash
   cd test-agents
   cp .env.example .env
   # edit .env
   ```

   Environment variables:

   | Var | Required | Notes |
   | --- | --- | --- |
   | `WARG_BASE_URL` | no | Defaults to `http://localhost:3000`. |
   | `WARG_ACCOUNT` | no | Defaults to `default`. |
   | `WARG_API_KEY` | no | A `warg_sk_…` key. If blank, the runner mints one (dev). |
   | `INGEST_SECRET` | only if the server sets it | Admin bearer for provisioning + reversals. |
   | `OPENAI_API_KEY` | for real LLM calls | Pushed into warg so the gateway can forward. |
   | `OPENAI_MODEL` | no | Defaults to `gpt-4o-mini`. |

   Without `OPENAI_API_KEY` the bots still run: tool actions, guardrail blocks, and
   reversals all work; only the live LLM completions are skipped (with a warning).

## Run

From the repo root:

```bash
pnpm test-agents              # provision + run all five agents
pnpm test-agents rogue        # just the rogue agent
pnpm test-agents support research
```

Or from this directory: `pnpm start [names...]`.

The runner provisions on startup (warg key, provider key, the two refund guardrail
rules), runs the selected agents as live traffic, then demonstrates a real undo by
compensating one of data-sync's records through the reversibility endpoint.

## What it proves

- **Real events flow**, hash-chained and verified on ingest (the API rejects any
  broken chain with `409`).
- **Runs/sessions group** by `x-warg-session-id`; each agent run is one session with
  a causal timeline.
- **Cost + tokens** attribute per `llm_completion` (usage copied from the provider
  response) and roll up per agent/run.
- **A guardrail blocks the rogue agent's real call** synchronously, before execution.
- **A reversible action is undone** through the gateway and shows as a linked
  `reverses` / `reversed_by` reversal.
- **Recording stays async** (the SDK queues and flushes in the background).

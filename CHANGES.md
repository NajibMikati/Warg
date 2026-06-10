# Phase 1: The Compensation Executor

Every file created or modified in this phase, with the reason.

## Created

| File | Reason |
| --- | --- |
| `packages/core/src/compensation.ts` | Core compensation types (CompensationExecutor, CompensationContext, CompensationResult), the ordered first-match-wins ExecutorRegistry, and the SDK CompensationPoller (5s poll, transport-style backoff, claim -> run handler -> report). |
| `supabase/migrations/20260618000000_connector_credentials.sql` | connector_credentials table for built-in connector keys (Stripe), encrypted at rest, service-role only. |
| `supabase/migrations/20260619000000_compensation_endpoints.sql` | compensation_endpoints table for the account webhook executor (URL + encrypted signing secret + enabled flag). |
| `supabase/migrations/20260620000000_compensation_jobs.sql` | compensation_jobs table (SDK job queue) with the UNIQUE idempotency_key index that makes double-execution structurally impossible, plus the atomic claim_compensation_jobs RPC. |
| `apps/web/lib/executors/registry.ts` | Per-account executor assembly and pure mode lookup (executionModeFor / executionModesFor) in fixed matching order: SDK -> webhook -> Stripe. |
| `apps/web/lib/executors/webhook.ts` | Webhook executor: HMAC-SHA256 signed POST (x-warg-signature, x-warg-idempotency-key), 15s timeout, 2 retries; signature sign/verify helpers. |
| `apps/web/lib/executors/stripe.ts` | Stripe built-in connector: refunds.create, subscription cancel, customer balance debit for reversing a refund (or honest fallback to recorded mode); Idempotency-Key on every call. |
| `apps/web/lib/executors/runtime-registry.ts` | In-memory TTL registry of live SDK pollers (agent id, action types, last seen) feeding executor matching and the Connectors page. |
| `apps/web/lib/compensation-dispatch.ts` | Dispatch layer: match an executor, execute (or enqueue an SDK job), interpret the result as recorded / executed / failed / waiting. |
| `apps/web/app/api/compensations/pending/route.ts` | SDK poll endpoint (warg-key auth): announces the runtime, sweeps expired jobs, atomically claims and returns pending jobs. |
| `apps/web/app/api/compensations/[id]/result/route.ts` | SDK result endpoint: settles the job once, records the compensation or compensation_failed, resumes or stops the cone. |
| `apps/web/app/api/compensations/runtimes/route.ts` | Lists live SDK runtimes for the Connectors page status section. |
| `apps/web/app/api/connectors/route.ts` | Connector credential list (hint only) + create (encrypted with encryptSecret, hint returned). |
| `apps/web/app/api/connectors/[id]/route.ts` | Connector credential delete, scoped to the account. |
| `apps/web/app/api/compensation-endpoints/route.ts` | Webhook config: read (hint only), save URL (secret generated and returned once), enable/disable toggle. |
| `apps/web/app/api/compensation-endpoints/test/route.ts` | Signed test fire against the configured webhook URL, returns the HTTP status. |
| `apps/web/app/console/settings/connectors/page.tsx` | New Settings -> Connectors page: runtime status, compensation webhook config, generic ConnectorRow + 480px Sheet drawer for Stripe. |
| `apps/web/test/executors.test.ts` | Unit tests: registry matching order, webhook signature round-trip and tamper rejection, webhook 2xx/retry contract, Stripe idempotency header and refund/fallback semantics. |
| `apps/web/test/compensation-jobs.test.ts` | Unit + end-to-end tests on the dev store: job idempotency, failed-job reopen, concurrent claim atomicity, repeated undo -> one execution, expiry -> compensation_failed. |
| `CHANGES.md` | This file. |

## Modified

| File | Reason |
| --- | --- |
| `packages/core/src/index.ts` | Export the new compensation module. |
| `packages/core/src/track.ts` | Tracked handle gains registerCompensation: lazily starts the CompensationPoller on first registration, stops it in close(). |
| `apps/web/lib/store.ts` | EventStore interface + Supabase and LocalFile implementations for connectors, compensation endpoints, and the job queue (create with reopen-on-retry, atomic claim, settle, expire). LocalFileStore exported for unit tests. |
| `apps/web/lib/reversibility.ts` | Surgical compensateEvent insertion after the policy allow: dispatch to an executor, record metadata.execution, handle failed (compensation_failed, stop cone) and SDK waiting states; completeSdkJob and sweepExpiredSdkJobs; cone steps and EventReversibility carry execution_mode. |
| `apps/web/app/api/reversibility/rules/route.ts` | Rules are annotated with the executor mode that would handle their inverse (drives coverage panel and labels). |
| `apps/web/app/console/layout.tsx` | Connectors nav item in the Workspace settings group, directly after Connect. |
| `apps/web/components/command-menu.tsx` | Command-menu entry for Settings -> Connectors. |
| `apps/web/app/console/evidence-panel.tsx` | Cone-preview steps gain right-aligned 11px mono mode labels; confirm copy is mode-aware; SDK waiting state ("waiting for your runtime") with job polling, skeletons not spinners. |
| `apps/web/app/console/reversibility/page.tsx` | Recent reversals rows gain the mode label; Execution coverage panel added to the stats row using the existing proportion-bar grammar. |
| `apps/web/pages/docs/reversibility.mdx` | New "Executed vs recorded compensation" section: executor table in matching order, registerCompensation example, webhook payload + signature verification snippet. |
| `apps/web/pages/docs/sdk.mdx` | registerCompensation added to the handle table plus the poller lifecycle note. |
| `apps/web/pages/docs/api-reference.mdx` | The four new endpoint groups: compensations pending/result, connectors CRUD, compensation-endpoints + test. |
| `apps/web/vitest.config.ts` | Mirror the Next.js "@/" path alias so tests can load lib modules. |
| `supabase/schema.sql` | Canonical schema updated with the three new tables and the claim RPC. |
| `test-agents/src/agents/support-agent.ts` | Integration wiring: registers an SDK compensation handler for "charge" (the inverse of issue_refund) and can stay alive via WARG_COMPENSATION_LISTEN_MS so console undo executes through the runtime. |

## Untouched by design

Hashing/canonicalization, append_batch, the policy engine, the gateway,
projection internals (deriveWorld/executeInverse), Approvals, and all
marketing/landing files. The events table schema is unchanged; the new
action_type compensation_failed and metadata.execution ride the existing
schema. outcome.applied / outcome.executed keep their projection meaning;
metadata.execution.mode is the only source of truth for executed/recorded
labels.

# Phase 2: The MCP Door + Approvals That Resume

Every file created or modified in this phase, with the reason.

## Created

| File | Reason |
| --- | --- |
| `supabase/migrations/20260621000000_sdk_runtimes.sql` | sdk_runtimes table: durable SDK poller presence (upsert on every poll), serverless-safe replacement for in-memory liveness as the source of truth. |
| `supabase/migrations/20260622000000_mcp_servers.sql` | mcp_servers table (slug, upstream URL, encrypted auth + hint, default agent, record_full_traffic, hold window) plus the inverse_tool jsonb column on reversibility_rules. |
| `supabase/migrations/20260623000000_approval_grants.sql` | approval_grants table (UNIQUE per approval event, fingerprint, TTL) and the atomic consume_approval_grant RPC: armed -> consumed in one statement so a grant can never execute twice. |
| `apps/web/lib/gateway-shared.ts` | Shared door spine extracted from the gateway: decide (first-match-wins, fail-open), applyTier (most-restrictive-wins), recordEvent/fireRecord (atomic append), wargKeyFrom/resolveWargAccount. Used by the gateway and the MCP proxy; no forked copies. |
| `apps/web/lib/approval-grants.ts` | Approve-then-retry grants: canonical call fingerprint (SHA-256 of tool + arguments + agent), armGrantForApproval, tryConsumeGrant (atomic one-shot). |
| `apps/web/lib/mcp.ts` | MCP plumbing shared by the proxy route and the executor: JSON-RPC helpers, tool-level verdict shapes, upstream forwarding with decrypted auth, SSE/JSON response reader, minimal MCP client, argsTemplate resolution, outcome truncation. |
| `apps/web/lib/executors/mcp.ts` | The "mcp" compensation executor: runs a rule's inverse tool against the registered upstream server with templated args and the compensate:<id> idempotency key. |
| `apps/web/app/api/mcp/[slug]/route.ts` | The MCP proxy (third capture path): authenticate, map MCP session to the warg chain, passthrough plumbing, intercept tools/call with the shared policy decision + grant check, hold-open approvals with progress heartbeats, forward byte-for-byte, record fire-and-forget. |
| `apps/web/app/api/mcp-servers/route.ts` | MCP server config: list (hint only) and upsert (auth encrypted on write, hint returned). |
| `apps/web/app/api/mcp-servers/[id]/route.ts` | MCP server delete, scoped to the account. |
| `apps/web/app/api/approvals/status/route.ts` | Long-poll decision status for the SDK's waitForDecision: pending / approved / denied plus the grant state. |
| `packages/core/src/approval.ts` | waitForDecision long-poll helper (timeout, abort, backoff on errors) used by the Tracked handle. |
| `packages/mcp-proxy/package.json` | New npx-able package @accountability/mcp (bin: warg-mcp). |
| `packages/mcp-proxy/tsconfig.json` | Build config for the CLI. |
| `packages/mcp-proxy/src/cli.ts` | Stdio MCP wrapper: spawns the local server, bridges stdio, intercepts tools/call in-process reusing @accountability/core (policy fetch, recorder, waitForDecision), same verdict shapes and retry contract as the hosted proxy. |
| `apps/web/app/console/settings/connect/connect-tabs.tsx` | Connect page Level-3 tabs Gateway / MCP / SDK: MCP server list rows with warg endpoint CopyField, the 480px add/configure Sheet drawer, client config snippets, and the SDK snippet tab. |
| `apps/web/pages/docs/mcp.mdx` | New MCP proxy doc mirroring the gateway page: lifecycle, identity, verdict mapping with JSON bodies, hold window, the retry contract stated plainly, CLI usage, what's captured, FAQ. |
| `apps/web/test/mcp-door.test.ts` | Phase 2 tests: verdict shapes, grant lifecycle (concurrent one-shot consume, fingerprint mismatch, TTL, deny arms nothing), proxy auth/session mapping/block/retry-once-upstream, mcp executor end to end, durable sdk presence. |

## Modified

| File | Reason |
| --- | --- |
| `apps/web/lib/gateway.ts` | Uses the extracted shared helpers; before a require_approval returns, the call fingerprint is checked against armed grants (consume -> bypass once -> link via metadata.approval_id); 202 body carries approval_id and the retry contract. Forwarding/streaming untouched. |
| `apps/web/lib/store.ts` | EventStore interface + both implementations for sdk_runtimes (upsert/list), mcp_servers (list/get/save/delete, auth ciphertext never returned to callers), approval_grants (arm/consume-atomic/get); InverseTool type on reversibility rules. |
| `apps/web/lib/executors/runtime-registry.ts` | Durable presence: recordRuntimePoll upserts the table, liveRuntimesDurable/runtimeCoversDurable read it (30s window); in-memory map demoted to a same-instance fast path. |
| `apps/web/lib/executors/registry.ts` | Fourth executor kind "mcp"; matching order SDK -> webhook -> mcp -> Stripe; liveness reads the durable table; mode lookups accept the rule's inverse_tool. |
| `apps/web/lib/executors/stripe.ts` | API base from WARG_STRIPE_API_BASE (default https://api.stripe.com), same runtime-env pattern as WARG_OPENAI_UPSTREAM. |
| `apps/web/lib/compensation-dispatch.ts` | Threads the rule's inverse_tool into mode resolution and registry assembly. |
| `apps/web/lib/reversibility.ts` | Rules load and carry inverse_tool; cone building and dispatch pass it through so MCP-backed inverses resolve and label correctly. |
| `apps/web/app/api/compensations/pending/route.ts` | Poll now records durable runtime presence (recordRuntimePoll). |
| `apps/web/app/api/compensations/runtimes/route.ts` | Lists runtimes from the durable table. |
| `apps/web/app/api/reversibility/rules/route.ts` | inverse_tool accepted on write and used for executor-mode annotation. |
| `apps/web/app/api/approvals/route.ts` | Approval arms a one-shot retry grant (denial arms nothing); response carries the grant state. |
| `apps/web/app/api/events/route.ts` | SDK ingest consumes the grant when an event carries metadata.approval_id (the SDK retry path). |
| `packages/core/src/index.ts` | Export the approval module. |
| `packages/core/src/track.ts` | Tracked gains waitForDecision; wrap meta gains awaitApproval, wiring the hold -> wait -> retry-once flow. |
| `packages/core/src/policy.ts` | PolicyBlockedError carries the held event id so callers can wait on the decision. |
| `packages/core/src/adapters/base.ts` | instrumentTool records the held event id and, with an onHold hook, retries the wrapped function once on approval (stamping metadata.approval_id). |
| `packages/core/src/adapters/generic.ts` | wrap meta accepts awaitApproval / onHold. |
| `apps/web/app/console/settings/connect/page.tsx` | Renders the new ConnectTabs (Gateway tab is the existing quickstart unchanged). |
| `apps/web/app/console/monitor/approvals/page.tsx` | Decided rows stay visible with the grant state (armed for retry until <time> / consumed / expired; denial arms nothing); banner copy states the retry contract honestly. |
| `apps/web/app/console/events-view.tsx` | Capture-path chip (gateway / mcp / sdk) in the action_type cell: mono, 11px, grey, no color. |
| `apps/web/app/console/evidence-panel.tsx` | "Captured via" row in Identifiers (door + mcp server); "via MCP" mode label and mode-aware confirm copy for MCP-backed inverses. |
| `apps/web/app/console/reversibility/page.tsx` | "via MCP" added to the honest mode labels. |
| `apps/web/lib/event-format.ts` | captureDoor helper deriving the door from metadata.gateway (shared by the events grid and the evidence panel). |
| `apps/web/components/command-menu.tsx` | "Add MCP server" action. |
| `apps/web/pages/docs/_meta.ts` | MCP proxy added to the docs sidebar after Gateway. |
| `apps/web/pages/docs/index.mdx` | Connect section is now three cards (Gateway, MCP, SDK) with the honest layering line: the gateway gates the model, MCP gates the action, the SDK gates your code. |
| `apps/web/pages/docs/gateway.mdx` | Grant check documented in the lifecycle; new "Approve, then retry" section. |
| `apps/web/pages/docs/approvals.mdx` | "What approving does" rewritten around the grant contract (fingerprint, 10 minutes, atomic one-shot, any door) with the SDK awaitApproval/waitForDecision example. |
| `apps/web/pages/docs/reversibility.mdx` | mcp executor row in the matching table; "MCP inverse tool" section with the argsTemplate example; via MCP label. |
| `apps/web/vitest.config.ts` | Forks pool: store-backed test files chdir into temp dirs, and worker threads share one cwd. |
| `supabase/schema.sql` | Canonical schema updated with the three new tables, the inverse_tool column, and the consume RPC. |
| `pnpm-lock.yaml` | New workspace package @accountability/mcp. |

## Untouched by design

Hashing/canonicalization, append_batch internals, policy engine internals,
projection internals, the LLM gateway's forwarding/streaming behavior (only
the grant check was added before the require_approval return), the Evidence
panel layout beyond the chip and grant state, and all marketing/landing
files. Verdicts at the MCP door are tool-level results, never protocol
errors. Decrypted upstream auth lives only inside the request that needs it
and is never logged, recorded, or returned.

## Phase 2 micro-fixes

| File | Reason |
| --- | --- |
| `apps/web/app/api/mcp/[slug]/route.ts` | Effective hold clamped to min(hold_window_seconds, 50): the route runs with maxDuration = 60, so a longer hold would be killed mid-stream by the platform. pollDecision now reads the grant row first (armed at decision time, keyed by the held event id, cannot scroll out of a query window) and only scans decision events, with bounded paging, to distinguish denied. |
| `apps/web/app/api/mcp-servers/route.ts` | hold_window_seconds validated 5..50 (was 5..300). |
| `apps/web/app/console/settings/connect/connect-tabs.tsx` | Add server drawer clamps the hold window to 5..50 and says why. |
| `apps/web/pages/docs/mcp.mdx` | Hold-window section states the 5..50 range and the platform ceiling. |
| `apps/web/test/mcp-door.test.ts` | Deflake: neutralize the file store's best-effort touchApiKey, whose non-atomic write could race a concurrent key-resolve read into a spurious 401. |

## Phase 3 — Approvals where humans live (Slack)

Every pending approval can now be decided from Slack with one click, through
the SAME decision writer the console uses: one approval_decision event, one
retry grant, identical evidence. Slack is a remote control; the console stays
the source of truth.

| File | Reason |
| --- | --- |
| `apps/web/lib/approval-decision.ts` | The single shared decision writer, extracted from the approvals route: appends the hash-chained approval_decision event, arms the grant on approve, and is idempotent (grant-row lookup first, then a bounded 5-page scan), so console and Slack cannot fork two decision paths. |
| `apps/web/lib/notify-slack.ts` | Slack config (one encrypted JSON blob on connector_credentials, hint = channel id), v0 HMAC signature verification with the 5 minute replay window, the Block Kit approval card (agent + tool + salient input, matched rule, event id, Approve/Deny), decided-state blocks, and the fire-and-forget notifyPendingApproval that never delays or fails the request path. |
| `apps/web/app/api/slack/interactions/route.ts` | The buttons' request URL: verifies the signature against the raw body before any side effect, routes the decision through the shared writer with approved_via: "slack" and the Slack user identity, converges the card via chat.update, and treats a double click as a no-op refresh. |
| `apps/web/app/api/slack/test/route.ts` | "Send test message": posts a sample approval card with the saved credentials and returns Slack's verdict, admin-gated, token never echoed. |
| `apps/web/app/api/approvals/route.ts` | POST now delegates to the shared decision writer (no second writer); GET also returns recent decisions with via/approver/grant so the queue can show rows decided elsewhere. |
| `apps/web/app/api/connectors/route.ts` | Provider "slack" accepted: { bot_token, signing_secret, channel_id } encrypted as one blob, hint = channel_id (an identifier, not secret material). |
| `apps/web/lib/gateway.ts` | require_approval branch fires the Slack card after recording the pending event (same discipline as fireRecord). |
| `apps/web/app/api/mcp/[slug]/route.ts` | The MCP hold fires the Slack card once, covering both the hold-open and no-progressToken paths. |
| `apps/web/app/api/events/route.ts` | SDK ingest fires the Slack card for events arriving with status "pending". |
| `apps/web/app/console/settings/connectors/page.tsx` | "Notifications" section above Stripe with a Slack ConnectorRow; 480px drawer: bot token, signing secret, channel ID, chat:write guidance, 4 numbered setup steps + docs link, Send test message with inline result. Connected chip now shows the provider-appropriate hint. |
| `apps/web/app/console/monitor/approvals/page.tsx` | A pending row decided elsewhere moves to the decided strip with its source; rows decided via Slack append "via Slack" in the existing 11px mono grey decided line. |
| `apps/web/pages/docs/approvals.mdx` | "Deciding from Slack": setup steps, the signature verification note, the identity recorded, and the honest line that Slack drives the same decision path. |
| `apps/web/pages/docs/api-reference.mdx` | /api/slack/interactions and /api/slack/test documented under Approvals. |
| `apps/web/test/slack-approvals.test.ts` | Signature verification (valid, tampered, stale); double-click idempotency (one decision, one grant); deny arms nothing; approver identity in metadata; a down Slack API never fails ingest. |

Untouched by design: hashing/canonicalization, append paths, policy engine
internals, the executor layer, projection internals, marketing files. Bot
tokens and signing secrets are encrypted at rest and never logged or returned.

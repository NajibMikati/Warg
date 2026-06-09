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

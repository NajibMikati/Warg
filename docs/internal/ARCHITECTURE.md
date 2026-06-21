# warg architecture north star

## What warg is
warg is the accountability plane for AI agents: one canonical event schema,
one per-session hash chain, one policy engine, one approvals queue, one
reversibility model, one console. The plane never changes. Agents connect
to it through capture paths, and it acts on the world through executors.

## One plane, three doors, one arm
Doors (capture paths, all emitting the same canonical event):
1. Gateway (exists): transparent LLM proxy. Sees completions, intended tool
   calls, reasoning, token cost. One line to integrate: the base URL swap.
2. MCP proxy (shipped): proxies MCP servers so tool EXECUTION is
   recorded, intercepted, and governed at the moment it happens. One line
   to integrate: one entry in the client's MCP config.
3. SDK (exists): in-process capture of custom code (DB writes, shell,
   custom tools). Also the runtime hook: it executes compensations and
   resumes approvals.

Arm (executors, Phase 1): when an undo is confirmed, warg executes the
inverse through the first matching executor: SDK-registered handler, then
compensation webhook, then MCP inverse tool, then a native
connector resolved through the connector registry (Stripe, GitHub, Shopify,
Postgres, …). No match: recorded-only mode against the world-state projection,
labeled honestly as such.

## Build phases
This list was renumbered mid-flight; it reflects the true current state.

Done:
1. Compensation Executor.
2. MCP proxy, plus universal approve-then-retry grants across all three doors.
3. Slack approvals (decide a held action from Slack; same decision path).
4. Article 12 evidence pack (Ed25519 receipts, checkpoints, verifiable export).
   Settings refit (single-column console settings, shared primitives).
5. Restructuring: lifecycle wiring + Evidence panel. Classify at capture, expose
   reversibility to policy, unify the decision trace, and make the Evidence panel
   operational (run timeline, decision-in-English, impact, navigation).
6. Redaction at ingest, per-rule and per-agent fail-closed option.
7. Intent-drift as a policy rule condition.
8. Run as a first-class object. The run is promoted from a render-time grouping
   to a queryable OBSERVE entity, DERIVED on read (never a stored row): the
   single read-model lives in `lib/run.ts` (`deriveRun` / `deriveRuns`, pure),
   `/api/runs` lists summaries (account-scoped, cursor-paginated) and
   `/api/runs/[id]` returns one run + its ordered events + recomputed verify
   verdicts. The console gains Monitor ▸ Runs (a list) and a per-run page
   (`/console/monitor/runs/[id]`) that reuses the existing run timeline, causal
   graph, and Evidence panel. Integrity stays derived from verify verdicts; the
   only persisted run-scoped datum is the already-existing `session_intent`.
9. Connector platform + breadth. The compensation executor is generalized from a
   hardcoded per-service switch into a declarative Connector descriptor
   (`lib/connectors/types.ts`) resolved through a registry (`registry.ts`): each
   connector declares its capabilities (captures / routes-approvals / compensates
   / mcp-only), its compensating actions with a PURE `inverse(ctx, priorState)`,
   and a side-effecting `perform()` that acts with the CUSTOMER's own credentials.
   Stripe became the first registered connector (behavior unchanged, just moved);
   GitHub, Shopify, and Postgres ship alongside it. Postgres is transactional and
   REFUSES to act without a confirmed captured prior state. The console catalog
   derives capability labels from descriptors (honest by construction; roadmap
   cards say only "Coming soon"), and MCP remains the universal connector for
   everything without a native one. No schema, hashing, or verifier change —
   connectors act AFTER governance. Google is deferred (OAuth verification tax).

10. Connector OAuth (one-click connect) via Composio, with an API-key fallback.
    The connector descriptor gains an OPTIONAL `auth` block (`kind: oauth2 |
    api_key`, a Composio `composioApp`, `scopes`, and a `tokenMapping` onto the
    existing credentialKeys) — additive and non-breaking; api_key connectors are
    unchanged. `GET /api/connectors/[id]/connect` starts a Composio connection
    scoped to the account's Composio `user_id` and 302-redirects an oauth2 connector
    STRAIGHT to the provider's consent screen (no interstitial); `GET .../callback`
    reads the granted connection from Composio server-to-server, maps it onto the
    connector's credentialKeys, and persists it with the SAME `encryptSecret` into
    the SAME per-account config. `resolveCredentials` is UNCHANGED: OAuth and paste
    both end as identical encrypted credentialKeys, so the execute path cannot tell
    them apart, and there is no second credential store. Composio (agent-native,
    natively built for the agent frameworks warg tracks) holds and refreshes the
    customer's tokens per account; warg copies the granted token into its own
    encrypted store at callback time. When Composio is unconfigured, oauth2
    connectors fall back to the api_key
    paste path. Tokens never appear in a URL and are never logged. This is an AUTH
    layer only — the inverse/compensation logic, executor resolution, event chain,
    hashing, and verifier are untouched. Google still deferred; Postgres and Stripe
    stay api_key.

11. Settings & activation surface. Connect is re-architected as a centered,
    live single-column activation flow (Gateway · MCP · SDK): step 1 checks off
    once provider + client are chosen, step 2 once the provider key is saved (or
    an MCP server registered), step 3 once warg sees the first governed event.
    Workspace keys are referenced in Connect but managed in API keys (source of
    truth). Settings IA is disambiguated: inbound **Connect agents** vs outbound
    **Outbound connectors**; a sticky settings toolbar shows the current section
    name on scroll; the universal MCP card links to `connect?path=mcp`; connector
    icons use a uniform 32px hairline frame.

12. Product sub-pages. The four `/product/*` marketing tours (Monitor,
    Governance, Reversibility, Integrity) are rebuilt as substantial sub-feature
    walks built from real console components, with Screen.studio slots reserved
    for mechanism moments (feed streaming, rule firing, undo, chain break).
    Sentence-case headlines; no all-caps; no fake traction; mobile responsive.

Remaining:
13. Python SDK and framework capture adapters.
14. Auth and self-serve onboarding.

## Invariants (never violate, in any phase)
1. Evidence first: every action and every compensation is recorded as a
   hash-chained event via the atomic append path. Recording is never
   skipped because execution happened, and never delays a response.
2. The canonical event schema is the contract. New capabilities ride
   metadata and new action_type values. HASHABLE_EVENT_KEYS and
   canonicalization are frozen.
3. Policy evaluation is first-match-wins by ascending priority,
   synchronous, before forwarding, and fails open unless a rule or agent
   explicitly opts into fail-closed (Phase 4).
4. Compensations run through the same policy engine as forward actions and
   are linked via reverses and reversed_by.
5. Idempotency is structural (unique keys), not best-effort.
6. Honest labeling: the UI and docs never imply an external system changed
   when it did not. Executed vs recorded is always visible.

## The golden path (binding on every phase)
warg's adoption model is Stripe's: integration is one line, value is
measured in minutes, depth is progressive. Targets, enforced per phase:
- Key to first recorded event: under 5 minutes (gateway or MCP, one line).
- First event to first blocked action: under 10 minutes (one rule, written
  in the console, fires on real traffic).
- Approval to executed action: one click plus the agent's retry, on every
  door.
- Bad action to confirmed undo: under 2 minutes from the Evidence panel.
No phase ships if it lengthens an earlier step on this path. Every feature
must be reachable from the console without reading docs; docs deepen, they
never gate.

## Design system (binding for all UI work)
Hairline borders, no shadows, no gradients. Inter 400 for headings and
body; 500 only for nav, button labels, and chips; never 700. JetBrains
Mono with tabular-nums for wordmarks, code, keys, ids, and data. Indigo
#5B5BD6 only for primary actions and active states. Full-contrast status
chips. Optical centering over mathematical centering. Skeletons, not
spinners. One calm fade on panel and drawer open; no per-field stagger.
Plain technical voice. No em-dashes anywhere in copy. New surfaces must
read as part of the existing console and be built from its existing
primitives (drawer, row, chip, kicker) before inventing new ones.

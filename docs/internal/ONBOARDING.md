# Warg — Console Onboarding

## What Warg is
Warg is an **accountability layer for AI agents**. It does not build, run, or orchestrate agents. It sits beside them and does three things over one verifiable log:

1. **Record** — every agent action becomes a tamper-evident, hash-chained event.
2. **Intercept** — guardrail policies evaluate each action *synchronously* and can block or hold it before it runs.
3. **Govern** — risky actions route to a human; agents earn graded autonomy; actions can be undone.

The reference tenant is **"Loom & Co"**, a small AI-run clothing brand whose `clothing-support` agent handles refunds, returns, exchanges, and replies.

## Tech stack
- **Monorepo**: pnpm workspaces. `apps/web` (Next.js 14 App Router, React, TypeScript, Tailwind), `packages/core` (the framework-neutral SDK + integrity + policy engine), `test-agents` (real model-driven agents that generate live data).
- **UI**: Tailwind, shadcn/Radix primitives, Phosphor icons, `next-themes` (light/dark). Supabase-Studio-style three-level nav.
- **Data**: Supabase Postgres (`public.events`, `public.policies`, `public.accounts`, `public.api_keys`, reversibility rules). Server uses the service-role key (bypasses RLS); the browser's anon key only reads the `default` account for the live feed.
- **Realtime**: Supabase Realtime subscription on `public.events`, with an 8s poll fallback.
- **LLM providers**: OpenAI and Anthropic, proxied through the Warg gateway. Provider keys are stored **encrypted** (`APP_ENCRYPTION_KEY`) and decrypted only in the request path.
- **Hosting**: Vercel (`trywarg.vercel.app`). `middleware.ts` does host-based routing (a `dashboard.` subdomain rewrites root → `/console`).

## The core data model: the event
One canonical event schema (`packages/core/src/schema.ts`) is the contract everything depends on. Every field is a primitive or plain JSON so a future Python SDK can emit byte-identical events. Key fields:

- `id`, `timestamp`, `agent_id` (a deployment/persona, not a single run), `session_id` (one run/conversation; **hash chains are per-session**).
- `action_type` (coarse: `tool_call`, `llm_completion`, `create_record`, `issue_refund`, `compensation`…), `tool_name` (specific).
- `inputs`, `reasoning`, `authority` (the principal the agent acts for), `outcome`, `status`.
- `status` ∈ `completed | failed | pending | blocked`.
- `metadata` (free-form; e.g. `account_id`, `gateway` provider).
- `prev_hash`, `hash` — the tamper-evident chain.

### Integrity (the "tamper-evident" claim is real)
`packages/core/src/integrity.ts`:
- `hash = SHA-256(canonical(event fields + prev_hash))`. Canonicalization sorts object keys recursively over a **fixed key order** (`HASHABLE_EVENT_KEYS`), so the same logical event always hashes identically.
- `verifyChain(events)` recomputes the whole per-session chain and flags the **first** break, distinguishing two failure kinds:
  - **broken linkage** — `prev_hash` doesn't equal the actual predecessor's stored hash (reorder/insert/delete).
  - **hash mismatch** — a field was changed (content tampered).
- The console **never trusts a stored "valid" flag** — it recomputes. `apps/web/lib/integrity-explain.ts` turns the raw reason into plain English for the Evidence panel.
- Concurrency note: writes go through an **atomic append** (`append_batch` Postgres function + `appendToSession` helper) so concurrent gateway/SDK writers to the same session can't fork the chain (forks previously surfaced as false "tampered").

## Two capture paths (both emit the same event)
1. **Gateway** (`apps/web/lib/gateway.ts`) — for LLM agents. Point the agent's base URL at Warg and add the Warg API key. The gateway: authenticates key → account; extracts tool/function calls; runs the synchronous policy check; **forwards to the real provider with the decrypted key**; returns the provider response **unchanged**; then records the exchange fire-and-forget (recording never delays the response). It **fails open** — if policy code throws, it forwards and logs (a bug in Warg must never DoS the agent).
2. **MCP proxy** (`/api/mcp/[serverId]`) — for MCP clients. Register a server under Connect agents → MCP; warg proxies tool execution with the same policy, redaction, and hash chain as the gateway.
3. **SDK** (`@accountability/core`, `track()` + adapters) — for code/non-LLM tool actions the gateway can't see (DB writes, shell, custom tools). Same schema, same chain, same console.

## The policy engine (interception)
`packages/core/src/policy.ts`. **First match wins by priority** (this is the corrected, accurate model — *not* "strictest wins"):
- Rules are sorted by `priority` ascending; evaluation returns on the **first matching enforcing rule**.
- A rule matches an `action_type`, optionally compares a numeric `field` to a `threshold` (`>`, `>=`, `<`, `<=`, `==`, `!=`).
- **Five outcomes**, but only three change the verdict:
  - `block` → refuse, gateway `403`, event `blocked`.
  - `require_approval` → hold, gateway `202`, event `pending`.
  - `allow` → explicitly allow and **short-circuit** lower-priority block rules.
  - `alert` → runs, flagged in Govern → Rule activity (observational; evaluation continues).
  - `log` → runs, recorded quietly (observational; evaluation continues).
- Two layered exceptions to "first match": (a) a gateway request with **multiple tool calls** blocks the whole request if *any* call blocks; (b) the **trust-tier baseline** is layered on top with most-restrictive-wins.

## Console structure (`apps/web/app/console/layout.tsx`)
- **Top bar**: `// warg` logo, workspace switcher, command menu (⌘K), theme toggle, workspace-initial avatar.
- **Rail** — a single, always-labeled, grouped nav (no icon-only resting state). Overview on top, then task groups:
  - **Observe**: Activity (`/console/monitor`), Runs, Approvals (live count badge), Agents, Costs.
  - **Govern**: Rules, Trust tiers, Rule activity.
  - **Recover**: Reversibility, Integrity (`/console/integrity`).
  - Pinned at the foot below a divider: Settings, Docs.
- **Level 2 — sub-nav panel**: only Settings keeps one (its pages are not in the rail); toggle with ⌘. .
- **Level 3 — in-page tabs** live inside each page.

### Overview (`/console`)
Status-first dashboard (modeled on Supabase Studio project home):
- **Identity row**: workspace name + environment badge (Production/Development), with a one-line **health line** under the title ("All agents operating normally." or "N actions need your review · M integrity issues", worrying parts linked).
- **KPI status strip** (each cell links to its detail view), ranked act-now first: Pending approvals, Blocked (→ Activity status=blocked), then Events today, Active agents (24h; "no activity in 24h" instead of a bare 0), Verified (with "all verified" / "N failed verification" → Activity integrity=tampered), Spend (+ model calls).
- **Activity chart**: events bucketed across a 500-event window into a calm monochrome bar chart (hover reads count + time).
- **By action / By outcome**: proportion bars and a segmented outcome bar (completed/blocked/pending/failed with semantic colors).
- **Recent activity**: last 8 events with plain-English summaries.
- **Get connected** card pair shows only until the workspace has agents.
- Bottom status bar: live dot, `public.events`, today's count.

### Observe — Activity (observability; read-only)
- **Activity** (`/console/monitor`, `/console/monitor/events`): the full event table; "All events" and "By run" views; clicking a row opens the **Evidence panel**. The internal capture-path chip (gateway/mcp/sdk) lives only in the Evidence panel, not the default row.
- **Runs** (`/console/monitor/runs`, `/console/monitor/runs/[id]`): each agent execution as a queryable entity derived from the chain (`/api/runs`); per-run timeline, causal graph, and Evidence panel reuse.
- **Costs** (`/console/monitor/costs`): spend rollup from token usage (drives the Overview Spend KPI and the `clothing` agent's budget cap).
- **Approvals** (`/console/monitor/approvals`): the human-in-the-loop queue of `pending` actions; approve/deny appends a decision event. Approving **does not re-execute** the original action (honest copy in docs). The nav item shows a live pending count badge.
- **Agents** (`/console/monitor/agents`, `/[agentId]`): per-agent rollups (totals, blocked, sessions, last active, integrity state) and detail.

### Govern (the controls)
- **Trust tiers** (`/console/governance/tiers`): grade autonomy instead of writing a rule per agent. Four tiers with inherited baselines:
  - `observed` (everything held), `supervised` (high-impact held), `trusted` (only irreversible held — **default**), `principal` (nothing held, still recorded).
  - Tier enforcement is **opt-in**: unassigned agents stay autonomous; it engages once an operator assigns a tier.
  - **Earned promotion** is suggested from clean history (days active + volume + zero incidents). A **circuit breaker** auto-demotes/suspends: any tampered event → suspend; ≥3 recent incidents → demote; tight action loop in one run → demote; volume spike vs baseline → flag.
  - "warg-native conditions" (reversibility/run/integrity/baseline-aware) are enforced **inline** (tier baseline) or via the **breaker** — they are *not* editable numeric policy rules.
  - Tier changes are stored as accountable `trust_assignment` events under a `__governance__` agent (so the trust ladder is itself auditable).
- **Rules** (`/console/governance/rules`): a Stripe-Radar-style ruleset. Each row = one plain-language sentence + verdict badge + scope (all agents / one agent) + live "fired N this week" sparkline. **Drag to reorder** (priority); toggle on/off; duplicate; delete. The guided drawer composes to the same `Policy` the gateway enforces. Banner reminds: "First match wins."
- **Rule activity** (`/console/governance/activity`): replay/stats of which rules fired (where `alert`/`log` outcomes surface).

### Recover — Reversibility (its own pillar, `/console/reversibility`)
Leads with the capability, then the proof:
- **Reversibility ratio** + **execution coverage** + **action space by class**: each `action_type` is classified `idempotent | reversible | compensable | pivot | irreversible`; editable inline via "Edit rules."
- **Recent reversals** (below): live log of every undo that fired — original action `↩` compensating call, status, links to both events.

### Recover — Integrity (`/console/integrity`)
The deployment's signing key + checkpoint history ("Checkpoint now"), and the named home for **Export evidence** (the same bundle Sheet still reachable from the Activity toolbar). Integrity/export were promoted out of Settings → Security.
- **Where undo is triggered**: the **Evidence panel** (Undo on any event) and the **run timeline** (per-step Undo + "Reverse run"). This page is the reference/log view, not a trigger. The **causal graph** lives on the run timeline.

**Important accuracy point for whoever reads this:** Warg does **not** reach into external systems to undo. `apps/web/lib/reversibility.ts` + `world-state.ts`: it derives a deterministic projection of entity state from the session's recorded events, applies the inverse against **that projection** (with real preconditions that can fail), runs the compensation through the **same policy engine** (so a reversal can itself be blocked/held), and records a new **hash-chained compensation event** linked via `reverses`/`reversed_by`. Undo computes the **causal cone** (the action + its downstream dependents) and reverses in **reverse causal order**, stopping at a pivot or first failure rather than leaving a half-undone cone. (Two UI strings — Reversibility page line ~126 and the Evidence panel's confirm step — say "executes the inverse/real inverse," which slightly overstates this; the docs were corrected to the projection-based wording.)

### Settings
Grouped: **Account** (General, Appearance), **Workspace** (**Connect agents**, **Outbound connectors**, API keys, Security), **Team** (Members, Billing — both marked "Soon"). A sticky toolbar shows the current section name on scroll (e.g. "Connect agents", not a generic "Settings").

- **Connect agents** (`/console/settings/connect`): inbound activation — a centered, live three-step flow for Gateway, MCP, and SDK. Step 1: choose provider + client. Step 2: save provider key (or register MCP server). Step 3: send first request; warg polls until the first governed event lands. References the workspace key; **API keys** is the source of truth for create/rotate/revoke.
- **Outbound connectors** (`/console/settings/connectors`): executors for undo and approval routing (Stripe, GitHub, Shopify, Postgres, Slack, SDK handler, webhook). OAuth one-click via Composio where configured; API-key paste as fallback. The universal MCP card links to `connect?path=mcp`.
- **API keys** (`/console/settings/keys`): workspace keys (`warg_sk_…`), shown once at creation, stored hashed.
- **Security** (`/console/settings/security`): redaction, checkpoints, access posture.

### Marketing product tours (`/product/*`)
Four pillar pages on the public site — Monitor, Governance, Reversibility, Integrity — built as sub-feature tours from real console components. Screen.studio slots are reserved for mechanism moments (feed streaming, rule firing, undo, chain break). The landing home page is separate.

### Docs (`/docs`, separate Nextra site)
Three-column Supabase-style docs: home with a "What makes Warg different" section (Reversibility, Trust tiers) plus How it works / Connect / Reference; per-topic pages (concepts, gateway, SDK, policies, reversibility, trust-tiers, approvals, auth, api-reference).

## The Evidence panel (cross-cutting, `evidence-panel.tsx`)
Opening any event slides in a forensic record:
- Header: action type as title, agent + timestamp subtitle, status badge, reversibility badge.
- **Verdict line**: Verified / Tampered / Verifying, with a plain-English headline; on tampered, a plain-English body explains *how* (linkage vs content), then the **hash-chain visualization** (prev → this; on tamper, recorded-vs-expected or stored-vs-recomputed).
- "What happened" plain-English summary, full Details (authority, matched policy, reasoning), Inputs/Outcome JSON with copy, identifiers.
- **Undo flow**: Undo → cone preview ("undoing X also reverses N dependents, in this order") → Confirm → records compensation(s). Irreversible actions get a manual-note path.

## Workspaces
Client-side multi-workspace (Supabase-style switcher), stored in `localStorage`, scoping the console's `account_id`. Switching reloads to re-scope all data. Auth/tenancy is the next layer (the schema already threads `account_id` everywhere; v0 reads are open).

## Design system (so changes stay consistent)
Hairline borders; mono + tabular-nums for all data; indigo accent only for active/primary; full-contrast status badges; **no gradients/glow/shadows** (overlay sheets excepted); minimalism; perfect centering; plain technical voice; **no em-dashes**; skeletons not spinners; one calm fade on panel open (no per-field stagger, which reads "AI demo").

## Honest scope (what's real vs recorded)
- **Real**: hash-chain integrity + verification; synchronous fail-open interception in the gateway; transparent provider proxying with encrypted keys; real token-cost tracking; tier baselines + circuit breaker; compensation through the policy engine recorded as linked evidence.
- **Recorded, not externally executed**: reversibility applies inverses to Warg's world-state projection, not your database; approvals don't re-execute the original call.
- **Stubbed/soon**: Members, Billing; real auth/multi-tenant accounts (account_id is threaded but reads are open in v0).

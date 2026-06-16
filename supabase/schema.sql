-- ───────────────────────────────────────────────────────────────────────────
--  FULL SCHEMA (idempotent) — paste-into-SQL-editor fallback
-- ───────────────────────────────────────────────────────────────────────────
--
-- This file is the COMBINED current state of supabase/migrations/*. If your
-- Supabase project is GitHub-connected, the migrations apply automatically on
-- push and you do NOT need this. If auto-apply is not configured, paste this
-- whole file into Supabase → SQL Editor and run it once. It is safe to re-run.

-- ── events: the append-only evidence ledger ──────────────────────────────────
create table if not exists public.events (
  id           uuid        primary key,
  timestamp    timestamptz not null,
  agent_id     text        not null,
  session_id   text        not null,
  action_type  text        not null,
  tool_name    text,
  inputs       jsonb       not null default '{}'::jsonb,
  reasoning    text,
  authority    text        not null,
  outcome      jsonb       not null default '{}'::jsonb,
  status       text        not null,
  metadata     jsonb       not null default '{}'::jsonb,
  prev_hash    text,
  hash         text        not null,
  received_at  timestamptz not null default now(),
  account_id   text        not null default 'default'
);

alter table public.events drop constraint if exists events_status_check;
alter table public.events
  add constraint events_status_check
  check (status in ('completed', 'failed', 'pending', 'blocked'));

alter table public.events
  add column if not exists account_id text not null default 'default';

create index if not exists events_agent_time_idx    on public.events (agent_id, timestamp desc);
create index if not exists events_session_time_idx  on public.events (session_id, timestamp desc);
create index if not exists events_session_hash_idx  on public.events (session_id, hash);
create index if not exists events_status_idx        on public.events (status);
create index if not exists events_account_time_idx  on public.events (account_id, timestamp desc);
create unique index if not exists events_hash_unique_idx on public.events (hash);

-- ── policies: interception rules ─────────────────────────────────────────────
create table if not exists public.policies (
  id           uuid        primary key default gen_random_uuid(),
  account_id   text        not null default 'default',
  action_type  text        not null,
  field        text        not null,
  operator     text        not null check (operator in ('>', '>=', '<', '<=', '==', '!=')),
  threshold    double precision not null,
  mode         text        not null default 'block' check (mode in ('block', 'require_approval')),
  enabled      boolean     not null default true,
  created_at   timestamptz not null default now()
);

create index if not exists policies_account_idx        on public.policies (account_id);
create index if not exists policies_account_action_idx on public.policies (account_id, action_type);

insert into public.policies (account_id, action_type, field, operator, threshold, mode)
select 'default', 'issue_refund', 'amount_usd', '>', 4000, 'block'
where not exists (
  select 1 from public.policies
  where account_id = 'default' and action_type = 'issue_refund' and field = 'amount_usd'
);
-- ───────────────────────────────────────────────────────────────────────────
--  Migration: governance_flows (Governance Canvas)
--
--  Stores the visual GUARDRAIL flows authored in the Governance Canvas. Each row
--  is one flow: a name, an enabled toggle, a monotonically-increasing version,
--  and the React Flow graph (nodes + edges) as JSONB.
--
--  Enforcement does NOT read graphs at evaluation time row-by-row; instead the
--  server compiles each ENABLED flow's graph into the EXISTING policy-rule shape
--  (action_type + field/operator/threshold + mode, plus optional agent scope and
--  ANDed conditions) and feeds those rules into the SAME PolicyEngine the gateway
--  and SDK already use. So this table is authoring state; the policies engine is
--  the single enforcement path.
--
--  Account-scoped via text `account_id` (the slug, like events/policies). RLS
--  mirrors policies: anon may read only the 'default' account; all writes go
--  through the server (service role, which bypasses RLS and scopes explicitly).
--
--  Idempotent. Purely additive.
-- ───────────────────────────────────────────────────────────────────────────

create table if not exists public.governance_flows (
  id          uuid        primary key default gen_random_uuid(),
  account_id  text        not null default 'default',
  name        text        not null default 'Untitled flow',
  enabled     boolean     not null default false,
  version     integer     not null default 1,
  graph       jsonb       not null default '{"nodes":[],"edges":[]}'::jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists governance_flows_account_idx
  on public.governance_flows (account_id);

-- RLS: anon (browser/Realtime) may read only the public demo account; the server
-- uses the service role and scopes by account_id explicitly.
alter table public.governance_flows enable row level security;
do $$
begin
  create policy "anon reads default account governance flows"
    on public.governance_flows for select
    to anon, authenticated
    using (account_id = 'default');
exception when duplicate_object then null;
end $$;
-- ───────────────────────────────────────────────────────────────────────────
--  Migration: reversibility_rules (Reversibility engine — saga taxonomy)
--
--  Classifies each action_type into the saga taxonomy:
--    compensable  — has a defined logical inverse (the compensating action)
--    pivot        — point of no return; committed, undo no longer meaningful
--    irreversible — cannot be undone (external email delivered, payment settled)
--
--  `inverse_action` is the compensating action name for compensable rules
--  (e.g. create_record -> delete_record). Undo never does a DB rollback; it runs
--  the inverse as a fresh, accountable, intercepted event (saga compensation).
--
--  Account-scoped via text account_id (slug), RLS mirrors policies. Seeded with
--  sensible defaults for the demo action types; editable in Settings.
--  Idempotent + additive.
-- ───────────────────────────────────────────────────────────────────────────

create table if not exists public.reversibility_rules (
  id             uuid        primary key default gen_random_uuid(),
  account_id     text        not null default 'default',
  action_type    text        not null,
  classification text        not null check (classification in ('compensable', 'pivot', 'irreversible')),
  inverse_action text,
  note           text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (account_id, action_type)
);

create index if not exists reversibility_rules_account_idx
  on public.reversibility_rules (account_id);

-- Sensible defaults for the demo action types (account 'default').
insert into public.reversibility_rules (account_id, action_type, classification, inverse_action, note) values
  ('default', 'create_record',    'compensable',  'delete_record',    'Delete the record that was created.'),
  ('default', 'delete_record',    'compensable',  'create_record',    'Recreate the deleted record from captured fields.'),
  ('default', 'update_record',    'compensable',  'update_record',    'Restore the previous field values when captured.'),
  ('default', 'issue_refund',     'compensable',  'charge',           'Re-charge the customer to reverse the refund.'),
  ('default', 'charge',           'compensable',  'issue_refund',     'Refund the charge.'),
  ('default', 'add_to_list',      'compensable',  'remove_from_list', 'Remove the item that was added.'),
  ('default', 'remove_from_list', 'compensable',  'add_to_list',      'Re-add the item that was removed.'),
  ('default', 'place_order',      'pivot',        null,               'Order placement is the point of no return.'),
  ('default', 'send_email',       'irreversible', null,               'External email already delivered; cannot be unsent.'),
  ('default', 'settle_payment',   'irreversible', null,               'Settled payment cannot be reversed automatically.')
on conflict (account_id, action_type) do nothing;

alter table public.reversibility_rules enable row level security;
do $$
begin
  create policy "anon reads default account reversibility rules"
    on public.reversibility_rules for select
    to anon, authenticated
    using (account_id = 'default');
exception when duplicate_object then null;
end $$;
-- ───────────────────────────────────────────────────────────────────────────
--  Migration: atomic per-session append (fork-proof hash chain)
--
--  Serializes appends to a single session and guards against forking the chain
--  (two writers chaining off the same head). Hashing stays in the app; the DB
--  only guarantees append ordering. Returns FALSE when the slot is taken so the
--  caller can re-read the head and retry. See lib/store.ts appendToSession.
-- ───────────────────────────────────────────────────────────────────────────
create or replace function public.append_batch(
  p_session_id    text,
  p_expected_prev text,
  p_rows          jsonb
) returns boolean
language plpgsql
as $$
declare
  r jsonb;
begin
  perform pg_advisory_xact_lock(hashtext(p_session_id));

  if exists (
    select 1 from public.events
    where session_id = p_session_id
      and prev_hash is not distinct from p_expected_prev
      and hash <> coalesce(p_rows->0->>'hash', '')
  ) then
    return false;
  end if;

  for r in select value from jsonb_array_elements(p_rows) loop
    insert into public.events (
      id, timestamp, agent_id, session_id, action_type, tool_name,
      inputs, reasoning, authority, outcome, status, metadata,
      prev_hash, hash, account_id
    ) values (
      (r->>'id')::uuid,
      (r->>'timestamp')::timestamptz,
      r->>'agent_id',
      r->>'session_id',
      r->>'action_type',
      r->>'tool_name',
      coalesce(r->'inputs', '{}'::jsonb),
      r->>'reasoning',
      r->>'authority',
      coalesce(r->'outcome', '{}'::jsonb),
      r->>'status',
      coalesce(r->'metadata', '{}'::jsonb),
      r->>'prev_hash',
      r->>'hash',
      coalesce(r->>'account_id', 'default')
    )
    on conflict (hash) do nothing;
  end loop;

  return true;
end;
$$;
-- ───────────────────────────────────────────────────────────────────────────
--  Migration: connector_credentials (built-in compensation executors)
--
--  Phase 1 of the Compensation Executor: built-in connectors (Stripe first)
--  act on real external systems when an undo is confirmed. We store ONLY the
--  AES-256-GCM ciphertext of the restricted key (see apps/web/lib/crypto.ts)
--  plus a last-4 hint for the console. Never plaintext, never anon-readable.
--
--  One credential per (account, provider): saving again upserts.
--  RLS on with NO anon policy → only the server (service role) can read.
-- ───────────────────────────────────────────────────────────────────────────

create table if not exists public.connector_credentials (
  id                    uuid        primary key default gen_random_uuid(),
  account_id            uuid        not null references public.accounts (id) on delete cascade,
  provider              text        not null,            -- 'stripe' (GitHub/Slack later)
  encrypted_credentials text        not null,            -- base64(IV | GCM tag | ciphertext)
  key_hint              text        not null,            -- last 4 chars, console display only
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (account_id, provider)
);

create index if not exists connector_credentials_account_idx
  on public.connector_credentials (account_id);

-- Deny all anon/authenticated access; service role bypasses RLS.
alter table public.connector_credentials enable row level security;
-- ───────────────────────────────────────────────────────────────────────────
--  Migration: compensation_endpoints (webhook executor config)
--
--  The webhook executor POSTs the CompensationContext to a customer endpoint,
--  HMAC-SHA256 signed (x-warg-signature) with a per-account signing secret.
--  Only the AES-256-GCM ciphertext of the secret is stored, plus a last-4
--  hint for the console. One endpoint per account (upsert on save).
--
--  RLS on with NO anon policy → only the server (service role) can read.
-- ───────────────────────────────────────────────────────────────────────────

create table if not exists public.compensation_endpoints (
  id                       uuid        primary key default gen_random_uuid(),
  account_id               uuid        not null references public.accounts (id) on delete cascade,
  url                      text        not null,
  encrypted_signing_secret text        not null,   -- base64(IV | GCM tag | ciphertext)
  secret_hint              text        not null,   -- last 4 chars, console display only
  enabled                  boolean     not null default true,
  created_at               timestamptz not null default now(),
  unique (account_id)
);

-- Deny all anon/authenticated access; service role bypasses RLS.
alter table public.compensation_endpoints enable row level security;
-- ───────────────────────────────────────────────────────────────────────────
--  Migration: compensation_jobs (SDK executor job queue)
--
--  The SDK executor is asynchronous: when an undo's inverse should run inside
--  the customer's runtime, warg enqueues a job here; the SDK's lazy poller
--  claims it (GET /api/compensations/pending), runs the registered handler,
--  and reports back (POST /api/compensations/:id/result).
--
--  STRUCTURAL IDEMPOTENCY: the UNIQUE index on idempotency_key
--  (compensate:<original_event_id>) makes double-execution impossible at the
--  database level — a second undo of the same event lands on the same row.
--
--  claim_compensation_jobs() is the atomic claim: a single UPDATE over
--  FOR UPDATE SKIP LOCKED rows, so two concurrent pollers can never claim the
--  same job.
-- ───────────────────────────────────────────────────────────────────────────

create table if not exists public.compensation_jobs (
  id                       uuid        primary key default gen_random_uuid(),
  account_id               text        not null,   -- account slug (matches events.account_id)
  agent_id                 text        not null,
  session_id               text        not null,
  original_event_id        text        not null,
  compensation_descriptor  jsonb       not null,   -- { action_type, inputs, original, cone_root }
  idempotency_key          text        not null,
  status                   text        not null default 'pending'
                           check (status in ('pending','claimed','executed','failed','expired')),
  result                   jsonb,
  claimed_at               timestamptz,
  created_at               timestamptz not null default now()
);

create unique index if not exists compensation_jobs_idempotency_idx
  on public.compensation_jobs (idempotency_key);

create index if not exists compensation_jobs_claim_idx
  on public.compensation_jobs (account_id, agent_id, status, created_at);

-- Deny all anon/authenticated access; service role bypasses RLS.
alter table public.compensation_jobs enable row level security;

-- Atomic claim: pick up to p_limit pending jobs for one agent and flip them to
-- 'claimed' in a single statement. SKIP LOCKED guarantees one winner per job
-- under concurrent pollers.
create or replace function public.claim_compensation_jobs(
  p_account text,
  p_agent   text,
  p_limit   int default 5
) returns setof public.compensation_jobs
language sql
as $$
  update public.compensation_jobs j
     set status = 'claimed', claimed_at = now()
   where j.id in (
     select id
       from public.compensation_jobs
      where account_id = p_account
        and agent_id   = p_agent
        and status     = 'pending'
      order by created_at
      limit p_limit
        for update skip locked
   )
  returning j.*;
$$;
-- ───────────────────────────────────────────────────────────────────────────
--  Migration: sdk_runtimes (serverless-safe SDK runtime presence)
--
--  Phase 1 tracked live compensation pollers in process memory, which breaks
--  on serverless: the poll may land on one instance and the undo on another.
--  This table is the durable source of truth. The pending-jobs poll upserts
--  last_seen_at on every poll; executor matching and the Connectors page
--  treat a runtime as live when last_seen_at is within 30 seconds. The
--  in-memory registry remains only a same-instance fast path.
-- ───────────────────────────────────────────────────────────────────────────

create table if not exists public.sdk_runtimes (
  account_id    text        not null,   -- account slug (matches compensation_jobs)
  agent_id      text        not null,
  action_types  jsonb       not null default '[]'::jsonb,
  last_seen_at  timestamptz not null default now(),
  primary key (account_id, agent_id)
);

create index if not exists sdk_runtimes_seen_idx
  on public.sdk_runtimes (account_id, last_seen_at desc);

-- Deny all anon/authenticated access; service role bypasses RLS.
alter table public.sdk_runtimes enable row level security;
-- ───────────────────────────────────────────────────────────────────────────
--  Migration: mcp_servers (the MCP door)
--
--  Any MCP server registered here can be placed behind warg's MCP proxy
--  (/api/mcp/<slug>): every tools/call is policy-checked before forwarding,
--  recorded as a hash-chained event, and reversible through the executor
--  layer. Upstream auth (bearer token or header map) is stored only as
--  AES-256-GCM ciphertext (see apps/web/lib/crypto.ts) with a last-4 hint.
--
--  RLS on with NO anon policy → only the server (service role) can read.
-- ───────────────────────────────────────────────────────────────────────────

create table if not exists public.mcp_servers (
  id                  uuid        primary key default gen_random_uuid(),
  account_id          text        not null,   -- account slug (matches events.account_id)
  slug                text        not null,   -- url-safe; /api/mcp/<slug>
  name                text        not null,
  upstream_url        text        not null,
  encrypted_auth      text,                   -- base64(IV | GCM tag | ciphertext) or null
  auth_hint           text,                   -- last 4 chars, console display only
  default_agent_id    text,
  record_full_traffic boolean     not null default false,
  hold_window_seconds int         not null default 50,
  enabled             boolean     not null default true,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (account_id, slug)
);

create index if not exists mcp_servers_account_idx
  on public.mcp_servers (account_id);

-- Deny all anon/authenticated access; service role bypasses RLS.
alter table public.mcp_servers enable row level security;

-- The MCP executor: a reversibility rule can declare that its inverse runs as
-- a tool call through a registered MCP server. Shape:
--   { "server": "<slug>", "tool": "<name>", "argsTemplate": { ... } }
-- argsTemplate maps inverse-call inputs from the original event
-- ("$.inputs.<key>" / "$.outcome.<key>" references or literal values).
alter table public.reversibility_rules
  add column if not exists inverse_tool jsonb;
-- ───────────────────────────────────────────────────────────────────────────
--  Migration: approval_grants (approve-then-retry on every door)
--
--  An approval decision does not re-execute the held call (warg never owns
--  the agent); it ARMS a grant. When the agent retries the same call (same
--  tool name + arguments + agent, hashed into a fingerprint), the door
--  consumes the grant atomically and lets that one call through the
--  require_approval rule. The UNIQUE index on approval_event_id and the
--  single-statement armed -> consumed transition make double execution
--  structurally impossible.
--
--  consume_approval_grant() is the atomic consume: one UPDATE that only
--  succeeds while the grant is still armed and unexpired; concurrent retries
--  get exactly one winner.
-- ───────────────────────────────────────────────────────────────────────────

create table if not exists public.approval_grants (
  id                 uuid        primary key default gen_random_uuid(),
  account_id         text        not null,   -- account slug (matches events.account_id)
  approval_event_id  text        not null,   -- the held (pending) event this grant resolves
  agent_id           text        not null,
  fingerprint        text        not null,   -- sha256(canonical tool name + arguments + agent_id)
  status             text        not null default 'armed'
                     check (status in ('armed','consumed','expired')),
  armed_at           timestamptz not null default now(),
  expires_at         timestamptz not null,
  consumed_event_id  text,
  created_at         timestamptz not null default now()
);

create unique index if not exists approval_grants_approval_idx
  on public.approval_grants (approval_event_id);

create index if not exists approval_grants_match_idx
  on public.approval_grants (account_id, agent_id, fingerprint, status);

-- Deny all anon/authenticated access; service role bypasses RLS.
alter table public.approval_grants enable row level security;

-- Atomic consume: flip exactly one armed, unexpired, matching grant to
-- 'consumed'. Concurrent retries race on the row lock; one wins, the rest
-- see zero rows and fall back to the normal require_approval path.
create or replace function public.consume_approval_grant(
  p_account     text,
  p_agent       text,
  p_fingerprint text,
  p_consumed_by text default null
) returns setof public.approval_grants
language sql
as $$
  update public.approval_grants g
     set status = 'consumed', consumed_event_id = p_consumed_by
   where g.id = (
     select id
       from public.approval_grants
      where account_id  = p_account
        and agent_id    = p_agent
        and fingerprint = p_fingerprint
        and status      = 'armed'
        and expires_at  > now()
      order by armed_at
      limit 1
        for update skip locked
   )
  returning g.*;
$$;

-- ───────────────────────────────────────────────────────────────────────────
--  Migration: signing_keys + integrity_checkpoints (Phase 4, evidence pack)
--
--  signing_keys: the deployment's Ed25519 keypair, generated once when
--  WARG_SIGNING_KEY is not set. Only the AES-256-GCM ciphertext of the seed
--  is stored (apps/web/lib/crypto.ts); the public key is not a secret. One
--  active key per deployment (newest row wins). The key signs decision and
--  compensation receipts, checkpoints, and export manifests.
--
--  integrity_checkpoints: periodic signed snapshots. root_hash is the Merkle
--  root over the latest event hash of every session in the account (sorted
--  by session_id; see apps/web/lib/merkle.ts). With WARG_ANCHOR_URL set, the
--  signed checkpoint JSON is POSTed to an external append-only location;
--  publish_status records the outcome. Without an external anchor target a
--  checkpoint proves internal consistency, not independence.
-- ───────────────────────────────────────────────────────────────────────────

create table if not exists public.signing_keys (
  key_id         text        primary key,           -- short hash of the public key
  encrypted_seed text        not null,              -- base64(IV | GCM tag | ciphertext) of the 32-byte seed
  public_key     text        not null,              -- base64 raw Ed25519 public key (not secret)
  created_at     timestamptz not null default now()
);

-- Deny all anon/authenticated access; service role bypasses RLS.
alter table public.signing_keys enable row level security;

create table if not exists public.integrity_checkpoints (
  id             uuid        primary key default gen_random_uuid(),
  account_id     text        not null,              -- account slug (matches events.account_id)
  created_at     timestamptz not null default now(),
  root_hash      text        not null,              -- Merkle root over session head hashes
  session_count  integer     not null,
  event_count    integer     not null,
  key_id         text        not null,
  sig            text        not null,              -- Ed25519 over the canonicalized checkpoint payload
  published      boolean     not null default false,
  publish_status text                                -- e.g. 'HTTP 200', 'unreachable', 'no anchor configured'
);

create index if not exists integrity_checkpoints_account_idx
  on public.integrity_checkpoints (account_id, created_at desc);

alter table public.integrity_checkpoints enable row level security;

-- Session heads for one account: the latest event hash + event count of every
-- session, in one round trip (the checkpoint builder sorts by session_id).
create or replace function public.session_heads(p_account text)
returns table (session_id text, head_hash text, event_count bigint)
language sql
stable
as $$
  select distinct on (e.session_id)
         e.session_id,
         e.hash as head_hash,
         count(*) over (partition by e.session_id) as event_count
    from public.events e
   where e.account_id = p_account
   order by e.session_id, e.timestamp desc;
$$;

-- ───────────────────────────────────────────────────────────────────────────
--  Redaction config + per-rule fail-closed (Phase 6)
--
--  Redaction runs in the recording helper BEFORE hashing, so only redacted
--  evidence is ever stored. This table holds configuration, never values.
--  policies.on_error is the per-rule failure mode (NULL/'open' = fail-open
--  invariant; 'closed' blocks if that rule's evaluation throws). Per-agent
--  fail_mode rides on the trust_assignment event outcome (no schema change).
-- ───────────────────────────────────────────────────────────────────────────

create table if not exists public.redaction_config (
  account_id  text        primary key,
  config      jsonb       not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);

alter table public.redaction_config enable row level security;

alter table public.policies
  add column if not exists on_error text
  check (on_error is null or on_error in ('open', 'closed'));

-- Session intent (Phase 7 — intent drift). Optional declared goal per session,
-- stored as session metadata (NOT an event field; the event schema is frozen).
create table if not exists public.session_intent (
  account_id  text        not null,
  session_id  text        not null,
  intent      text        not null,
  created_at  timestamptz not null default now(),
  primary key (account_id, session_id)
);

alter table public.session_intent enable row level security;

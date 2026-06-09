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

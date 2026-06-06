-- ╔════════════════════════════════════════════════════════════════════════╗
-- ║  PENDING MIGRATIONS — paste this whole file into the Supabase SQL editor ║
-- ║  (Dashboard → SQL Editor → New query → paste → Run).                     ║
-- ║                                                                          ║
-- ║  Project: qxtmsyfhgickextjtcex                                           ║
-- ║  These three migrations are NOT yet applied (verified against live DB).  ║
-- ║  Order matters: 0608 → 0609 → 0610. All additive + idempotent; safe to   ║
-- ║  re-run.                                                                 ║
-- ╚════════════════════════════════════════════════════════════════════════╝


-- ════════════════════════════════════════════════════════════════════════
--  1/3 — 20260608000000_policies_updated_at.sql
--  Adds policies.updated_at (edit auditing for UI-managed rules).
-- ════════════════════════════════════════════════════════════════════════

alter table public.policies
  add column if not exists updated_at timestamptz not null default now();


-- ════════════════════════════════════════════════════════════════════════
--  2/3 — 20260609000000_accounts_api_keys.sql
--  Adds accounts + api_keys tables, indexes, and account-scoped RLS.
-- ════════════════════════════════════════════════════════════════════════

create table if not exists public.accounts (
  id          uuid        primary key default gen_random_uuid(),
  slug        text        not null unique,
  name        text        not null,
  created_at  timestamptz not null default now()
);

insert into public.accounts (slug, name)
  values ('default', 'Default Workspace')
  on conflict (slug) do nothing;
insert into public.accounts (slug, name)
  values ('acme', 'Acme Robotics')
  on conflict (slug) do nothing;

create table if not exists public.api_keys (
  id           uuid        primary key default gen_random_uuid(),
  account_id   uuid        not null references public.accounts (id) on delete cascade,
  key_hash     text        not null,
  key_prefix   text        not null,
  label        text,
  created_at   timestamptz not null default now(),
  last_used_at timestamptz,
  revoked      boolean     not null default false
);

create index if not exists api_keys_key_hash_idx on public.api_keys (key_hash);
create index if not exists api_keys_account_idx   on public.api_keys (account_id);

create index if not exists events_account_time_agent_idx
  on public.events (account_id, timestamp desc, agent_id);

-- RLS — strict account isolation on the public (anon/realtime) path. The server
-- uses the service role (bypasses RLS), so the API is unaffected.
alter table public.events enable row level security;
drop policy if exists "anon and authenticated can read events" on public.events;
do $$
begin
  create policy "anon reads default account events"
    on public.events for select
    to anon, authenticated
    using (account_id = 'default');
exception when duplicate_object then null;
end $$;

alter table public.policies enable row level security;
do $$
begin
  create policy "anon reads default account policies"
    on public.policies for select
    to anon, authenticated
    using (account_id = 'default');
exception when duplicate_object then null;
end $$;

-- api_keys: NEVER readable by anon/authenticated (no policy = deny).
alter table public.api_keys enable row level security;

alter table public.accounts enable row level security;
do $$
begin
  create policy "anon reads accounts"
    on public.accounts for select
    to anon, authenticated
    using (true);
exception when duplicate_object then null;
end $$;


-- ════════════════════════════════════════════════════════════════════════
--  3/3 — 20260610000000_autoprovision_keys.sql
--  Auto-provisions a default API key per account (trigger + one-time backfill).
--  Stores ONLY hash + prefix; the SQL-generated raw is discarded.
-- ════════════════════════════════════════════════════════════════════════

create extension if not exists pgcrypto with schema extensions;

create or replace function public.provision_default_api_key()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  raw text := 'warg_sk_' || encode(gen_random_bytes(24), 'hex');
begin
  insert into public.api_keys (account_id, key_hash, key_prefix, label)
  values (new.id, encode(digest(raw, 'sha256'), 'hex'), left(raw, 12), 'Default key');
  return new;
end;
$$;

drop trigger if exists accounts_provision_default_key on public.accounts;
create trigger accounts_provision_default_key
  after insert on public.accounts
  for each row execute function public.provision_default_api_key();

with needing as (
  select a.id,
         'warg_sk_' || encode(extensions.gen_random_bytes(24), 'hex') as raw
  from public.accounts a
  where not exists (
    select 1 from public.api_keys k
    where k.account_id = a.id and k.revoked = false
  )
)
insert into public.api_keys (account_id, key_hash, key_prefix, label)
select id,
       encode(extensions.digest(raw, 'sha256'), 'hex'),
       left(raw, 12),
       'Default key'
from needing;


-- ── governance_flows (Governance Canvas) ─────────────────────────────────────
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


-- ── reversibility_rules (Reversibility engine) ───────────────────────────────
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

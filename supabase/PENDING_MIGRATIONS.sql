-- ╔════════════════════════════════════════════════════════════════════════╗
-- ║  PENDING MIGRATIONS — paste this whole file into the Supabase SQL editor ║
-- ║  (Dashboard → SQL Editor → New query → paste → Run).                     ║
-- ║                                                                          ║
-- ║  Project: qxtmsyfhgickextjtcex                                           ║
-- ║  Verified against the live DB on 2026-06-08:                             ║
-- ║    • updated_at, reversibility_rules table, accounts, api_keys → APPLIED  ║
-- ║    • provider_keys table (gateway forwarding credentials)      → MISSING  ║
-- ║    • reversibility taxonomy (idempotent/reversible rows)       → MISSING  ║
-- ║    • policies guardrail columns (priority/outcome/...)         → MISSING  ║
-- ║  Run top-to-bottom. Additive + idempotent; safe to re-run.               ║
-- ╚════════════════════════════════════════════════════════════════════════╝


-- ════════════════════════════════════════════════════════════════════════
--  0/2 — 20260611000000_provider_keys.sql
--  The gateway forwards LLM calls to the real provider on the customer's
--  behalf, so it stores the AES-256-GCM ciphertext of their provider key
--  (never plaintext). Required for live gateway forwarding + the Costs view.
-- ════════════════════════════════════════════════════════════════════════

create table if not exists public.provider_keys (
  id            uuid        primary key default gen_random_uuid(),
  account_id    uuid        not null references public.accounts (id) on delete cascade,
  provider      text        not null,
  encrypted_key text        not null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (account_id, provider)
);

create index if not exists provider_keys_account_idx
  on public.provider_keys (account_id);

alter table public.provider_keys enable row level security;


-- ════════════════════════════════════════════════════════════════════════
--  1/2 — 20260615000000_reversibility_taxonomy.sql
--  Widens classification to I/R/K/X (+ pivot) and seeds read-only rules.
-- ════════════════════════════════════════════════════════════════════════

alter table public.reversibility_rules
  drop constraint if exists reversibility_rules_classification_check;
alter table public.reversibility_rules
  add constraint reversibility_rules_classification_check
  check (classification in ('idempotent', 'reversible', 'compensable', 'pivot', 'irreversible'));

update public.reversibility_rules
  set classification = 'reversible', updated_at = now()
  where account_id = 'default'
    and classification = 'compensable'
    and action_type in ('create_record', 'delete_record', 'update_record', 'add_to_list', 'remove_from_list');

insert into public.reversibility_rules (account_id, action_type, classification, inverse_action, note) values
  ('default', 'search',     'idempotent', null, 'Read-only query — no state changed, nothing to undo.'),
  ('default', 'lookup',     'idempotent', null, 'Read-only lookup — no state changed, nothing to undo.'),
  ('default', 'get_record', 'idempotent', null, 'Read-only fetch — no state changed, nothing to undo.')
on conflict (account_id, action_type) do nothing;


-- ════════════════════════════════════════════════════════════════════════
--  2/2 — 20260616000000_policy_guardrails.sql
--  Extends `policies` into a Stripe-Radar-style ruleset (fixes the
--  "column policies.priority does not exist" error).
-- ════════════════════════════════════════════════════════════════════════

alter table public.policies
  add column if not exists outcome    text;
alter table public.policies
  add column if not exists agent_id   text;
alter table public.policies
  add column if not exists conditions jsonb not null default '[]'::jsonb;
alter table public.policies
  add column if not exists priority   integer not null default 0;
alter table public.policies
  add column if not exists label      text;

-- Backfill the verdict from the legacy mode, then lock in the default + check.
update public.policies set outcome = mode where outcome is null;

alter table public.policies
  alter column outcome set default 'block';
alter table public.policies
  alter column outcome set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'policies_outcome_check'
  ) then
    alter table public.policies
      add constraint policies_outcome_check
      check (outcome in ('block', 'require_approval', 'alert', 'log', 'allow'));
  end if;
end $$;

-- A no-condition rule (fires on every call to an action) stores an empty field.
alter table public.policies
  alter column field drop not null;

-- Order rules deterministically: priority first, then recency.
create index if not exists policies_account_priority_idx
  on public.policies (account_id, priority, created_at desc);

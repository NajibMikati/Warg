-- ───────────────────────────────────────────────────────────────────────────
--  Migration: accounts + api_keys (multi-tenancy foundation)
--
--  Adds real accounts and per-account API keys, plus account-scoped RLS so data
--  never leaks across accounts on the public (anon) path. Purely additive to the
--  existing schema: events/policies keep their text `account_id` (default
--  'default'); we only attribute new rows to the right account at ingest time.
--
--  KEY SECURITY: we store only the SHA-256 HASH of each key, never the raw key.
--  The raw key is shown to the operator exactly once at creation.
--
--  AGENT-COUNT-AGNOSTIC: nothing here limits how many agent_ids an account may
--  use. One key can send for arbitrarily many distinct agents; the account owns
--  them all. Indexes include agent_id so per-agent filtering scales.
--
--  Idempotent where practical. No destructive edits to existing tables/data.
-- ───────────────────────────────────────────────────────────────────────────

-- 1. Accounts ────────────────────────────────────────────────────────────────
create table if not exists public.accounts (
  id          uuid        primary key default gen_random_uuid(),
  slug        text        not null unique,   -- the value stored in events/policies.account_id
  name        text        not null,
  created_at  timestamptz not null default now()
);

-- Keep the existing 'default' account working, and seed one real pilot account.
insert into public.accounts (slug, name)
  values ('default', 'Default Workspace')
  on conflict (slug) do nothing;
insert into public.accounts (slug, name)
  values ('acme', 'Acme Robotics')
  on conflict (slug) do nothing;

-- 2. API keys ─────────────────────────────────────────────────────────────────
create table if not exists public.api_keys (
  id           uuid        primary key default gen_random_uuid(),
  account_id   uuid        not null references public.accounts (id) on delete cascade,
  key_hash     text        not null,         -- SHA-256 hex of the raw key
  key_prefix   text        not null,         -- short, non-secret display prefix
  label        text,
  created_at   timestamptz not null default now(),
  last_used_at timestamptz,
  revoked      boolean     not null default false
);

create index if not exists api_keys_key_hash_idx on public.api_keys (key_hash);
create index if not exists api_keys_account_idx   on public.api_keys (account_id);

-- 3. Events index: (account_id, timestamp, agent_id) — agent_id last so we can
--    list an account's feed newest-first AND filter/group by any of its (many)
--    agents without a full scan.
create index if not exists events_account_time_agent_idx
  on public.events (account_id, timestamp desc, agent_id);

-- 4. RLS — strict account isolation on the public (anon/realtime) path. The
--    server uses the service role, which BYPASSES RLS, so the API (which filters
--    by account_id explicitly) is unaffected. These policies only constrain the
--    browser's anon key (used for the live Realtime feed).

-- 4a. events: replace the previous permissive "read everything" policy with one
--     that only exposes the public demo account to anon clients.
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

-- 4b. policies: the browser never reads this table directly (it goes through the
--     server), so anon only ever needs the default account, if anything.
alter table public.policies enable row level security;
do $$
begin
  create policy "anon reads default account policies"
    on public.policies for select
    to anon, authenticated
    using (account_id = 'default');
exception when duplicate_object then null;
end $$;

-- 4c. api_keys: NEVER readable by anon/authenticated (no policy = deny). Only the
--     service role (server) can read key hashes. RLS on with no SELECT policy.
alter table public.api_keys enable row level security;

-- 4d. accounts: names are not sensitive; allow anon read (e.g. an account picker).
alter table public.accounts enable row level security;
do $$
begin
  create policy "anon reads accounts"
    on public.accounts for select
    to anon, authenticated
    using (true);
exception when duplicate_object then null;
end $$;

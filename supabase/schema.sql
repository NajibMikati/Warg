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

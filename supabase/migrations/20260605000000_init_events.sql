-- ───────────────────────────────────────────────────────────────────────────
--  Migration: init events ledger
--  Idempotent: safe whether or not the table already exists from schema.sql.
-- ───────────────────────────────────────────────────────────────────────────
--
-- One row per canonical AgentEvent (see packages/core/src/schema.ts). The hash
-- chain is verified by the API + integrity module; this table is the durable
-- evidence store. `status` allows the additive "blocked" value used by the
-- policy/interception feature.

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
  received_at  timestamptz not null default now()
);

-- Allow the four canonical statuses. Drop+recreate the constraint idempotently
-- so existing tables (which may have only allowed 3 statuses) gain "blocked".
alter table public.events drop constraint if exists events_status_check;
alter table public.events
  add constraint events_status_check
  check (status in ('completed', 'failed', 'pending', 'blocked'));

create index if not exists events_agent_time_idx
  on public.events (agent_id, timestamp desc);
create index if not exists events_session_time_idx
  on public.events (session_id, timestamp desc);
create index if not exists events_session_hash_idx
  on public.events (session_id, hash);
create index if not exists events_status_idx
  on public.events (status);
create unique index if not exists events_hash_unique_idx
  on public.events (hash);

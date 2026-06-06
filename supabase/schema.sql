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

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

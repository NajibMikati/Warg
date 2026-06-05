-- ───────────────────────────────────────────────────────────────────────────
--  Migration: policies (interception rules)
-- ───────────────────────────────────────────────────────────────────────────
--
-- One row per interception rule. v0 supports a single rule TYPE: a numeric input
-- field compared to a threshold (e.g. block issue_refund when amount_usd > 4000).
--   • action_type → the tool/action name the rule applies to (matched by the SDK
--     against the specific tool being invoked).
--   • field/operator/threshold → the numeric condition.
--   • mode → 'block' (fully implemented) or 'require_approval' (stubbed: the
--     action is held and recorded with status 'pending').
-- account_id defaults to 'default' for the same forward-compatibility as events.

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

create index if not exists policies_account_idx
  on public.policies (account_id);
create index if not exists policies_account_action_idx
  on public.policies (account_id, action_type);

-- Seed a demonstrable rule for the default account (idempotent): block any
-- issue_refund over $4,000 — the exact rule the first-milestone demo trips.
insert into public.policies (account_id, action_type, field, operator, threshold, mode)
select 'default', 'issue_refund', 'amount_usd', '>', 4000, 'block'
where not exists (
  select 1 from public.policies
  where account_id = 'default' and action_type = 'issue_refund' and field = 'amount_usd'
);

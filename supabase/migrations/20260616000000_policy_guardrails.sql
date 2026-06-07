-- ─────────────────────────────────────────────────────────────────────────
--  GUARDRAIL RULES — extend `policies` into a Stripe-Radar-style ruleset
-- ─────────────────────────────────────────────────────────────────────────
--
-- The Governance area now ships a flat, top-down ruleset (no flow canvas).
-- Each rule renders as a plain-language sentence + a verdict, and is enforced
-- by the SAME PolicyEngine. These additive columns carry the richer model:
--
--   • outcome    — the verdict badge: block / require_approval / alert / log /
--                  allow. Only block/require_approval/allow steer the gateway;
--                  alert/log are observational (Activity only). `mode` is kept
--                  for backward compatibility and mirrors block/require_approval.
--   • agent_id   — optional scope (NULL = all agents).
--   • conditions — extra ANDed numeric conditions (maps to Policy.all[]).
--   • priority   — top-down evaluation order (lower fires first).
--   • label      — optional human name shown in Activity / stats.
--
-- All additive + idempotent: existing rows keep working, and reads degrade
-- gracefully if this hasn't applied yet (the app falls back to `mode`).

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
-- The existing NOT NULL on field still holds ('' is not null).
alter table public.policies
  alter column field drop not null;

-- Order rules deterministically: priority first, then recency.
create index if not exists policies_account_priority_idx
  on public.policies (account_id, priority, created_at desc);

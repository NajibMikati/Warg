-- ───────────────────────────────────────────────────────────────────────────
--  Migration: add tenancy scope (account_id) to events
-- ───────────────────────────────────────────────────────────────────────────
--
-- Structure for future auth / multi-tenancy WITHOUT a rewrite. Today everything
-- is account_id = 'default'. The SDK stamps account_id into event metadata; the
-- API projects it into this column so we can filter/scope efficiently and add
-- real accounts later (Principle #3). Additive and non-destructive.

alter table public.events
  add column if not exists account_id text not null default 'default';

create index if not exists events_account_time_idx
  on public.events (account_id, timestamp desc);

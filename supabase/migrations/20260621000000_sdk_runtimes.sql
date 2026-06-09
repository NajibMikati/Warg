-- ───────────────────────────────────────────────────────────────────────────
--  Migration: sdk_runtimes (serverless-safe SDK runtime presence)
--
--  Phase 1 tracked live compensation pollers in process memory, which breaks
--  on serverless: the poll may land on one instance and the undo on another.
--  This table is the durable source of truth. The pending-jobs poll upserts
--  last_seen_at on every poll; executor matching and the Connectors page
--  treat a runtime as live when last_seen_at is within 30 seconds. The
--  in-memory registry remains only a same-instance fast path.
-- ───────────────────────────────────────────────────────────────────────────

create table if not exists public.sdk_runtimes (
  account_id    text        not null,   -- account slug (matches compensation_jobs)
  agent_id      text        not null,
  action_types  jsonb       not null default '[]'::jsonb,
  last_seen_at  timestamptz not null default now(),
  primary key (account_id, agent_id)
);

create index if not exists sdk_runtimes_seen_idx
  on public.sdk_runtimes (account_id, last_seen_at desc);

-- Deny all anon/authenticated access; service role bypasses RLS.
alter table public.sdk_runtimes enable row level security;

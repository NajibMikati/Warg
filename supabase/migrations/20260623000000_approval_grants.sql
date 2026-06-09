-- ───────────────────────────────────────────────────────────────────────────
--  Migration: approval_grants (approve-then-retry on every door)
--
--  An approval decision does not re-execute the held call (warg never owns
--  the agent); it ARMS a grant. When the agent retries the same call (same
--  tool name + arguments + agent, hashed into a fingerprint), the door
--  consumes the grant atomically and lets that one call through the
--  require_approval rule. The UNIQUE index on approval_event_id and the
--  single-statement armed -> consumed transition make double execution
--  structurally impossible.
--
--  consume_approval_grant() is the atomic consume: one UPDATE that only
--  succeeds while the grant is still armed and unexpired; concurrent retries
--  get exactly one winner.
-- ───────────────────────────────────────────────────────────────────────────

create table if not exists public.approval_grants (
  id                 uuid        primary key default gen_random_uuid(),
  account_id         text        not null,   -- account slug (matches events.account_id)
  approval_event_id  text        not null,   -- the held (pending) event this grant resolves
  agent_id           text        not null,
  fingerprint        text        not null,   -- sha256(canonical tool name + arguments + agent_id)
  status             text        not null default 'armed'
                     check (status in ('armed','consumed','expired')),
  armed_at           timestamptz not null default now(),
  expires_at         timestamptz not null,
  consumed_event_id  text,
  created_at         timestamptz not null default now()
);

create unique index if not exists approval_grants_approval_idx
  on public.approval_grants (approval_event_id);

create index if not exists approval_grants_match_idx
  on public.approval_grants (account_id, agent_id, fingerprint, status);

-- Deny all anon/authenticated access; service role bypasses RLS.
alter table public.approval_grants enable row level security;

-- Atomic consume: flip exactly one armed, unexpired, matching grant to
-- 'consumed'. Concurrent retries race on the row lock; one wins, the rest
-- see zero rows and fall back to the normal require_approval path.
create or replace function public.consume_approval_grant(
  p_account     text,
  p_agent       text,
  p_fingerprint text,
  p_consumed_by text default null
) returns setof public.approval_grants
language sql
as $$
  update public.approval_grants g
     set status = 'consumed', consumed_event_id = p_consumed_by
   where g.id = (
     select id
       from public.approval_grants
      where account_id  = p_account
        and agent_id    = p_agent
        and fingerprint = p_fingerprint
        and status      = 'armed'
        and expires_at  > now()
      order by armed_at
      limit 1
        for update skip locked
   )
  returning g.*;
$$;

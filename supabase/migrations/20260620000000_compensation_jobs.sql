-- ───────────────────────────────────────────────────────────────────────────
--  Migration: compensation_jobs (SDK executor job queue)
--
--  The SDK executor is asynchronous: when an undo's inverse should run inside
--  the customer's runtime, warg enqueues a job here; the SDK's lazy poller
--  claims it (GET /api/compensations/pending), runs the registered handler,
--  and reports back (POST /api/compensations/:id/result).
--
--  STRUCTURAL IDEMPOTENCY: the UNIQUE index on idempotency_key
--  (compensate:<original_event_id>) makes double-execution impossible at the
--  database level — a second undo of the same event lands on the same row.
--
--  claim_compensation_jobs() is the atomic claim: a single UPDATE over
--  FOR UPDATE SKIP LOCKED rows, so two concurrent pollers can never claim the
--  same job.
-- ───────────────────────────────────────────────────────────────────────────

create table if not exists public.compensation_jobs (
  id                       uuid        primary key default gen_random_uuid(),
  account_id               text        not null,   -- account slug (matches events.account_id)
  agent_id                 text        not null,
  session_id               text        not null,
  original_event_id        text        not null,
  compensation_descriptor  jsonb       not null,   -- { action_type, inputs, original, cone_root }
  idempotency_key          text        not null,
  status                   text        not null default 'pending'
                           check (status in ('pending','claimed','executed','failed','expired')),
  result                   jsonb,
  claimed_at               timestamptz,
  created_at               timestamptz not null default now()
);

create unique index if not exists compensation_jobs_idempotency_idx
  on public.compensation_jobs (idempotency_key);

create index if not exists compensation_jobs_claim_idx
  on public.compensation_jobs (account_id, agent_id, status, created_at);

-- Deny all anon/authenticated access; service role bypasses RLS.
alter table public.compensation_jobs enable row level security;

-- Atomic claim: pick up to p_limit pending jobs for one agent and flip them to
-- 'claimed' in a single statement. SKIP LOCKED guarantees one winner per job
-- under concurrent pollers.
create or replace function public.claim_compensation_jobs(
  p_account text,
  p_agent   text,
  p_limit   int default 5
) returns setof public.compensation_jobs
language sql
as $$
  update public.compensation_jobs j
     set status = 'claimed', claimed_at = now()
   where j.id in (
     select id
       from public.compensation_jobs
      where account_id = p_account
        and agent_id   = p_agent
        and status     = 'pending'
      order by created_at
      limit p_limit
        for update skip locked
   )
  returning j.*;
$$;

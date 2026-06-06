-- ───────────────────────────────────────────────────────────────────────────
--  Migration: multi-agent overview aggregation
--
--  An account runs ANY number of agents (a handful or dozens); each one is just
--  a distinct agent_id seen in events — there is no separate registration. The
--  console's new Agents view needs a fast, agent-count-agnostic roll-up of every
--  distinct agent for an account: totals, per-status counts, session count, and
--  last-active time. Doing that with a server-side GROUP BY keeps the list cheap
--  no matter how many agents or events exist (vs. shipping every row to the UI).
--
--  Purely additive — no columns altered, no data touched. Idempotent.
-- ───────────────────────────────────────────────────────────────────────────

-- Lets the GROUP BY (and per-agent scoping in Events/Runs) hit an index instead
-- of scanning. Complements events_account_time_idx and events_agent_session_time_idx.
create index if not exists events_account_agent_time_idx
  on public.events (account_id, agent_id, timestamp desc);

-- One row per distinct agent for the account, newest activity first. Counts are
-- exact and computed in Postgres, so the Agents list scales to any agent count.
-- (Integrity is NOT computed here — it is recomputed from the hash chain by the
--  app via verifyChain, never trusted from a stored flag.)
create or replace function public.account_agents(p_account_id text)
returns table (
  agent_id    text,
  total       bigint,
  completed   bigint,
  failed      bigint,
  blocked     bigint,
  pending     bigint,
  sessions    bigint,
  last_active timestamptz
)
language sql
stable
as $$
  select
    agent_id,
    count(*)                                          as total,
    count(*) filter (where status = 'completed')      as completed,
    count(*) filter (where status = 'failed')         as failed,
    count(*) filter (where status = 'blocked')        as blocked,
    count(*) filter (where status = 'pending')        as pending,
    count(distinct session_id)                        as sessions,
    max(timestamp)                                    as last_active
  from public.events
  where account_id = p_account_id
  group by agent_id
  order by max(timestamp) desc;
$$;

grant execute on function public.account_agents(text) to anon, authenticated, service_role;

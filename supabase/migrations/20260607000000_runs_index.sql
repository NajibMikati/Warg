-- ───────────────────────────────────────────────────────────────────────────
--  Migration: indexes for the Session / Run timeline
--
--  The console's "By run" view groups events by session_id (per agent) and
--  renders each session as an ordered timeline. A composite index on
--  (agent_id, session_id, timestamp) lets the store list an agent's runs and
--  pull a single run's events in time order without a full scan.
--
--  Purely additive — no columns altered, no data touched. Idempotent.
-- ───────────────────────────────────────────────────────────────────────────

create index if not exists events_agent_session_time_idx
  on public.events (agent_id, session_id, timestamp);

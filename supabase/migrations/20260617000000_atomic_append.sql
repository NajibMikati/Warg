-- ───────────────────────────────────────────────────────────────────────────
--  Migration: atomic per-session append (fork-proof hash chain)
--
--  The hash chain is per session_id. Every writer (gateway, ingest, approvals,
--  reversibility, trust) appends with:
--        prev = head(session); hash = H(event, prev); insert
--  Done as separate reads + writes this is a TOCTOU race: two concurrent writers
--  can both read the same head and both append off it, FORKING the chain. The
--  fork later reads back as a "broken linkage" / tampered event even though no
--  one tampered with anything.
--
--  append_batch() closes the race. Under a per-session transaction advisory lock
--  it (1) guards that the chain slot right after p_expected_prev is still empty
--  (no sibling already chained off it), then (2) inserts the pre-sealed row(s).
--  Hashing stays in the app (canonical SHA-256), so verifyChain is unchanged;
--  the DB only guarantees that appends to one session serialize and never fork.
--
--  Returns TRUE when the rows were appended, FALSE when another writer already
--  occupied the slot (the caller should re-read the head and retry).
-- ───────────────────────────────────────────────────────────────────────────

create or replace function public.append_batch(
  p_session_id    text,
  p_expected_prev text,
  p_rows          jsonb
) returns boolean
language plpgsql
as $$
declare
  r jsonb;
begin
  -- Serialize concurrent appends to THIS session for the transaction lifetime.
  -- Different sessions take different locks, so unrelated chains never block.
  perform pg_advisory_xact_lock(hashtext(p_session_id));

  -- Fork guard: the slot immediately after p_expected_prev must be unoccupied.
  -- `is not distinct from` also covers the genesis case (p_expected_prev IS NULL).
  -- A sibling that is exactly our own first row (same hash) is a harmless re-POST,
  -- not a fork, so we ignore it and let `on conflict (hash) do nothing` dedupe.
  if exists (
    select 1 from public.events
    where session_id = p_session_id
      and prev_hash is not distinct from p_expected_prev
      and hash <> coalesce(p_rows->0->>'hash', '')
  ) then
    return false;
  end if;

  for r in select value from jsonb_array_elements(p_rows) loop
    insert into public.events (
      id, timestamp, agent_id, session_id, action_type, tool_name,
      inputs, reasoning, authority, outcome, status, metadata,
      prev_hash, hash, account_id
    ) values (
      (r->>'id')::uuid,
      (r->>'timestamp')::timestamptz,
      r->>'agent_id',
      r->>'session_id',
      r->>'action_type',
      r->>'tool_name',
      coalesce(r->'inputs', '{}'::jsonb),
      r->>'reasoning',
      r->>'authority',
      coalesce(r->'outcome', '{}'::jsonb),
      r->>'status',
      coalesce(r->'metadata', '{}'::jsonb),
      r->>'prev_hash',
      r->>'hash',
      coalesce(r->>'account_id', 'default')
    )
    -- Idempotent on the unique hash index: a re-POSTed identical event is a no-op.
    on conflict (hash) do nothing;
  end loop;

  return true;
end;
$$;

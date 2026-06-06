-- ───────────────────────────────────────────────────────────────────────────
--  Migration: policies.updated_at (edit auditing for UI-managed rules)
--
--  Policies are now created/edited/toggled from the console. Track when a rule
--  was last changed. Purely additive — no existing columns altered, no data
--  touched. Idempotent.
--
--  NOTE: the human-in-the-loop approval workflow needs NO schema change. A
--  decision is recorded as a new hash-chained event (action_type
--  'approval_decision'), never by rewriting the held 'pending' event — rewriting
--  hashed evidence would (correctly) read as tampering.
-- ───────────────────────────────────────────────────────────────────────────

alter table public.policies
  add column if not exists updated_at timestamptz not null default now();

-- ───────────────────────────────────────────────────────────────────────────
--  Migration: redaction config + per-rule fail-closed (Phase 6)
--
--  Two additive, backward-compatible pieces:
--
--   1. redaction_config — one row per account holding the RedactionConfig JSON
--      (built-in detector toggles + custom rules). Absent row = built-in
--      defaults (card/ssn/secret on). Redaction runs in the recording helper
--      BEFORE hashing, so only redacted evidence is ever stored; this table is
--      configuration, never values.
--
--   2. policies.on_error — per-rule failure mode. NULL/'open' (default) keeps
--      the fail-open invariant; 'closed' blocks if THAT rule's evaluation
--      throws. Reads degrade gracefully when unset.
--
--  (Per-agent fail_mode rides on the existing trust_assignment event outcome,
--   so it needs no schema change.)
-- ───────────────────────────────────────────────────────────────────────────

create table if not exists public.redaction_config (
  account_id  text        primary key,
  config      jsonb       not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);

-- Deny all anon/authenticated access; the server uses the service role.
alter table public.redaction_config enable row level security;

alter table public.policies
  add column if not exists on_error text
  check (on_error is null or on_error in ('open', 'closed'));

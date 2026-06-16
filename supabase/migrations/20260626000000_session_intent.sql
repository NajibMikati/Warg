-- ───────────────────────────────────────────────────────────────────────────
--  Migration: session intent (Phase 7 — intent drift)
--
--  A session gains an OPTIONAL declared goal, resolved once (x-warg-intent
--  header > SDK track({intent}) > best-effort derivation) and stored here as
--  SESSION metadata. It is deliberately NOT an event field: the canonical event
--  schema and the hash chain are frozen. Absence is fine — with no intent the
--  `intent_drift` rule condition simply never fires (fully backward-compatible).
--
--  First write wins (set once per session); a later derivation never clobbers an
--  explicit declaration.
-- ───────────────────────────────────────────────────────────────────────────

create table if not exists public.session_intent (
  account_id  text        not null,
  session_id  text        not null,
  intent      text        not null,
  created_at  timestamptz not null default now(),
  primary key (account_id, session_id)
);

-- Deny all anon/authenticated access; the server uses the service role.
alter table public.session_intent enable row level security;

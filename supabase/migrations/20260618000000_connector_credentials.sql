-- ───────────────────────────────────────────────────────────────────────────
--  Migration: connector_credentials (built-in compensation executors)
--
--  Phase 1 of the Compensation Executor: built-in connectors (Stripe first)
--  act on real external systems when an undo is confirmed. We store ONLY the
--  AES-256-GCM ciphertext of the restricted key (see apps/web/lib/crypto.ts)
--  plus a last-4 hint for the console. Never plaintext, never anon-readable.
--
--  One credential per (account, provider): saving again upserts.
--  RLS on with NO anon policy → only the server (service role) can read.
-- ───────────────────────────────────────────────────────────────────────────

create table if not exists public.connector_credentials (
  id                    uuid        primary key default gen_random_uuid(),
  account_id            uuid        not null references public.accounts (id) on delete cascade,
  provider              text        not null,            -- 'stripe' (GitHub/Slack later)
  encrypted_credentials text        not null,            -- base64(IV | GCM tag | ciphertext)
  key_hint              text        not null,            -- last 4 chars, console display only
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (account_id, provider)
);

create index if not exists connector_credentials_account_idx
  on public.connector_credentials (account_id);

-- Deny all anon/authenticated access; service role bypasses RLS.
alter table public.connector_credentials enable row level security;

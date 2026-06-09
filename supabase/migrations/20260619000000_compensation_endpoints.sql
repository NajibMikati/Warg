-- ───────────────────────────────────────────────────────────────────────────
--  Migration: compensation_endpoints (webhook executor config)
--
--  The webhook executor POSTs the CompensationContext to a customer endpoint,
--  HMAC-SHA256 signed (x-warg-signature) with a per-account signing secret.
--  Only the AES-256-GCM ciphertext of the secret is stored, plus a last-4
--  hint for the console. One endpoint per account (upsert on save).
--
--  RLS on with NO anon policy → only the server (service role) can read.
-- ───────────────────────────────────────────────────────────────────────────

create table if not exists public.compensation_endpoints (
  id                       uuid        primary key default gen_random_uuid(),
  account_id               uuid        not null references public.accounts (id) on delete cascade,
  url                      text        not null,
  encrypted_signing_secret text        not null,   -- base64(IV | GCM tag | ciphertext)
  secret_hint              text        not null,   -- last 4 chars, console display only
  enabled                  boolean     not null default true,
  created_at               timestamptz not null default now(),
  unique (account_id)
);

-- Deny all anon/authenticated access; service role bypasses RLS.
alter table public.compensation_endpoints enable row level security;

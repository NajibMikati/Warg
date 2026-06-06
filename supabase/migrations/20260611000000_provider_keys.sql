-- ───────────────────────────────────────────────────────────────────────────
--  Migration: provider_keys (gateway forwarding credentials)
--
--  The gateway forwards LLM calls to the real provider (OpenAI / Anthropic) on
--  the customer's behalf, so it needs the customer's provider key. We store ONLY
--  the AES-256-GCM ciphertext (see apps/web/lib/crypto.ts) — never plaintext.
--
--  One key per (account, provider): saving again upserts. Additive + idempotent.
--  RLS on with NO anon policy → the browser can never read provider keys; only
--  the server (service role, which bypasses RLS) can decrypt and forward.
-- ───────────────────────────────────────────────────────────────────────────

create table if not exists public.provider_keys (
  id            uuid        primary key default gen_random_uuid(),
  account_id    uuid        not null references public.accounts (id) on delete cascade,
  provider      text        not null,            -- 'openai' | 'anthropic'
  encrypted_key text        not null,            -- base64(IV | GCM tag | ciphertext)
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (account_id, provider)
);

create index if not exists provider_keys_account_idx
  on public.provider_keys (account_id);

-- Deny all anon/authenticated access; service role bypasses RLS.
alter table public.provider_keys enable row level security;

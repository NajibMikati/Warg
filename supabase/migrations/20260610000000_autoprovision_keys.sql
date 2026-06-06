-- ───────────────────────────────────────────────────────────────────────────
--  Migration: auto-provision a default API key per account
--
--  Removes the "generate a key" friction: every account gets a default key
--  automatically — on creation (trigger) and for existing accounts (backfill).
--  We still store ONLY the SHA-256 hash + a short prefix; the raw key produced
--  here is computed in SQL and immediately discarded (never persisted, never
--  returned). Operators obtain a usable, copy-pasteable key value through the
--  console's "Roll key" / Quickstart flow (reveal-once), which keeps storage
--  hash-only end to end.
--
--  Agent-count-agnostic: a key authorises an account, not an agent — one key may
--  carry events for any number of agents. Additive only; no destructive edits.
-- ───────────────────────────────────────────────────────────────────────────

-- gen_random_bytes() + digest() come from pgcrypto.
create extension if not exists pgcrypto with schema extensions;

-- Trigger: when an account is inserted, provision its default key.
create or replace function public.provision_default_api_key()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  raw text := 'warg_sk_' || encode(gen_random_bytes(24), 'hex');
begin
  insert into public.api_keys (account_id, key_hash, key_prefix, label)
  values (new.id, encode(digest(raw, 'sha256'), 'hex'), left(raw, 12), 'Default key');
  return new;
end;
$$;

drop trigger if exists accounts_provision_default_key on public.accounts;
create trigger accounts_provision_default_key
  after insert on public.accounts
  for each row execute function public.provision_default_api_key();

-- Backfill: any existing account without an active key gets one.
with needing as (
  select a.id,
         'warg_sk_' || encode(extensions.gen_random_bytes(24), 'hex') as raw
  from public.accounts a
  where not exists (
    select 1 from public.api_keys k
    where k.account_id = a.id and k.revoked = false
  )
)
insert into public.api_keys (account_id, key_hash, key_prefix, label)
select id,
       encode(extensions.digest(raw, 'sha256'), 'hex'),
       left(raw, 12),
       'Default key'
from needing;

-- ───────────────────────────────────────────────────────────────────────────
--  Migration: signing_keys + integrity_checkpoints (Phase 4, evidence pack)
--
--  signing_keys: the deployment's Ed25519 keypair, generated once when
--  WARG_SIGNING_KEY is not set. Only the AES-256-GCM ciphertext of the seed
--  is stored (apps/web/lib/crypto.ts); the public key is not a secret. One
--  active key per deployment (newest row wins). The key signs decision and
--  compensation receipts, checkpoints, and export manifests.
--
--  integrity_checkpoints: periodic signed snapshots. root_hash is the Merkle
--  root over the latest event hash of every session in the account (sorted
--  by session_id; see apps/web/lib/merkle.ts). With WARG_ANCHOR_URL set, the
--  signed checkpoint JSON is POSTed to an external append-only location;
--  publish_status records the outcome. Without an external anchor target a
--  checkpoint proves internal consistency, not independence.
-- ───────────────────────────────────────────────────────────────────────────

create table if not exists public.signing_keys (
  key_id         text        primary key,           -- short hash of the public key
  encrypted_seed text        not null,              -- base64(IV | GCM tag | ciphertext) of the 32-byte seed
  public_key     text        not null,              -- base64 raw Ed25519 public key (not secret)
  created_at     timestamptz not null default now()
);

-- Deny all anon/authenticated access; service role bypasses RLS.
alter table public.signing_keys enable row level security;

create table if not exists public.integrity_checkpoints (
  id             uuid        primary key default gen_random_uuid(),
  account_id     text        not null,              -- account slug (matches events.account_id)
  created_at     timestamptz not null default now(),
  root_hash      text        not null,              -- Merkle root over session head hashes
  session_count  integer     not null,
  event_count    integer     not null,
  key_id         text        not null,
  sig            text        not null,              -- Ed25519 over the canonicalized checkpoint payload
  published      boolean     not null default false,
  publish_status text                                -- e.g. 'HTTP 200', 'unreachable', 'no anchor configured'
);

create index if not exists integrity_checkpoints_account_idx
  on public.integrity_checkpoints (account_id, created_at desc);

alter table public.integrity_checkpoints enable row level security;

-- Session heads for one account: the latest event hash + event count of every
-- session, in one round trip (the checkpoint builder sorts by session_id).
create or replace function public.session_heads(p_account text)
returns table (session_id text, head_hash text, event_count bigint)
language sql
stable
as $$
  select distinct on (e.session_id)
         e.session_id,
         e.hash as head_hash,
         count(*) over (partition by e.session_id) as event_count
    from public.events e
   where e.account_id = p_account
   order by e.session_id, e.timestamp desc;
$$;

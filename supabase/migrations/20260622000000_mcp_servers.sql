-- ───────────────────────────────────────────────────────────────────────────
--  Migration: mcp_servers (the MCP door)
--
--  Any MCP server registered here can be placed behind warg's MCP proxy
--  (/api/mcp/<slug>): every tools/call is policy-checked before forwarding,
--  recorded as a hash-chained event, and reversible through the executor
--  layer. Upstream auth (bearer token or header map) is stored only as
--  AES-256-GCM ciphertext (see apps/web/lib/crypto.ts) with a last-4 hint.
--
--  RLS on with NO anon policy → only the server (service role) can read.
-- ───────────────────────────────────────────────────────────────────────────

create table if not exists public.mcp_servers (
  id                  uuid        primary key default gen_random_uuid(),
  account_id          text        not null,   -- account slug (matches events.account_id)
  slug                text        not null,   -- url-safe; /api/mcp/<slug>
  name                text        not null,
  upstream_url        text        not null,
  encrypted_auth      text,                   -- base64(IV | GCM tag | ciphertext) or null
  auth_hint           text,                   -- last 4 chars, console display only
  default_agent_id    text,
  record_full_traffic boolean     not null default false,
  hold_window_seconds int         not null default 50,
  enabled             boolean     not null default true,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (account_id, slug)
);

create index if not exists mcp_servers_account_idx
  on public.mcp_servers (account_id);

-- Deny all anon/authenticated access; service role bypasses RLS.
alter table public.mcp_servers enable row level security;

-- The MCP executor: a reversibility rule can declare that its inverse runs as
-- a tool call through a registered MCP server. Shape:
--   { "server": "<slug>", "tool": "<name>", "argsTemplate": { ... } }
-- argsTemplate maps inverse-call inputs from the original event
-- ("$.inputs.<key>" / "$.outcome.<key>" references or literal values).
alter table public.reversibility_rules
  add column if not exists inverse_tool jsonb;

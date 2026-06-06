-- ─────────────────────────────────────────────────────────────────────────────
-- Enable Supabase Realtime for the console's live feed.
--
-- The browser subscribes with the ANON key, so two things are required:
--   1. The events table must be part of the `supabase_realtime` publication.
--   2. RLS must permit the anon role to SELECT, otherwise Realtime will not
--      deliver row changes to anon subscribers.
--
-- Reads are intentionally open in v0 (no user auth yet); the service role used
-- server-side bypasses RLS, so the ingestion API is unaffected. Idempotent.
-- ─────────────────────────────────────────────────────────────────────────────

alter table public.events enable row level security;

do $$
begin
  create policy "anon and authenticated can read events"
    on public.events for select
    to anon, authenticated
    using (true);
exception
  when duplicate_object then null;
end
$$;

do $$
begin
  alter publication supabase_realtime add table public.events;
exception
  when duplicate_object then null;
  when undefined_object then
    -- Publication doesn't exist on this instance; create it with the table.
    create publication supabase_realtime for table public.events;
end
$$;

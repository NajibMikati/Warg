import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/*
 * Browser-side Supabase client used ONLY for Realtime subscriptions on the
 * events table. Reads/writes of record data still go through our API routes
 * (service role, server-side). Returns null when the public env vars are not
 * configured, so the caller can fall back to polling — Realtime is an
 * enhancement, never a hard dependency.
 */

let client: SupabaseClient | null | undefined;

export function getBrowserSupabase(): SupabaseClient | null {
  if (client !== undefined) return client;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anon) {
    client = null;
    return client;
  }

  client = createClient(url, anon, {
    auth: { persistSession: false },
    realtime: { params: { eventsPerSecond: 5 } },
  });
  return client;
}

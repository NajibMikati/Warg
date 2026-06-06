/**
 * The account the console currently reads. Single source of truth so we can
 * point the whole UI at a pilot account later by changing one value (or setting
 * NEXT_PUBLIC_CONSOLE_ACCOUNT) — without touching every page.
 *
 * Scoping is always BY ACCOUNT, never by agent: an account owns every agent_id
 * that sends under its key, no matter how many.
 */
export const CONSOLE_ACCOUNT =
  process.env.NEXT_PUBLIC_CONSOLE_ACCOUNT?.trim() || "default";

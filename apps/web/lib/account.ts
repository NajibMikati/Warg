/**
 * The account the console currently reads. Single source of truth so we can
 * point the whole UI at a pilot account later by changing one value (or setting
 * NEXT_PUBLIC_CONSOLE_ACCOUNT) — without touching every page.
 *
 * Scoping is always BY ACCOUNT, never by agent: an account owns every agent_id
 * that sends under its key, no matter how many.
 */
/**
 * Resolved once per page load. On the client we prefer the active workspace's
 * accountId (mirrored to localStorage by the workspace store); switching
 * workspaces does a full navigation, so this re-reads the right scope. On the
 * server (and first load) it falls back to the env / "default" account.
 */
function resolveConsoleAccount(): string {
  if (typeof window !== "undefined") {
    try {
      const active = window.localStorage.getItem("warg.workspace.account");
      if (active) return active;
    } catch {}
  }
  return process.env.NEXT_PUBLIC_CONSOLE_ACCOUNT?.trim() || "default";
}

export const CONSOLE_ACCOUNT = resolveConsoleAccount();

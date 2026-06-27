"use client";

/**
 * Workspace store — a client-side stand-in for the multi-tenant model we'll get
 * from Supabase auth later. Each workspace owns an `accountId` (the scope every
 * API read uses) so switching workspaces re-scopes the whole console to a
 * different slice of data.
 *
 * Today this lives in localStorage; when Supabase auth lands, the same shape
 * (id, name, accountId, env) comes from the database instead and the switcher
 * UI / account plumbing stay exactly as they are.
 *
 * Keys
 *   warg.workspaces        JSON list of Workspace
 *   warg.workspace.active  active workspace id
 *   warg.workspace.account active accountId, mirrored for a cheap read in
 *                          lib/account.ts at module load (avoids parsing the list)
 */

import { createContext, useContext } from "react";

export type WorkspaceEnv = "production" | "development";

export interface Workspace {
  id: string;
  name: string;
  accountId: string;
  env: WorkspaceEnv;
  /** Optional emoji shown as the workspace mark; falls back to the name initial. */
  icon?: string;
}

export const WORKSPACES_KEY = "warg.workspaces";
export const ACTIVE_KEY = "warg.workspace.active";
export const ACTIVE_ACCOUNT_KEY = "warg.workspace.account";
const LEGACY_NAME_KEY = "warg.workspace.name";

const DEFAULT_ACCOUNT =
  process.env.NEXT_PUBLIC_CONSOLE_ACCOUNT?.trim() || "default";

/**
 * Deterministic seed used for the server render and the first client paint.
 * It must NOT read localStorage, or SSR/CSR markup diverges and React throws a
 * hydration mismatch. The real persisted state is swapped in via useEffect.
 */
export const SEED_WORKSPACE: Workspace = {
  id: "default",
  name: "Loom & Co",
  accountId: DEFAULT_ACCOUNT,
  env: "production",
};

/** The seed workspace, honoring a legacy name if one was saved (effects only). */
export function defaultWorkspace(): Workspace {
  let name = SEED_WORKSPACE.name;
  if (typeof window !== "undefined") {
    try {
      const legacy = window.localStorage.getItem(LEGACY_NAME_KEY);
      if (legacy) name = legacy;
    } catch {}
  }
  return { ...SEED_WORKSPACE, name };
}

export function loadWorkspaces(): Workspace[] {
  if (typeof window === "undefined") return [defaultWorkspace()];
  try {
    const raw = window.localStorage.getItem(WORKSPACES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Workspace[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {}
  const seed = [defaultWorkspace()];
  saveWorkspaces(seed);
  return seed;
}

export function saveWorkspaces(list: Workspace[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(WORKSPACES_KEY, JSON.stringify(list));
  } catch {}
}

export function getActiveId(): string {
  if (typeof window === "undefined") return "default";
  try {
    return window.localStorage.getItem(ACTIVE_KEY) || "default";
  } catch {
    return "default";
  }
}

/** Persist the active workspace + mirror its accountId for lib/account.ts. */
export function setActive(ws: Workspace): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ACTIVE_KEY, ws.id);
    window.localStorage.setItem(ACTIVE_ACCOUNT_KEY, ws.accountId);
    window.localStorage.setItem(LEGACY_NAME_KEY, ws.name);
  } catch {}
}

export function getActiveWorkspace(): Workspace {
  const list = loadWorkspaces();
  const id = getActiveId();
  return list.find((w) => w.id === id) ?? list[0]!;
}

export function newWorkspaceId(): string {
  try {
    return `ws_${crypto.randomUUID().slice(0, 8)}`;
  } catch {
    return `ws_${Math.random().toString(36).slice(2, 10)}`;
  }
}

export interface WorkspaceContextValue {
  workspace: Workspace;
  workspaces: Workspace[];
  switchTo: (id: string) => void;
  add: (name: string) => void;
  rename: (id: string, name: string) => void;
  setIcon: (id: string, icon: string) => void;
  remove: (id: string) => void;
}

export const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error("useWorkspace must be used within WorkspaceProvider");
  return ctx;
}

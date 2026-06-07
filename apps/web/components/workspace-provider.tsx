"use client";

import { useCallback, useEffect, useState } from "react";
import {
  WorkspaceContext,
  SEED_WORKSPACE,
  loadWorkspaces,
  saveWorkspaces,
  getActiveWorkspace,
  setActive,
  newWorkspaceId,
  type Workspace,
} from "@/lib/workspace";

/**
 * Hydrates the workspace store on the client and exposes switch/add/rename.
 * Switching or adding does a full navigation to /console so the account scope
 * (resolved once at module load in lib/account.ts) re-reads cleanly.
 */
export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  // Server + first paint render the seed so markup is deterministic; the effect
  // swaps in the persisted list right after mount.
  const [workspaces, setWorkspaces] = useState<Workspace[]>([SEED_WORKSPACE]);
  const [workspace, setWorkspace] = useState<Workspace>(SEED_WORKSPACE);

  useEffect(() => {
    const list = loadWorkspaces();
    const active = getActiveWorkspace();
    setWorkspaces(list);
    setWorkspace(active);
    // Keep the mirrored accountId in sync in case it drifted (new tab, legacy).
    setActive(active);
  }, []);

  const switchTo = useCallback(
    (id: string) => {
      const next = loadWorkspaces().find((w) => w.id === id);
      if (!next || next.id === workspace.id) return;
      setActive(next);
      window.location.assign("/console");
    },
    [workspace.id],
  );

  const add = useCallback((name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const ws: Workspace = {
      id: newWorkspaceId(),
      name: trimmed,
      accountId: newWorkspaceId(),
      env: "development",
    };
    const list = [...loadWorkspaces(), ws];
    saveWorkspaces(list);
    setActive(ws);
    window.location.assign("/console");
  }, []);

  const rename = useCallback((id: string, name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const list = loadWorkspaces().map((w) => (w.id === id ? { ...w, name: trimmed } : w));
    saveWorkspaces(list);
    setWorkspaces(list);
    const active = list.find((w) => w.id === id);
    if (active && active.id === getActiveWorkspace().id) {
      setActive(active);
      setWorkspace(active);
    }
  }, []);

  return (
    <WorkspaceContext.Provider value={{ workspace, workspaces, switchTo, add, rename }}>
      {children}
    </WorkspaceContext.Provider>
  );
}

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
import { firstGrapheme } from "@/components/workspace-switcher";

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
    // Self-heal legacy stored icons: the mark is ONE grapheme by contract, but
    // older builds persisted whatever was typed ("mnmn"). Clamp once on load so
    // every consumer sees clean data (and General doesn't nag "Unsaved changes").
    let list = loadWorkspaces();
    const healed = list.map((w) => {
      const glyph = firstGrapheme(w.icon ?? "");
      return glyph === (w.icon ?? "") ? w : { ...w, icon: glyph || undefined };
    });
    if (healed.some((w, i) => w !== list[i])) {
      saveWorkspaces(healed);
      list = healed;
    }
    const active =
      list.find((w) => w.id === getActiveWorkspace().id) ?? getActiveWorkspace();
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

  // Sets (or clears, when empty) the workspace's emoji mark. Persisted in the
  // workspaces list; the active mirror tracks name/account, so the icon is read
  // back from the list on reload.
  const setIcon = useCallback((id: string, icon: string) => {
    const value = icon.trim();
    const list = loadWorkspaces().map((w) =>
      w.id === id ? { ...w, icon: value || undefined } : w,
    );
    saveWorkspaces(list);
    setWorkspaces(list);
    const active = list.find((w) => w.id === id);
    if (active && active.id === getActiveWorkspace().id) {
      setActive(active);
      setWorkspace(active);
    }
  }, []);

  // Removes a workspace from the console. The recorded evidence in the backend is
  // not touched; this detaches the workspace from this browser. If it was the last
  // one, we re-seed so the console always has somewhere to land.
  const remove = useCallback((id: string) => {
    const remaining = loadWorkspaces().filter((w) => w.id !== id);
    if (remaining.length === 0) {
      const seed = { ...SEED_WORKSPACE };
      saveWorkspaces([seed]);
      setActive(seed);
    } else {
      saveWorkspaces(remaining);
      setActive(remaining[0]!);
    }
    window.location.assign("/console");
  }, []);

  return (
    <WorkspaceContext.Provider value={{ workspace, workspaces, switchTo, add, rename, setIcon, remove }}>
      {children}
    </WorkspaceContext.Provider>
  );
}

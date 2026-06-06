"use client";

/*
 * Sidebar expand preference (Supabase Studio pattern). Three modes, persisted to
 * localStorage so it survives reloads and is shared across every console route:
 *
 *   hover     — icon-only rail that expands to labels on hover (overlay). Default.
 *   expanded  — rail stays open with labels, taking layout width.
 *   collapsed — icon-only rail, no hover expand.
 *
 * The setting lives in Settings → Appearance; the rail (console/layout) reads it.
 */

import { createContext, useContext, useEffect, useState } from "react";

export type SidebarMode = "hover" | "expanded" | "collapsed";

const STORAGE_KEY = "warg-sidebar-mode";
const MODES: SidebarMode[] = ["hover", "expanded", "collapsed"];

type Ctx = { mode: SidebarMode; setMode: (m: SidebarMode) => void };

const SidebarPrefContext = createContext<Ctx>({ mode: "hover", setMode: () => {} });

export function SidebarPrefProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<SidebarMode>("hover");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY) as SidebarMode | null;
      if (saved && MODES.includes(saved)) setModeState(saved);
    } catch {
      /* ignore */
    }
  }, []);

  const setMode = (m: SidebarMode) => {
    setModeState(m);
    try {
      localStorage.setItem(STORAGE_KEY, m);
    } catch {
      /* ignore */
    }
  };

  return (
    <SidebarPrefContext.Provider value={{ mode, setMode }}>{children}</SidebarPrefContext.Provider>
  );
}

export const useSidebarPref = () => useContext(SidebarPrefContext);

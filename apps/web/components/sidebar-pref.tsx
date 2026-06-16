"use client";

/*
 * Sidebar expand preference (Supabase Studio pattern). Three modes, persisted to
 * localStorage so it survives reloads and is shared across every console route:
 *
 *   expanded  — rail stays open with labels, taking layout width. Default.
 *   hover     — icon-only rail that expands to labels on hover (overlay).
 *   collapsed — icon-only rail, no hover expand.
 *
 * The setting lives in Settings → Appearance; the rail (console/layout) reads it.
 */

import { createContext, useContext, useEffect, useState } from "react";

export type SidebarMode = "hover" | "expanded" | "collapsed";

const STORAGE_KEY = "warg-sidebar-mode";
const PANEL_KEY = "warg-panel-collapsed";
const MOTION_KEY = "warg-reduce-motion";
const MODES: SidebarMode[] = ["hover", "expanded", "collapsed"];

type Ctx = {
  mode: SidebarMode;
  setMode: (m: SidebarMode) => void;
  /** Level-2 sub-nav panel collapsed (gives the page full width). */
  panelCollapsed: boolean;
  setPanelCollapsed: (v: boolean) => void;
  togglePanel: () => void;
  /** When on, the console drops non-essential motion (on top of the OS setting). */
  reduceMotion: boolean;
  setReduceMotion: (v: boolean) => void;
};

const SidebarPrefContext = createContext<Ctx>({
  mode: "hover",
  setMode: () => {},
  panelCollapsed: false,
  setPanelCollapsed: () => {},
  togglePanel: () => {},
  reduceMotion: false,
  setReduceMotion: () => {},
});

export function SidebarPrefProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<SidebarMode>("expanded");
  const [panelCollapsed, setPanelCollapsedState] = useState(false);
  const [reduceMotion, setReduceMotionState] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY) as SidebarMode | null;
      if (saved && MODES.includes(saved)) setModeState(saved);
      setPanelCollapsedState(localStorage.getItem(PANEL_KEY) === "1");
      const rm = localStorage.getItem(MOTION_KEY) === "1";
      setReduceMotionState(rm);
      if (rm) document.documentElement.dataset.reduceMotion = "true";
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

  const setPanelCollapsed = (v: boolean) => {
    setPanelCollapsedState(v);
    try {
      localStorage.setItem(PANEL_KEY, v ? "1" : "0");
    } catch {
      /* ignore */
    }
  };

  const setReduceMotion = (v: boolean) => {
    setReduceMotionState(v);
    try {
      localStorage.setItem(MOTION_KEY, v ? "1" : "0");
      if (v) document.documentElement.dataset.reduceMotion = "true";
      else delete document.documentElement.dataset.reduceMotion;
    } catch {
      /* ignore */
    }
  };

  return (
    <SidebarPrefContext.Provider
      value={{
        mode,
        setMode,
        panelCollapsed,
        setPanelCollapsed,
        togglePanel: () => setPanelCollapsed(!panelCollapsed),
        reduceMotion,
        setReduceMotion,
      }}
    >
      {children}
    </SidebarPrefContext.Provider>
  );
}

export const useSidebarPref = () => useContext(SidebarPrefContext);

"use client";

/*
 * Shared sidebar (secondary panel) visibility — our analogue of Studio's
 * useAppStateSnapshot().showSidebar. Lives in a context so the layout can
 * render/hide the panel while the page-level toolbar owns the toggle button,
 * exactly like Studio's CollapseButton sitting in the editor's toolbar row.
 * Persisted to localStorage so the choice survives navigation/reload.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

const KEY = "warg.sidebar.panel";

const Ctx = createContext<{ showPanel: boolean; toggle: () => void }>({
  showPanel: true,
  toggle: () => {},
});

export function useSidebar() {
  return useContext(Ctx);
}

export function SidebarProvider({ children }: { children: React.ReactNode }) {
  const [showPanel, setShowPanel] = useState(true);

  useEffect(() => {
    try {
      if (localStorage.getItem(KEY) === "0") setShowPanel(false);
    } catch {}
  }, []);

  const toggle = useCallback(() => {
    setShowPanel((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(KEY, next ? "1" : "0");
      } catch {}
      return next;
    });
  }, []);

  return <Ctx.Provider value={{ showPanel, toggle }}>{children}</Ctx.Provider>;
}

/*
 * Mirrors Studio's CollapseButton: a square button at the start of the toolbar
 * that toggles the secondary panel, swapping PanelLeftClose <-> PanelLeftOpen.
 */
export function CollapseButton() {
  const { showPanel, toggle } = useSidebar();
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={toggle}
          aria-label={showPanel ? "Collapse sidebar" : "Expand sidebar"}
          className="grid h-[26px] w-[26px] place-items-center rounded-md text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.06] hover:text-foreground active:scale-[0.97] motion-reduce:active:scale-100"
        >
          {showPanel ? (
            <PanelLeftClose className="h-[18px] w-[18px]" strokeWidth={1.75} />
          ) : (
            <PanelLeftOpen className="h-[18px] w-[18px]" strokeWidth={1.75} />
          )}
        </button>
      </TooltipTrigger>
      <TooltipContent side="bottom">
        {showPanel ? "Collapse sidebar" : "Expand sidebar"}
      </TooltipContent>
    </Tooltip>
  );
}

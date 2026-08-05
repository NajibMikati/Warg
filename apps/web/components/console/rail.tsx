"use client";

/*
 * ConsoleRail — the polymorphic right rail as an OPTIONAL layout slot (LAYOUT.md §1.2 / §4).
 *
 * The frame must support a rail without knowing which screens use one. A page opts in
 * by rendering <ConsoleRail>…</ConsoleRail> anywhere in its tree; it hands its content to
 * the shell through React context (a page renders *inside* the console layout as `children`
 * and cannot pass props up to it, so context is the clean App-Router mechanism). The shell
 * renders <RailSlot/> once; the 280px track exists ONLY when a page provides content —
 * absent → content reclaims the full width, no dead column, no hardcoded "rail screens" list.
 *
 * When present: a 300px fixed-width pane that joins the canvas with a hairline border-l
 * (workbench shell — one continuous surface, no floats). Below 1024px it becomes a right
 * drawer (DESIGN §8) while the master content stays.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";

type RailContextValue = {
  content: ReactNode | null;
  setContent: (node: ReactNode | null) => void;
  /** Mobile (<lg) drawer open state. */
  open: boolean;
  setOpen: (open: boolean) => void;
};

const RailContext = createContext<RailContextValue | null>(null);

export function RailProvider({ children }: { children: ReactNode }) {
  const [content, setContent] = useState<ReactNode | null>(null);
  const [open, setOpen] = useState(false);

  const value = useMemo(
    () => ({ content, setContent, open, setOpen }),
    [content, open],
  );

  return <RailContext.Provider value={value}>{children}</RailContext.Provider>;
}

function useRailContext(): RailContextValue {
  const ctx = useContext(RailContext);
  if (!ctx) {
    throw new Error("ConsoleRail/useConsoleRail must be used within a RailProvider");
  }
  return ctx;
}

/**
 * Screen-facing hook: tells a page whether a rail is mounted and lets it open the
 * mobile drawer (e.g. from a "Details" affordance). Optional — pages can ignore it.
 */
export function useConsoleRail(): {
  hasRail: boolean;
  openRail: () => void;
  closeRail: () => void;
} {
  const { content, setOpen } = useRailContext();
  return {
    hasRail: content != null,
    openRail: () => setOpen(true),
    closeRail: () => setOpen(false),
  };
}

/**
 * Rendered by a screen. Registers its children as the active rail payload while mounted;
 * clears on unmount so the shell collapses back to full-width content. Renders nothing inline.
 */
export function ConsoleRail({ children }: { children: ReactNode }) {
  const { setContent } = useRailContext();

  useEffect(() => {
    setContent(children);
    return () => setContent(null);
  }, [children, setContent]);

  return null;
}

/** True below the lg (1024px) breakpoint. SSR-safe (false on the server / first paint). */
function useBelowLg(): boolean {
  const [below, setBelow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1023px)");
    const update = () => setBelow(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return below;
}

/**
 * Rendered ONCE by the shell, as the last sibling of <main>. Desktop: a 280px aside that
 * only occupies space when content exists. Below lg: a right Sheet drawer holding the same
 * content. When no page provides a rail, this renders nothing and content stays full-width.
 *
 * The drawer (a Radix modal Dialog with a full-screen backdrop) is mounted ONLY below lg —
 * on desktop the aside is always visible, so mounting the modal would trap focus and black
 * out the canvas behind its overlay. Gating the mount keeps desktop selection click-clean.
 */
export function RailSlot() {
  const { content, open, setOpen } = useRailContext();
  const belowLg = useBelowLg();

  if (content == null) return null;

  return (
    <>
      {/* Desktop fixed track — a PANE in the continuous surface (workbench shell):
          it joins the canvas with a hairline border-l, no float/shadow/rounding.
          .rail-reveal replaces `hidden lg:flex`: same breakpoint behavior, but the
          display flip transitions (allow-discrete + @starting-style) so resizing the
          window FADES the rail in/out instead of popping it. Pure CSS, no JS. */}
      <aside className="rail-reveal w-[300px] shrink-0 flex-col overflow-y-auto border-l border-border bg-background">
        {content}
      </aside>

      {/* Below 1024px the rail is a right drawer; the master content stays put. Mounted only
          here so the modal backdrop + focus-trap never affect the always-visible desktop rail. */}
      {belowLg && (
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent overlayClassName="lg:hidden" className="w-[320px] max-w-[85vw] lg:hidden">
            <SheetTitle className="sr-only">Details</SheetTitle>
            <div className="min-h-0 flex-1 overflow-y-auto">{content}</div>
          </SheetContent>
        </Sheet>
      )}
    </>
  );
}

"use client";

/**
 * <RiveScene> — the reusable runtime shell for every warg Rive scene.
 *
 * Responsibilities (so individual scenes stay tiny):
 *   - Lazy, SSR-safe load of the Rive canvas (next/dynamic, ssr:false) so the
 *     WASM never blocks first paint and only loads when a `src` is present.
 *   - An explicit-size box: the fallback renders in normal flow and DEFINES the
 *     size; the Rive canvas overlays it absolutely, so the canvas is never 0x0
 *     (the #1 Rive bug).
 *   - IntersectionObserver → `active` (once) for the "alive on enter" feel.
 *   - hover wiring via pointer enter/leave.
 *   - prefers-reduced-motion → static composed frame (no Rive, fallback static).
 *   - A REQUIRED `fallback` render that already looks premium with no .riv, and
 *     is shown until (or unless) the Rive scene loads.
 *
 * Ship-now contract: when `src` is omitted, only the fallback renders (no WASM,
 * no fetch). Drop a .riv at the path and pass `src` to light up Rive — the scene
 * code does not change.
 */

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type ReactNode } from "react";

const RiveCanvas = dynamic(() => import("./rive-canvas"), { ssr: false });

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
}

export interface RiveSceneState {
  /** True once the scene has entered the viewport (or immediately if reduced). */
  active: boolean;
  /** True while the pointer is over the scene. */
  hovered: boolean;
  /** True when the user prefers reduced motion (render a static frame). */
  reduced: boolean;
}

export interface RiveSceneProps {
  /** Path to the .riv. Omit to render the fallback only (ships now). */
  src?: string;
  /** State-machine name inside the .riv. Must match the editor exactly. */
  stateMachine?: string;
  /** REQUIRED premium fallback, also the size-defining content. */
  fallback: (state: RiveSceneState) => ReactNode;
  /** Container classes; should set width (height comes from the fallback). */
  className?: string;
  ariaLabel?: string;
}

export function RiveScene({
  src,
  stateMachine = "State Machine 1",
  fallback,
  className,
  ariaLabel,
}: RiveSceneProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [riveLoaded, setRiveLoaded] = useState(false);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduced) {
      setActive(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setActive(true);
          io.disconnect();
        }
      },
      { threshold: 0.25, rootMargin: "0px 0px -40px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [reduced]);

  const useRiveAsset = Boolean(src) && !reduced;
  const showFallback = !useRiveAsset || !riveLoaded;

  return (
    <div
      ref={ref}
      className={className}
      style={{ position: "relative" }}
      role="img"
      aria-label={ariaLabel}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {useRiveAsset && (
        <div style={{ position: "absolute", inset: 0 }}>
          <RiveCanvas
            src={src as string}
            stateMachine={stateMachine}
            active={active}
            hovered={hovered}
            onLoaded={() => setRiveLoaded(true)}
          />
        </div>
      )}
      <div
        style={{
          opacity: showFallback ? 1 : 0,
          transition: "opacity 240ms cubic-bezier(0.23, 1, 0.32, 1)",
          pointerEvents: showFallback ? undefined : "none",
        }}
      >
        {fallback({ active: reduced ? true : active, hovered, reduced })}
      </div>
    </div>
  );
}

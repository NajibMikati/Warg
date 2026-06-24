"use client";

/**
 * The actual Rive <canvas>. Isolated and dynamically imported so the ~78KB WASM
 * runtime lives in its own chunk and is only fetched when a scene actually has a
 * .riv `src`. Drives the agreed warg input convention:
 *   - `inView`  fired/set true when the scene enters the viewport
 *   - `hover`   boolean, true while the pointer is over the scene
 * A wrong state-machine or input name fails silently in Rive, so every input is
 * null-checked. Always cleans up on unmount to avoid WASM leaks.
 */

import { useRive, useStateMachineInput, Layout, Fit } from "@rive-app/react-canvas";
import { useEffect } from "react";

export interface RiveCanvasProps {
  src: string;
  stateMachine: string;
  active: boolean;
  hovered: boolean;
  onLoaded?: () => void;
}

export default function RiveCanvas({
  src,
  stateMachine,
  active,
  hovered,
  onLoaded,
}: RiveCanvasProps) {
  const { rive, RiveComponent } = useRive({
    src,
    stateMachines: stateMachine,
    autoplay: false,
    layout: new Layout({ fit: Fit.Layout }),
    onLoad: () => onLoaded?.(),
  });

  const inView = useStateMachineInput(rive, stateMachine, "inView");
  const hover = useStateMachineInput(rive, stateMachine, "hover");

  // Play + signal "in view" once the scene enters the viewport.
  useEffect(() => {
    if (!rive || !active) return;
    rive.play(stateMachine);
    if (inView) {
      if (typeof inView.fire === "function") inView.fire();
      if ("value" in inView) inView.value = true;
    }
  }, [rive, active, inView, stateMachine]);

  // Mirror hover into the state machine.
  useEffect(() => {
    if (hover && "value" in hover) hover.value = hovered;
  }, [hover, hovered]);

  // Free the WASM instance on unmount.
  useEffect(() => () => rive?.cleanup?.(), [rive]);

  return <RiveComponent style={{ width: "100%", height: "100%" }} />;
}

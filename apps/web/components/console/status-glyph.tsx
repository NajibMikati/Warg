"use client";

/*
 * StatusGlyph — warg's signature pre-attentive integrity/decision mark.
 * See DESIGN.md §4, PRIMITIVES.md (the 8 primitives), LINEAR-FORENSICS.md §2.
 *
 * ONE parameterized SVG, never N separate icons:
 *   - entity (shape / silhouette) reads BEFORE text: event → circle, run →
 *     rounded square, checkpoint → hexagon.
 *   - state (color + fill/mark on the active part, neutral track) reads the
 *     integrity/decision status. Color comes ONLY from the wired status tokens
 *     (DESIGN.md §2) via Tailwind text-* classes + currentColor — never hardcoded.
 *
 * State → token + treatment (DESIGN.md is the tie-break on color):
 *   neutral  → faint   · empty ring
 *   pending  → pending (grey)  · dashed ring
 *   held     → blocked (amber) · half-fill
 *   verified → verified (green)· full fill + check
 *   blocked  → blocked (amber) · alert (!)        ── shares amber with held,
 *   tampered → tampered (red)  · ✕                    differs by MARK not color
 *   reversed → accent (indigo small-glyph tint) · undo ↺
 *
 * 16px default, 14px dense; ~1.5px stroke (in the 16-unit viewBox).
 */

import { useId } from "react";
import { cn } from "@/lib/utils";

export type GlyphEntity = "event" | "run" | "checkpoint";
export type GlyphState =
  | "verified"
  | "pending"
  | "held"
  | "blocked"
  | "tampered"
  | "reversed"
  | "neutral";

/** state → Tailwind text color (resolves a wired status token; never a literal). */
const STATE_COLOR: Record<GlyphState, string> = {
  verified: "text-verified",
  pending: "text-pending",
  held: "text-blocked",
  blocked: "text-blocked",
  tampered: "text-tampered",
  reversed: "text-accent",
  neutral: "text-faint",
};

// Pointy-top hexagon, circumradius ~6.6 about (8,8), in the 16-unit viewBox.
const HEX = "M8 1.4 13.72 4.7 13.72 11.3 8 14.6 2.28 11.3 2.28 4.7Z";

/** The entity silhouette, reused for the visible outline, the fill clip, and the
 *  fill area. Only styling props are passed in; geometry is fixed per entity. */
function Geometry({
  entity,
  ...rest
}: { entity: GlyphEntity } & React.SVGAttributes<SVGElement>) {
  switch (entity) {
    case "event":
      return <circle cx={8} cy={8} r={6.25} {...rest} />;
    case "run":
      return <rect x={1.75} y={1.75} width={12.5} height={12.5} rx={3.6} {...rest} />;
    case "checkpoint":
      return <path d={HEX} {...rest} />;
  }
}

export function StatusGlyph({
  entity,
  state,
  size,
  dense,
  title,
  className,
}: {
  entity: GlyphEntity;
  state: GlyphState;
  /** Explicit px size; overrides `dense`. */
  size?: number;
  /** 14px dense rows (vs 16px default). */
  dense?: boolean;
  /** Accessible label; defaults to "<state> <entity>". */
  title?: string;
  className?: string;
}) {
  const px = size ?? (dense ? 14 : 16);
  const clipId = `wg-glyph-${useId()}`;
  const color = STATE_COLOR[state];
  const sw = 1.5;
  const label = title ?? `${state} ${entity}`;

  const dashed = state === "pending";
  const isNeutral = state === "neutral";
  const fill = state === "verified" ? "full" : state === "held" ? "half" : "none";
  const mark: "check" | "cross" | "alert" | "undo" | null =
    state === "verified"
      ? "check"
      : state === "tampered"
        ? "cross"
        : state === "blocked"
          ? "alert"
          : state === "reversed"
            ? "undo"
            : null;

  return (
    <svg
      width={px}
      height={px}
      viewBox="0 0 16 16"
      fill="none"
      role="img"
      aria-label={label}
      className={cn("shrink-0", className)}
    >
      <title>{label}</title>

      {/* fill — clipped to the entity shape (full for verified, lower-half for held) */}
      {fill !== "none" && (
        <>
          <clipPath id={clipId}>
            <Geometry entity={entity} />
          </clipPath>
          <g clipPath={`url(#${clipId})`} className={color}>
            <rect
              x={0}
              y={fill === "half" ? 8 : 0}
              width={16}
              height={fill === "half" ? 8 : 16}
              fill="currentColor"
              fillOpacity={fill === "full" ? 0.18 : 0.9}
            />
          </g>
        </>
      )}

      {/* outline — the ring/track (state color, or faint when neutral) */}
      <Geometry
        entity={entity}
        className={isNeutral ? "text-faint" : color}
        fill="none"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinejoin="round"
        {...(dashed ? { strokeDasharray: "2 2" } : {})}
      />

      {/* state mark — drawn on the active part in the state color */}
      {mark && (
        <g
          className={color}
          stroke="currentColor"
          strokeWidth={sw}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        >
          {mark === "check" && <path d="M5.2 8.25 7.1 10.1 10.9 6.2" />}
          {mark === "cross" && (
            <>
              <path d="M5.7 5.7 10.3 10.3" />
              <path d="M10.3 5.7 5.7 10.3" />
            </>
          )}
          {mark === "alert" && (
            <>
              <path d="M8 4.8 8 8.7" />
              <circle cx={8} cy={11} r={0.4} fill="currentColor" stroke="none" />
            </>
          )}
          {mark === "undo" && (
            <>
              <path d="M5.8 7.2 H9 a2.8 2.8 0 1 1 -2.8 2.8" />
              <path d="M5.8 7.2 7.3 5.9 M5.8 7.2 7.3 8.6" />
            </>
          )}
        </g>
      )}
    </svg>
  );
}

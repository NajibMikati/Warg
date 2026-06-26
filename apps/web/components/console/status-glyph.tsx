"use client";

/*
 * StatusGlyph — warg's signature pre-attentive integrity/decision mark.
 * See DESIGN.md §4, PRIMITIVES.md (the 8 primitives), LINEAR-FORENSICS.md §2.
 *
 * ONE parameterized SVG, never N separate icons. STATE is the only visual channel
 * (it's what varies inside a real list — events, runs, and checkpoints each live on
 * their own page, so shape would carry no information and just add fuss at 14px).
 * Shape is always a circle (calmest silhouette, reads best with a mark inside).
 * `entity` stays in the API (optional) for a possible future mixed view, but no
 * longer drives the shape.
 *
 * State → token + treatment (color ONLY from wired status tokens, DESIGN.md §2,
 * via Tailwind text-* + currentColor — never hardcoded; DESIGN.md is the tie-break):
 *   neutral  → faint    · empty ring
 *   pending  → pending (grey)  · dashed ring
 *   held     → blocked (amber) · half-fill
 *   verified → verified (green)· full fill + check
 *   blocked  → blocked (amber) · alert (!)        ── shares amber with held,
 *   tampered → tampered (red)  · ✕                    differs by MARK not color
 *   reversed → muted (neutral grey) · undo ↺      ── grey, NOT accent: a settled
 *              past-tense state must not read as interactive; the mark carries it.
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
  reversed: "text-muted",
  neutral: "text-faint",
};

/** The glyph silhouette — always a circle (see header). Reused for the visible
 *  outline and the fill clip. Only styling props are passed in. */
function Geometry(rest: React.SVGAttributes<SVGElement>) {
  return <circle cx={8} cy={8} r={6.25} {...rest} />;
}

export function StatusGlyph({
  entity,
  state,
  size,
  dense,
  title,
  className,
}: {
  /** Optional — kept for a future mixed view; does NOT affect the rendered shape. */
  entity?: GlyphEntity;
  state: GlyphState;
  /** Explicit px size; overrides `dense`. */
  size?: number;
  /** 14px dense rows (vs 16px default). */
  dense?: boolean;
  /** Accessible label; defaults to "<state>" (+ entity when provided). */
  title?: string;
  className?: string;
}) {
  const px = size ?? (dense ? 14 : 16);
  const clipId = `wg-glyph-${useId()}`;
  const color = STATE_COLOR[state];
  const sw = 1.5;
  const label = title ?? (entity ? `${state} ${entity}` : state);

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
            <Geometry />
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
              {/* U-turn arrow for reversed/rolled-back: up the right, over the
                  top, back down the left — reads as "went back" and never as a
                  concentric ring. Centered in the (8,8) circle. */}
              <path d="M9.4 10.3 V7.1 A1.4 1.4 0 0 0 6.6 7.1 V10.3" />
              <path d="M6.6 10.3 5.75 9.45 M6.6 10.3 7.45 9.45" />
            </>
          )}
        </g>
      )}
    </svg>
  );
}

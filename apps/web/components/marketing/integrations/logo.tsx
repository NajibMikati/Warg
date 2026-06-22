"use client";

/*
 * ConnectorLogo - one uniform logo tile used everywhere on the integrations
 * surface (hero, featured, grid, per-connector pages). Marks are real vector
 * logos (Simple Icons / official brand SVGs via the shared BRAND registry), so
 * they stay razor-sharp at any size, never blurry raster. One treatment: a
 * white rounded-square tile with a hairline ring, the brand's own mark centered,
 * same optical glyph ratio at every size. Pass `size` in px; the radius and
 * glyph scale with it so a row of tiles reads as one calm system.
 */

import { BRAND } from "@/app/console/settings/brand-marks";
import { cn } from "@/lib/utils";

export function ConnectorLogo({
  name,
  size = 44,
  className,
}: {
  name: string;
  size?: number;
  className?: string;
}) {
  const brand = BRAND[name];
  const Logo = brand?.logo;
  const Icon = brand?.icon;
  const color = brand?.color ?? "#6B7280";
  const glyph = Math.round(size * 0.5);
  const radius = Math.round(size * 0.27);

  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center bg-white ring-1 ring-black/[0.07]",
        "shadow-[0_1px_2px_rgba(16,18,29,0.06),0_4px_12px_-6px_rgba(16,18,29,0.12)]",
        className,
      )}
      style={{ width: size, height: size, borderRadius: radius, color }}
    >
      {Logo ? (
        <Logo size={glyph} color={color} />
      ) : Icon ? (
        <Icon size={glyph} color={color} />
      ) : (
        <span className="font-semibold leading-none" style={{ color, fontSize: glyph - 4 }}>
          {name.charAt(0).toUpperCase()}
        </span>
      )}
    </span>
  );
}

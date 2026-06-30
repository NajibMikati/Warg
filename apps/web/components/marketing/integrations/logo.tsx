"use client";

/*
 * ConnectorLogo - one uniform logo tile used everywhere on the integrations
 * surface (hero, featured, grid, per-connector pages). External marks come from
 * Context.dev Logo Link (the same source as the console connector marks) when
 * NEXT_PUBLIC_LOGOLINK_KEY is set, with the bundled Simple Icon / official brand
 * SVG kept UNDERNEATH as a razor-sharp fallback if the image fails or the key is
 * unset. One treatment: a white rounded-square tile with a hairline ring, the
 * brand's own mark centered, same optical glyph ratio at every size. Pass `size`
 * in px; the radius and glyph scale with it so a row of tiles reads as one calm
 * system.
 */

import { BRAND, logoDomainFor } from "@/app/console/settings/brand-marks";
import { LogoLinkFill } from "@/components/marketing/brand-marks";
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
  // Fallback glyph fills more of the tile so a bundled mark (e.g. Sheets) reads
  // at a similar size to the full-bleed Logo Link app-icons next to it.
  const glyph = Math.round(size * 0.62);
  const radius = Math.round(size * 0.27);

  const bundled = Logo ? (
    <Logo size={glyph} color={color} />
  ) : Icon ? (
    <Icon size={glyph} color={color} />
  ) : (
    <span className="font-semibold leading-none" style={{ color, fontSize: glyph - 4 }}>
      {name.charAt(0).toUpperCase()}
    </span>
  );

  return (
    <span
      className={cn(
        "relative grid shrink-0 place-items-center overflow-hidden bg-white ring-1 ring-black/[0.07]",
        "shadow-[0_1px_2px_rgba(16,18,29,0.06),0_4px_12px_-6px_rgba(16,18,29,0.12)]",
        className,
      )}
      style={{ width: size, height: size, borderRadius: radius, color }}
    >
      <span aria-hidden className="absolute inset-0 grid place-items-center">
        {bundled}
      </span>
      <LogoLinkFill domain={logoDomainFor(name)} alt={`${name} logo`} />
    </span>
  );
}

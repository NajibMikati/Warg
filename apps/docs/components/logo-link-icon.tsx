"use client";

/*
 * Logo Link fill for the docs connector nav icons. Logo Link delivers square,
 * full-bleed brand app-icons (own background), so the image BECOMES the tile,
 * edge to edge, matching the marketing/app treatment. Renders an absolutely
 * positioned image to fill its parent (which must be `relative overflow-hidden`);
 * the bundled Simple Icon underneath shows if the key is unset (returns null) or
 * the image fails (onError hides it), so the nav never breaks.
 */

export function LogoLinkFill({ domain, alt }: { domain: string | null; alt: string }) {
  const logoLinkId = process.env.NEXT_PUBLIC_LOGOLINK_KEY;
  if (!domain || !logoLinkId) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`https://logos.context.dev/?publicClientId=${logoLinkId}&domain=${domain}`}
      alt={alt}
      loading="lazy"
      className="absolute inset-0 h-full w-full object-cover"
      onError={(e) => {
        e.currentTarget.style.display = "none";
      }}
    />
  );
}

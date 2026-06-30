"use client";

/*
 * Logo Link overlay for the docs connector nav icons. When
 * NEXT_PUBLIC_LOGOLINK_KEY is set and a domain is given, it layers the live
 * full-color Context.dev CDN logo over the bundled Simple Icon fallback; if the
 * key is unset or the image fails to load, the bundled mark shows through, so the
 * nav never breaks. Mirrors the marketing/app LogoLinkOverlay so docs match the
 * rest of the site.
 */

import type { ReactNode } from "react";

export function LogoLinkIcon({
  domain,
  size,
  alt,
  children,
}: {
  domain: string | null;
  size: number;
  alt: string;
  children: ReactNode;
}) {
  const logoLinkId = process.env.NEXT_PUBLIC_LOGOLINK_KEY;
  if (!domain || !logoLinkId) return <>{children}</>;
  return (
    <span className="relative inline-grid place-items-center" style={{ width: size, height: size }}>
      <span aria-hidden className="absolute inset-0 grid place-items-center">
        {children}
      </span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`https://logos.context.dev/?publicClientId=${logoLinkId}&domain=${domain}`}
        alt={alt}
        loading="lazy"
        className="relative object-contain"
        style={{ width: size, height: size }}
        onError={(e) => {
          e.currentTarget.style.display = "none";
        }}
      />
    </span>
  );
}

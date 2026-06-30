"use client";

/*
 * Shared framework brand marks for the landing page.
 *
 * FRAMEWORK_BRANDS is the full integration set (used by the "Drop warg in front
 * of any agent" strip). Seven have real Simple Icons / the official OpenAI path;
 * three (LlamaIndex, AutoGen, Mastra) aren't in Simple Icons, so they fall back
 * to a clean monochrome monogram - same treatment the strip shipped with.
 *
 * VECTOR_BRANDS is the icon-only subset (no monograms) for places that crossfade
 * marks at small sizes, like the section-5 diagram, where letterforms read as
 * noise.
 */

import {
  SiAnthropic,
  SiLangchain,
  SiLanggraph,
  SiCrewai,
  SiVercel,
  SiPydantic,
} from "@icons-pack/react-simple-icons";

const OPENAI_PATH =
  "M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z";

export type FrameworkId =
  | "openai"
  | "anthropic"
  | "langchain"
  | "langgraph"
  | "llamaindex"
  | "crewai"
  | "autogen"
  | "vercel"
  | "pydantic"
  | "mastra";

type Brand = { id: FrameworkId; name: string };

/* Full integration set, in strip order. */
export const FRAMEWORK_BRANDS: Brand[] = [
  { id: "openai", name: "OpenAI" },
  { id: "anthropic", name: "Anthropic" },
  { id: "langchain", name: "LangChain" },
  { id: "langgraph", name: "LangGraph" },
  { id: "llamaindex", name: "LlamaIndex" },
  { id: "crewai", name: "CrewAI" },
  { id: "autogen", name: "AutoGen" },
  { id: "vercel", name: "Vercel AI SDK" },
  { id: "pydantic", name: "Pydantic AI" },
  { id: "mastra", name: "Mastra" },
];

/* Marks without a Simple Icon fall back to a clean monogram. */
const MONOGRAM: Partial<Record<FrameworkId, string>> = {
  llamaindex: "ll",
  autogen: "AG",
  mastra: "M",
};

/* Icon-only subset (no monograms) for small crossfading contexts. */
export const VECTOR_BRANDS: Brand[] = FRAMEWORK_BRANDS.filter((b) => !MONOGRAM[b.id]);

export function OpenAIMark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d={OPENAI_PATH} />
    </svg>
  );
}

function Monogram({ text, size }: { text: string; size: number }) {
  return (
    <span
      aria-hidden
      className="inline-flex items-center justify-center font-semibold leading-none tracking-tight"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.62) }}
    >
      {text}
    </span>
  );
}

/* The bundled monochrome mark (Simple Icon / OpenAI path / monogram). Used on its
 * own when Logo Link is off, and as the fallback behind the live logo when it's on. */
function BundledMark({ id, size }: { id: FrameworkId; size: number }) {
  switch (id) {
    case "openai":
      return <OpenAIMark size={size} />;
    case "anthropic":
      return <SiAnthropic size={size} aria-hidden />;
    case "langchain":
      return <SiLangchain size={size} aria-hidden />;
    case "langgraph":
      return <SiLanggraph size={size} aria-hidden />;
    case "crewai":
      return <SiCrewai size={size} aria-hidden />;
    case "vercel":
      return <SiVercel size={size} aria-hidden />;
    case "pydantic":
      return <SiPydantic size={size} aria-hidden />;
    default:
      return <Monogram text={MONOGRAM[id] ?? id} size={size} />;
  }
}

/* Domains for Logo Link. `null` keeps the bundled mark (no clean per-product
 * domain logo: LangGraph and AutoGen resolve to their parent's mark). */
const FRAMEWORK_DOMAINS: Record<FrameworkId, string | null> = {
  openai: "openai.com",
  anthropic: "anthropic.com",
  langchain: "langchain.com",
  langgraph: null,
  llamaindex: "llamaindex.ai",
  crewai: "crewai.com",
  autogen: null,
  vercel: "vercel.com",
  pydantic: "pydantic.dev",
  mastra: "mastra.ai",
};

/*
 * Shared Logo Link overlay. When NEXT_PUBLIC_LOGOLINK_KEY is set and a domain is
 * given, it layers the live full-color Context.dev CDN logo over the bundled
 * fallback mark; if the key is unset or the image fails, the bundled mark shows
 * through untouched, so a surface never breaks. This is the single source every
 * external logo on the site routes through (framework strip, integrations grid,
 * docs, how-it-works model marks).
 */
export function LogoLinkOverlay({
  domain,
  size,
  alt,
  children,
}: {
  domain: string | null;
  size: number;
  alt: string;
  children: React.ReactNode;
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

/*
 * External framework logos come from Context.dev Logo Link when
 * NEXT_PUBLIC_LOGOLINK_KEY is set, the same source as the console connector
 * marks. The bundled monochrome mark stays underneath as a graceful fallback if
 * the image fails or the key is unset, so the strip never breaks. Note: Logo
 * Link returns FULL-COLOR logos, so enabling the key turns this strip from
 * monochrome to color.
 */
export function FrameworkMark({ id, size = 22 }: { id: FrameworkId; size?: number }) {
  return (
    <LogoLinkOverlay domain={FRAMEWORK_DOMAINS[id]} size={size} alt={`${id} logo`}>
      <BundledMark id={id} size={size} />
    </LogoLinkOverlay>
  );
}

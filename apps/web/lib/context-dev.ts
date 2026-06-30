/**
 * CONTEXT.DEV, server-side brand intelligence wrapper.
 *
 * Turns a domain, work email, company name, or stock ticker into a full brand
 * profile (logos, colors, description, slogan, socials, industry, address,
 * links, stock) via the official `context.dev` SDK.
 *
 * SERVER ONLY. It reads CONTEXT_DEV_API_KEY from the environment and must never
 * be imported into a client component or shipped to the browser. Call it from a
 * route handler or server action (see app/api/brand/route.ts).
 *
 * Results are cached in-process with a short TTL on top of the API's own
 * ~3-month cache, so repeated lookups do not burn credits or latency. Each live
 * lookup costs ~10 Context.dev credits, the cache keeps that to one per key.
 */

import ContextDev from "context.dev";

/** Exactly one lookup key. Email rejects free/disposable inboxes (422 upstream). */
export type BrandInput =
  | { domain: string }
  | { email: string }
  | { name: string }
  | { ticker: string };

type BrandRetrieveResult = Awaited<ReturnType<ContextDev["brand"]["retrieve"]>>;
/** The parsed brand object returned to callers. */
export type BrandProfile = NonNullable<BrandRetrieveResult["brand"]>;

/** Thrown when CONTEXT_DEV_API_KEY is not configured (distinct from API errors). */
export class ContextDevConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ContextDevConfigError";
  }
}

let client: ContextDev | null = null;

/** Lazily build the SDK client, validating the key is present first. */
function getClient(): ContextDev {
  if (client) return client;
  const apiKey = process.env.CONTEXT_DEV_API_KEY;
  if (!apiKey) {
    throw new ContextDevConfigError(
      "CONTEXT_DEV_API_KEY is not set. Add it to your env (.env / apps/web/.env.local), " +
        "your Vercel project env, and Cursor Cloud Secrets. Get a key at " +
        "https://www.context.dev/dashboard/api-keys.",
    );
  }
  client = new ContextDev({ apiKey });
  return client;
}

/* ── In-process TTL cache ──────────────────────────────────────────────────
 * A small Map keyed by the normalized input. The Context.dev API already caches
 * brand data ~3 months server-side; this just avoids repeat round-trips (and
 * credits) within a single server's lifetime. */
const TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const cache = new Map<string, { at: number; profile: BrandProfile }>();

function cacheKey(input: BrandInput): string {
  if ("domain" in input) return `domain:${input.domain.toLowerCase()}`;
  if ("email" in input) return `email:${input.email.toLowerCase()}`;
  if ("name" in input) return `name:${input.name.trim().toLowerCase()}`;
  return `ticker:${input.ticker.toUpperCase()}`;
}

/**
 * Resolve a full brand profile for a domain, email, company name, or ticker.
 *
 * Returns the parsed `brand` object. Throws `ContextDevConfigError` when the key
 * is missing, or one of the SDK's `APIError` subclasses on an upstream failure
 * (e.g. 422 for a free/disposable email, 429 when rate-limited).
 *
 * Pass `{ fresh: true }` to bypass the in-process cache for this lookup.
 */
export async function getBrand(
  input: BrandInput,
  opts: { fresh?: boolean } = {},
): Promise<BrandProfile> {
  const key = cacheKey(input);
  if (!opts.fresh) {
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < TTL_MS) return hit.profile;
  }

  const brand = getClient().brand;
  const res =
    "domain" in input
      ? await brand.retrieve({ domain: input.domain })
      : "email" in input
        ? await brand.retrieveByEmail({ email: input.email })
        : "name" in input
          ? await brand.retrieveByName({ name: input.name })
          : await brand.retrieveByTicker({ ticker: input.ticker });

  const profile = res.brand as BrandProfile | undefined;
  if (!profile) {
    throw new Error("Context.dev returned no brand data for this input.");
  }
  cache.set(key, { at: Date.now(), profile });
  return profile;
}

/** True when the API key is configured. Handy for routes and health checks. */
export function isContextDevConfigured(): boolean {
  return Boolean(process.env.CONTEXT_DEV_API_KEY);
}

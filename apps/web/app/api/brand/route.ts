/**
 * BRAND INTELLIGENCE, /api/brand
 *
 * GET ?domain=stripe.com    → full brand profile (logos, colors, socials, ...)
 * GET ?email=a@stripe.com   → same, resolved from the email's domain
 * GET ?name=Stripe          → resolved by company name
 * GET ?ticker=AAPL          → resolved by stock ticker
 *
 * Exactly one of domain/email/name/ticker is required. Backed by the Context.dev
 * Brand API through the server-only wrapper (lib/context-dev.ts), which caches
 * results so repeated lookups do not burn credits. The API key never leaves the
 * server. Reads are open in v0, consistent with the other GET routes; the cache
 * plus the API's own ~3-month cache keep credit use bounded.
 */

import { NextResponse } from "next/server";
import { APIError } from "context.dev";
import { getBrand, ContextDevConfigError, type BrandInput } from "@/lib/context-dev";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse> {
  const { searchParams } = new URL(request.url);
  const domain = searchParams.get("domain")?.trim();
  const email = searchParams.get("email")?.trim();
  const name = searchParams.get("name")?.trim();
  const ticker = searchParams.get("ticker")?.trim();

  const provided = [domain, email, name, ticker].filter(Boolean);
  if (provided.length === 0) {
    return NextResponse.json(
      { error: "missing_input", message: "Provide exactly one of: domain, email, name, ticker." },
      { status: 400 },
    );
  }
  if (provided.length > 1) {
    return NextResponse.json(
      { error: "ambiguous_input", message: "Provide only one of: domain, email, name, ticker." },
      { status: 400 },
    );
  }

  const input: BrandInput = domain
    ? { domain }
    : email
      ? { email }
      : name
        ? { name }
        : { ticker: ticker! };

  try {
    const brand = await getBrand(input);
    return NextResponse.json({ brand });
  } catch (err) {
    if (err instanceof ContextDevConfigError) {
      return NextResponse.json({ error: "context_dev_unconfigured", message: err.message }, { status: 503 });
    }
    if (err instanceof APIError) {
      return NextResponse.json(
        { error: "context_dev_error", message: err.message },
        { status: err.status ?? 502 },
      );
    }
    return NextResponse.json({ error: "unknown_error", message: String(err) }, { status: 500 });
  }
}

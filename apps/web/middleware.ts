import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/*
 * Host-based routing for a single Next deployment serving two surfaces:
 *
 *   trywarg.vercel.app            → the public landing (app/page.tsx)
 *   dashboard-trywarg.vercel.app  → the console (app/console)   ← flat alias
 *   dashboard.trywarg.com         → the console (app/console)   ← future custom domain
 *
 * On the dashboard host we rewrite the bare root to /console so the product is
 * the home page there; the console's own /console/* routes pass through. Both
 * hosts share one codebase, so no second deploy or multi-zone rewrite is needed.
 * Local dev (no subdomain) is unaffected and serves the landing at /.
 *
 * We match both a "dashboard." subdomain (real custom domain) and a "dashboard-"
 * prefix, because Vercel only issues flat <label>.vercel.app names — you cannot
 * nest dashboard.trywarg.vercel.app, so the free console host is dashboard-trywarg.
 */
function isDashboardHost(host: string): boolean {
  return host.startsWith("dashboard.") || host.startsWith("dashboard-");
}

export function middleware(req: NextRequest) {
  const host = req.headers.get("host") ?? "";
  const { pathname } = req.nextUrl;

  if (isDashboardHost(host) && pathname === "/") {
    const url = req.nextUrl.clone();
    url.pathname = "/console";
    return NextResponse.rewrite(url);
  }

  return NextResponse.next();
}

export const config = {
  // Skip Next internals, API routes, docs (Pages Router), and static assets.
  matcher: ["/((?!_next/|api/|docs|favicon.ico|.*\\..*).*)"],
};

import { SiteHeader } from "@/components/marketing/site-header";

/*
 * Public landing — trywarg.vercel.app.
 *
 * Intentionally blank below the nav for now: we're building the marketing site
 * up section by section, starting with the navigation. The console lives on the
 * dashboard subdomain (see middleware.ts + lib/site.ts).
 */
export default function Landing() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="pt-16" />
    </div>
  );
}

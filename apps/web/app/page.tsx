import { SiteHeader } from "@/components/marketing/site-header";
import { Hero } from "@/components/marketing/hero";

/*
 * Public landing — trywarg.vercel.app.
 *
 * Built section by section. The hero (placeholder copy) is first; the console
 * lives on the dashboard subdomain (see middleware.ts + lib/site.ts).
 */
export default function Landing() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main>
        <Hero />
      </main>
    </div>
  );
}

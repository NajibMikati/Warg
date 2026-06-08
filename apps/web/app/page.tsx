import { SiteHeader } from "@/components/marketing/site-header";
import { Hero } from "@/components/marketing/hero";
import { BentoSection } from "@/components/marketing/bento";
import { FeatureTabs } from "@/components/marketing/feature-tabs";
import { FrameworkStrip } from "@/components/marketing/framework-strip";
import { HowItWorks } from "@/components/marketing/how-it-works";

/*
 * Public landing — trywarg.vercel.app.
 *
 * Built section by section. The console lives on the dashboard host (see
 * middleware.ts + lib/site.ts).
 */
export default function Landing() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main>
        <Hero />
        <BentoSection />
        <FeatureTabs />
        <FrameworkStrip />
        <HowItWorks />
      </main>
    </div>
  );
}

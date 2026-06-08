import { SiteHeader } from "@/components/marketing/site-header";
import { Hero } from "@/components/marketing/hero";
import { BentoSection } from "@/components/marketing/bento";
import { FeatureTabs } from "@/components/marketing/feature-tabs";
import { FrameworkStrip } from "@/components/marketing/framework-strip";
import { HowItWorks } from "@/components/marketing/how-it-works";
import { Section6_TrustBar } from "@/components/marketing/trust-bar";
import { Section7_Footer } from "@/components/marketing/footer";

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
        {/* Sections render top-to-bottom in this exact numbered order. */}
        <Hero /> {/* 1 — Hero */}
        <BentoSection /> {/* 2 — Capability bento */}
        <FrameworkStrip /> {/* 3 — Framework strip ("Drop warg in front of any agent") */}
        <FeatureTabs /> {/* 4 — Tabbed feature demo */}
        <HowItWorks /> {/* 5 — How it works (diagram | divider | code) */}
        <Section6_TrustBar /> {/* 6 — Security / trust bar */}
        <Section7_Footer /> {/* 7 — Final CTA + footer */}
      </main>
    </div>
  );
}

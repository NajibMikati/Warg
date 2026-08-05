import { SiteHeader } from "@/components/marketing/site-header";
import { Hero } from "@/components/marketing/hero";
import {
  HoldEverythingSection,
  HowWargWorksSection,
  LiveInMinutesSection,
} from "@/components/marketing/pillar-rows";
import { FrameworkStrip } from "@/components/marketing/framework-strip";
import { Section6_TrustBar } from "@/components/marketing/trust-bar";
import { Section7_Footer } from "@/components/marketing/footer";

/*
 * Public landing - trywarg.vercel.app.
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
        <Hero /> {/* 1 - Hero (floating action pills + trusted-by strip) */}
        <HowWargWorksSection /> {/* 2 - The loop (record -> hold -> undo) */}
        <FrameworkStrip /> {/* 3 - Mid-page breather: "Drop warg in front of any agent" */}
        <HoldEverythingSection /> {/* 4 - Rules 2-up */}
        <LiveInMinutesSection /> {/* 5 - Numbered 3-up */}
        <Section6_TrustBar /> {/* 6 - Security / trust bar */}
        <Section7_Footer /> {/* 7 - Final CTA + footer */}
      </main>
    </div>
  );
}

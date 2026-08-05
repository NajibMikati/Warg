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
        {/* The marketing argument, in order: what it does (the loop), the
         * depth behind it (control + proof), it fits your stack, it takes
         * minutes, you can trust it, act. */}
        <Hero /> {/* 1 - Hero (floating action pills) */}
        <HowWargWorksSection /> {/* 2 - The loop (record -> hold -> undo) */}
        <HoldEverythingSection /> {/* 3 - Depth: control + tamper-proof */}
        <FrameworkStrip /> {/* 4 - Breather: works with any agent */}
        <LiveInMinutesSection /> {/* 5 - Onboarding: three steps, no code */}
        <Section6_TrustBar /> {/* 6 - Security / trust bar */}
        <Section7_Footer /> {/* 7 - Final CTA + footer */}
      </main>
    </div>
  );
}

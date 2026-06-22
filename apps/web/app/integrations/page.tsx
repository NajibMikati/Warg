"use client";

import Link from "next/link";
import { SiteHeader } from "@/components/marketing/site-header";
import { Section7_Footer } from "@/components/marketing/footer";
import { Eyebrow, SectionHeading } from "@/components/marketing/product/primitives";
import { HeroConvergence } from "@/components/marketing/integrations/hero-convergence";
import {
  FeaturedConnectors,
  ExploreGrid,
  UniversalEnterprise,
} from "@/components/marketing/integrations/cards";
import { IntegrationsFaq } from "@/components/marketing/integrations/faq";
import { CONTAINER } from "@/lib/integrations";

/*
 * INTEGRATIONS - the connector landing, modeled section-by-section on
 * lovable.dev/connect but rendered in warg's restraint: one warm off-white
 * marketing base (bg-marketing, from the design system), Inter + JetBrains Mono,
 * one indigo accent (no rainbow), sentence-case headlines with periods. The hero
 * is a Canvas convergence scene (curved wires + inward pulses into the warg
 * mark); copy and visual compose as one tight unit. Every connector card routes
 * to its own /integrations/[slug] page. No console/app changes.
 */
export default function IntegrationsPage() {
  const delay = (ms: number) => ({ ["--hero-delay" as string]: `${ms}ms` });
  return (
    <div className="min-h-screen bg-marketing">
      <SiteHeader />
      <main>
        {/* ── Hero: copy + convergence visual as one composed unit ───────── */}
        <section className="px-5 pb-12 pt-28 sm:pt-32">
          <div className={CONTAINER}>
            <div className="mx-auto max-w-3xl text-center">
              <div className="warg-hero-item flex justify-center" style={delay(0)}>
                <Eyebrow>Integrations</Eyebrow>
              </div>
              <SectionHeading as="h1" className="warg-hero-item mt-4" style={delay(80)}>
                Govern every tool your agents touch.
              </SectionHeading>
              <p
                className="warg-hero-item mx-auto mt-5 max-w-xl text-balance text-[16px] leading-relaxed text-muted sm:text-[18px]"
                style={delay(160)}
              >
                Native connectors for the systems your agents act on, and the universal MCP connector
                for everything else.
              </p>
              <div className="warg-hero-item mt-7 flex justify-center" style={delay(240)}>
                <Link
                  href="#explore"
                  className="inline-flex h-10 items-center rounded-lg bg-primary px-5 text-[14px] font-medium tracking-[-0.01em] text-primary-foreground outline-none transition-[background-color,transform] duration-150 ease-out hover:bg-primary-hover active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-accent/50"
                >
                  Browse connectors
                </Link>
              </div>
            </div>

            <div className="warg-hero-item mt-10 sm:mt-12" style={delay(340)}>
              <HeroConvergence />
            </div>
          </div>
        </section>

        <FeaturedConnectors />
        <ExploreGrid />
        <UniversalEnterprise />
        <IntegrationsFaq />

        <Section7_Footer
          cta={{
            title: "Govern every tool",
            accent: "your agents touch.",
            subtitle:
              "Native connectors for the systems your agents act on, and the universal MCP connector for everything else.",
          }}
        />
      </main>
    </div>
  );
}

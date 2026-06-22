"use client";

import Link from "next/link";
import { SiteHeader } from "@/components/marketing/site-header";
import { Section7_Footer } from "@/components/marketing/footer";
import { Eyebrow, SectionHeading } from "@/components/marketing/product/primitives";
import { WireConvergence } from "@/components/marketing/integrations/wire-convergence";
import {
  FeaturedConnectors,
  ExploreGrid,
  UniversalEnterprise,
} from "@/components/marketing/integrations/cards";
import { IntegrationsFaq } from "@/components/marketing/integrations/faq";

/*
 * INTEGRATIONS - the connector landing, modeled section-by-section on
 * lovable.dev/connect but rendered in warg's restraint (warm off-white bg, Inter
 * + JetBrains Mono, one indigo accent, sentence-case headlines with periods, no
 * rainbow). Hero: a wire-convergence visual drawing every connector into the
 * warg mark. Then featured wow cards, the descriptor-derived explore grid (every
 * card links to docs), the universal MCP + enterprise pair, an FAQ, and the
 * shared closing CTA. No console/app changes.
 */
export default function IntegrationsPage() {
  // Warm off-white marketing background, distinct from the cooler app base.
  const delay = (ms: number) => ({ ["--hero-delay" as string]: `${ms}ms` });
  return (
    <div className="min-h-screen" style={{ backgroundColor: "#FCFBF9" }}>
      <SiteHeader />
      <main>
        {/* ── Hero ──────────────────────────────────────────────────────── */}
        <section className="relative overflow-hidden px-5 pb-10 pt-28 sm:pt-32 lg:pt-36">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 -z-10"
            style={{
              background:
                "radial-gradient(48% 42% at 50% 0%, rgb(var(--accent) / 0.05), transparent 70%)",
            }}
          />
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
            <div className="warg-hero-item mt-8 flex justify-center" style={delay(240)}>
              <Link
                href="/docs/connectors"
                className="inline-flex h-10 items-center rounded-lg bg-primary px-5 text-[14px] font-medium tracking-[-0.01em] text-primary-foreground outline-none transition-[background-color,transform] duration-150 ease-out hover:bg-primary-hover active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-accent/50"
              >
                Read the connector docs
              </Link>
            </div>
          </div>

          <div className="warg-hero-item mt-14 sm:mt-16" style={delay(340)}>
            <WireConvergence />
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

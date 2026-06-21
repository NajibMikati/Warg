"use client";

import { ArrowUUpLeft, ArrowsClockwise, GitBranch, Stack } from "@phosphor-icons/react";
import { SiteHeader } from "@/components/marketing/site-header";
import { Section7_Footer } from "@/components/marketing/footer";
import {
  ProductHero,
  FeatureRow,
  Breather,
  ScreenStudioSlot,
} from "@/components/marketing/product/sections";
import { EvidencePanelShowcase } from "@/components/marketing/product/showcase-evidence-panel";
import { CausalShowcase } from "@/components/marketing/product/showcase-causal";
import { ReversalsShowcase } from "@/components/marketing/product/showcase-reversals";

/*
 * REVERSIBILITY — a tour of undo: the evidence record, the causal cone, the
 * inverse executing, and the connectors it runs through. Static surfaces are the
 * real Reversibility console code; the one moment that needs motion (the undo
 * firing, the cone lighting up, "Reversed") is a Screen.studio slot.
 */
export default function ReversibilityProductPage() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main>
        <ProductHero
          eyebrow="Reversibility"
          eyebrowIcon={ArrowUUpLeft}
          annotation="/ reverse causal order"
          title="Take it back."
          subtitle="When an agent does something it shouldn't have, warg maps what happened and undoes it through your real systems, in reverse causal order."
          visual={<EvidencePanelShowcase lift />}
        />

        <FeatureRow
          eyebrow="Causal undo"
          eyebrowIcon={GitBranch}
          annotation="/ causal order"
          alt
          title="Undo that understands cause."
          body="warg builds a causal cone from entity overlap: what triggered what, in order. Undo walks it backward and stops at any pivot. Committed actions are never forced backward."
          bullets={[
            { title: "Entity overlap", desc: "Shared customer, order, or record links actions into a dependency graph." },
            { title: "Pivot stops the walk", desc: "Irreversible commits stay put. The cone never pretends past them." },
          ]}
          visual={<CausalShowcase />}
        />

        <ScreenStudioSlot
          eyebrow="The undo executing"
          eyebrowIcon={ArrowsClockwise}
          annotation="/ in reverse"
          title="Watch it reverse."
          body="The causal cone lights up, the inverse fires through your real systems in dependency order, and each step settles to reversed. Nothing pretended, nothing forced."
          label="Demo recording"
        />

        <FeatureRow
          eyebrow="Connectors"
          eyebrowIcon={Stack}
          annotation="/ real or recorded"
          flip
          title="Reverse through your actual systems."
          body="Each inverse runs through the first matching executor: your SDK handler, a signed webhook, an MCP inverse tool, or the built-in Stripe connector. Every reversal is policy-checked and recorded as a new hash-chained event."
          bullets={[
            { title: "Real or recorded", desc: "Executed when an executor matches, recorded honestly when none does." },
            { title: "Always on the chain", desc: "Linked to the original via reverses / reversed_by, with its own receipt." },
          ]}
          visual={<ReversalsShowcase />}
        />

        <Breather sub="The cone stops at any pivot. Committed actions are never forced backward.">
          Mistakes happen. They don&apos;t have to stick.
        </Breather>

        <Section7_Footer
          cta={{
            title: "Mistakes happen.",
            accent: "They don't have to stick.",
            subtitle: "Classify your actions, connect an executor, and reverse in causal order through your real systems.",
          }}
        />
      </main>
    </div>
  );
}

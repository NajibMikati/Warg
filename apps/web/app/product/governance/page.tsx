"use client";

import { ShieldCheck, Medal, ListChecks, HandPalm } from "@phosphor-icons/react";
import { SiteHeader } from "@/components/marketing/site-header";
import { Section7_Footer } from "@/components/marketing/footer";
import {
  ProductHero,
  FeatureRow,
  FeatureBand,
} from "@/components/marketing/product/sections";
import { RulesShowcase } from "@/components/marketing/product/showcase-rules";
import { TiersShowcase } from "@/components/marketing/product/showcase-tiers";
import { RuleActivityShowcase } from "@/components/marketing/product/showcase-rule-activity";
import { ApprovalsShowcase } from "@/components/marketing/product/showcase-approvals";

/*
 * GOVERNANCE - a tour of the guardrail sub-features: Rules, Rule activity,
 * Approvals, Trust tiers. Every surface is the real Governance console code,
 * fully visible: the rule list (which fires on its own in the hero), the wide
 * rule-activity log in a band, and the narrower approvals + tiers in rows. No
 * video - the live console surfaces carry the motion.
 */
export default function GovernanceProductPage() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main>
        <ProductHero
          eyebrow="Governance"
          eyebrowIcon={ShieldCheck}
          annotation="/ first-match wins"
          title="Judge every action, before it runs."
          subtitle="A first-match policy engine checks every action against rules you write in plain language, then blocks it, holds it for a human, or lets it through. Top to bottom, first match wins."
          visual={<RulesShowcase />}
        />

        <FeatureBand
          eyebrow="Rule activity"
          eyebrowIcon={ListChecks}
          annotation="/ replayed over real evidence"
          align="split"
          title="See the rules catch real traffic."
          body="Every firing is linked to the exact event that triggered it: the matched condition, the observed value, and a click straight through to the action in Monitor."
          visual={<RuleActivityShowcase />}
        />

        <FeatureRow
          eyebrow="Approvals"
          eyebrowIcon={HandPalm}
          annotation="/ approve then retry"
          flip
          title="Held for a human. Never silently."
          body="When an action crosses a rule, it becomes a pending event you approve or deny, in the console or from Slack. Approval never re-runs the action; it arms a one-shot retry the agent consumes exactly once."
          bullets={[
            { title: "One decision path", desc: "Console and Slack route through the same writer, so the record always matches." },
            { title: "Approve-then-retry", desc: "A grant fingerprinted to the exact call. The next identical retry runs once." },
          ]}
          visual={<ApprovalsShowcase />}
        />

        <FeatureRow
          eyebrow="Trust tiers"
          eyebrowIcon={Medal}
          annotation="/ earned, not assigned"
          alt
          title="Autonomy that's earned."
          body="Govern by tier, not a rule per agent. Each tier inherits a baseline. Trust is earned from a clean, verified history and revoked the moment a circuit breaker trips."
          visual={<TiersShowcase />}
        />

        <Section7_Footer
          cta={{
            title: "Trust your agents.",
            accent: "On your terms.",
            subtitle: "Write a rule in plain language and the engine enforces it at the gateway, the MCP proxy, and the SDK.",
          }}
        />
      </main>
    </div>
  );
}

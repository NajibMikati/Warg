"use client";

import { ShieldCheck, Medal, ListChecks, HandPalm, Gavel } from "@phosphor-icons/react";
import { SiteHeader } from "@/components/marketing/site-header";
import { Section7_Footer } from "@/components/marketing/footer";
import {
  ProductHero,
  FeatureRow,
  FeatureBand,
  ScreenStudioSlot,
} from "@/components/marketing/product/sections";
import { RulesShowcase } from "@/components/marketing/product/showcase-rules";
import { TiersShowcase } from "@/components/marketing/product/showcase-tiers";
import { RuleActivityShowcase } from "@/components/marketing/product/showcase-rule-activity";
import { ApprovalsShowcase } from "@/components/marketing/product/showcase-approvals";

/*
 * GOVERNANCE — a tour of the guardrail sub-features: Rules, Rule activity, Rule
 * firing, Approvals, Trust tiers. Static surfaces are the real Governance console
 * code; the one moment that needs motion (a rule firing, an action blocked) is a
 * Screen.studio slot. Rhythm is varied, not a uniform zigzag.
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
          subtitle="A first-match policy engine checks every action against your rules, then blocks it, holds it for a human, or lets it through."
          visual={<RulesShowcase lift />}
        />

        <FeatureRow
          eyebrow="Rules"
          eyebrowIcon={ShieldCheck}
          annotation="/ first-match wins"
          title="Rules that read like sentences."
          body="Write guardrails in plain language. Each row is a condition and an outcome: block, hold for approval, or alert. First match wins, top to bottom."
          bullets={[
            { title: "Plain language", desc: "Amount, action type, agent, drift score. The engine compiles what you write." },
            { title: "Drag to reorder", desc: "Priority is order. Move a stricter rule above a looser one and it takes effect immediately." },
          ]}
          visual={<RulesShowcase />}
        />

        <ScreenStudioSlot
          eyebrow="Rule firing"
          eyebrowIcon={Gavel}
          annotation="/ blocked before it runs"
          alt
          title="Watch a guardrail fire."
          body="A risky action meets a rule and stops before it reaches the world. The matched condition, the verdict, the block, in real time."
          label="Demo recording"
        />

        <FeatureBand
          eyebrow="Rule activity"
          eyebrowIcon={ListChecks}
          annotation="/ replayed over real evidence"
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

        <FeatureBand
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

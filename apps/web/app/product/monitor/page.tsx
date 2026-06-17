"use client";

import {
  Pulse,
  ShieldCheck,
  Robot,
  Coins,
  SealCheck,
  EyeSlash,
  Lightning,
} from "@phosphor-icons/react";
import { SiteHeader } from "@/components/marketing/site-header";
import { Section7_Footer } from "@/components/marketing/footer";
import { ProductHero, FeatureRow, SubFeatureGrid } from "@/components/marketing/product/sections";
import { ActivityShowcase } from "@/components/marketing/product/showcase-activity";
import { ApprovalsShowcase } from "@/components/marketing/product/showcase-approvals";
import { AgentsShowcase } from "@/components/marketing/product/showcase-agents";
import { CostsShowcase } from "@/components/marketing/product/showcase-costs";

/*
 * MONITOR — the first product page, and the benchmark for the rest.
 *
 * Structure follows Attio's product pages (eyebrow → headline → subhead → CTAs,
 * then a large product visual, then alternating copy/visual feature rows) in
 * warg's restraint. Every visual is a faithful, self-animating slice of the real
 * console surface, non-interactive by construction. Reversibility, Integrity,
 * and Governance reuse the SAME sections + frame, swapping their own showcases.
 */
export default function MonitorProductPage() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main>
        <ProductHero
          eyebrow="Monitor"
          eyebrowIcon={Pulse}
          title={
            <>
              Every action your agents take,
              <br />
              <span className="text-muted">recorded the moment it happens.</span>
            </>
          }
          subtitle="Monitor is the live, tamper-evident feed of every agent action. The timestamp, the agent, the tool call, the cost, and the outcome, hash-chained into evidence you can verify and replay."
          visual={<ActivityShowcase lift />}
        />

        <FeatureRow
          eyebrow="Approvals"
          eyebrowIcon={ShieldCheck}
          title={
            <>
              Hold the risky ones <span className="text-muted">for a human.</span>
            </>
          }
          body="When an action crosses a rule, Monitor holds it as a pending event and surfaces it here. Approve or deny in one click, in the console or from Slack. Approval never re-runs the action; it arms a one-shot retry the agent consumes exactly once."
          bullets={[
            { title: "One decision path", desc: "Console and Slack route through the same writer, so the decision, the approver, and the evidence always match." },
            { title: "Approve-then-retry", desc: "A grant fingerprinted to the exact call. The agent's next identical retry executes exactly once." },
          ]}
          visual={<ApprovalsShowcase />}
        />

        <FeatureRow
          eyebrow="Agents"
          eyebrowIcon={Robot}
          flip
          alt
          title={
            <>
              Every agent, <span className="text-muted">accounted for.</span>
            </>
          }
          body="One workspace key can carry any number of agents. Each one appears the moment it sends its first event, with its run count, status mix, and a verified column recomputed from its own chain. No registration step."
          bullets={[
            { title: "Derived, not declared", desc: "An agent exists once it acts. Counts come from a server-side rollup." },
            { title: "Recomputed integrity", desc: "The verified column is recomputed from the hash chain, never read from a stored flag." },
          ]}
          visual={<AgentsShowcase />}
        />

        <FeatureRow
          eyebrow="Costs"
          eyebrowIcon={Coins}
          title={
            <>
              Know the cost <span className="text-muted">of every decision.</span>
            </>
          }
          body="Token usage and spend are derived from what the gateway already records, attributed per agent, per model, and per run. It adds zero overhead to the agent's path, and it works for every event you have already captured."
          bullets={[
            { title: "Derived at read time", desc: "No extra column, no extra write. Cost is computed from recorded usage." },
            { title: "Per agent, model, run", desc: "Roll spend up the way you need to reason about it." },
          ]}
          visual={<CostsShowcase />}
        />

        <SubFeatureGrid
          eyebrow="Under the feed"
          eyebrowIcon={SealCheck}
          title={
            <>
              Evidence first, <span className="text-muted">by construction.</span>
            </>
          }
          items={[
            { icon: SealCheck, title: "Hash-chained", desc: "Each event's SHA-256 binds the one before it, so any edit, reorder, or deletion breaks the chain and is obvious." },
            { icon: EyeSlash, title: "Redacted at capture", desc: "Cards, secrets, and custom patterns are redacted before hashing. Only the redacted form is ever stored." },
            { icon: Lightning, title: "Fail-safe capture", desc: "Recording is async and never throws into your agent's path. Capture can never slow or break a run." },
          ]}
        />

        <Section7_Footer />
      </main>
    </div>
  );
}

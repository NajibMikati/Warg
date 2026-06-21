"use client";

import { Pulse, Path, Robot, Coins, Waveform } from "@phosphor-icons/react";
import { SiteHeader } from "@/components/marketing/site-header";
import { Section7_Footer } from "@/components/marketing/footer";
import {
  ProductHero,
  FeatureRow,
  FeatureBand,
  Breather,
  ScreenStudioSlot,
} from "@/components/marketing/product/sections";
import { ActivityShowcase } from "@/components/marketing/product/showcase-activity";
import { RunsShowcase } from "@/components/marketing/product/showcase-runs";
import { AgentsShowcase } from "@/components/marketing/product/showcase-agents";
import { CostsShowcase } from "@/components/marketing/product/showcase-costs";

/*
 * MONITOR — a tour of the pillar's sub-features: Activity, Runs, Agents, Costs.
 * Static surfaces render the real console components; the one streaming moment is
 * a Screen.studio slot. The honesty thread ("verify it yourself") runs as a quiet
 * breather. Rhythm is deliberately uneven (hero → dynamic → row → band → row →
 * breather → close), not a uniform zigzag.
 */
export default function MonitorProductPage() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main>
        <ProductHero
          eyebrow="Monitor"
          eyebrowIcon={Pulse}
          title="Nothing happens off the record."
          subtitle="Every action your agents take, hash-chained the moment it runs. The timestamp, the agent, the call, the cost, the outcome."
          visual={<ActivityShowcase lift />}
        />

        <ScreenStudioSlot
          eyebrow="Activity"
          eyebrowIcon={Waveform}
          annotation="/ live feed"
          alt
          title="Watch it land, live."
          body="The feed streams as your agents work. Each new row verifies against the chain the instant it arrives, checking to verified, in front of you."
          label="Demo recording"
        />

        <FeatureRow
          eyebrow="Runs"
          eyebrowIcon={Path}
          annotation="/ a run is a session"
          title="Every session, end to end."
          body="A run is one agent execution, derived from the event chain, never stored. Duration, actions, approvals, undos, cost, and integrity, all in one row that opens the full timeline."
          bullets={[
            { title: "Derived, not declared", desc: "Group with a stable session_id and the run appears on its own." },
            { title: "The whole arc", desc: "From first call to last, with its verified verdict recomputed live." },
          ]}
          visual={<RunsShowcase />}
        />

        <FeatureBand
          eyebrow="Agents"
          eyebrowIcon={Robot}
          alt
          title="Every agent, accounted for."
          body="One workspace key can carry any number of agents. Each appears the moment it sends its first event, with its run count, status mix, and a verified column recomputed from its own chain."
          visual={<AgentsShowcase />}
        />

        <FeatureRow
          eyebrow="Costs"
          eyebrowIcon={Coins}
          flip
          title="Know the cost of every decision."
          body="Token usage and spend are derived from what the gateway already records, attributed per agent, per model, per run. Zero overhead on the agent's path."
          bullets={[
            { title: "Derived at read time", desc: "No extra column, no extra write. Cost comes from recorded usage." },
            { title: "Per agent, model, run", desc: "Roll spend up the way you reason about it." },
          ]}
          visual={<CostsShowcase />}
        />

        <Breather sub="Every row is hash-chained and recomputed on read, never a stored flag.">
          Verify any event yourself. Replay the whole chain.
        </Breather>

        <Section7_Footer
          cta={{
            title: "Put your agents",
            accent: "on the record.",
            subtitle: "Drop in the gateway and every action streams into a tamper-evident feed. No code changes, no agent slowdown.",
          }}
        />
      </main>
    </div>
  );
}

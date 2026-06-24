"use client";

import { Pulse, Path, Robot, Coins } from "@phosphor-icons/react";
import { SiteHeader } from "@/components/marketing/site-header";
import { Section7_Footer } from "@/components/marketing/footer";
import {
  ProductHero,
  FeatureBand,
  Breather,
} from "@/components/marketing/product/sections";
import { ActivityShowcase } from "@/components/marketing/product/showcase-activity";
import { RunsShowcase } from "@/components/marketing/product/showcase-runs";
import { AgentsShowcase } from "@/components/marketing/product/showcase-agents";
import { CostsShowcase } from "@/components/marketing/product/showcase-costs";

/*
 * MONITOR - a tour of the pillar's sub-features: Activity, Runs, Costs, Agents.
 * Every surface is a real console component shown full-width (the tables are wide
 * and need the room). The hero feed streams on its own, so there is no separate
 * video. The band headers alternate split / centered / split, and the tint
 * alternates, so no two sections read the same; the honesty thread closes as a
 * breather.
 */
export default function MonitorProductPage() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main>
        <ProductHero
          eyebrow="Monitor"
          eyebrowIcon={Pulse}
          annotation="/ live feed"
          title="Nothing happens off the record."
          subtitle="Every action your agents take, hash-chained the moment it runs. The timestamp, the agent, the call, the cost, the outcome. Streaming in live and verifying against the chain as it lands."
          visual={<ActivityShowcase />}
        />

        <FeatureBand
          eyebrow="Runs"
          eyebrowIcon={Path}
          annotation="/ a run is a session"
          align="split"
          title="Every session, end to end."
          body="A run is one agent execution, derived from the event chain, never stored. Duration, actions, approvals, undos, cost, and integrity, all in one row that opens the full timeline."
          visual={<RunsShowcase />}
        />

        <FeatureBand
          eyebrow="Costs"
          eyebrowIcon={Coins}
          alt
          visualMaxWidth="100%"
          title="Know the cost of every decision."
          body="Token usage and spend are derived at read time from the usage the gateway already records. No extra column, no extra write, zero overhead on the agent's path. Attributed per agent, per model, per run, so you roll spend up the way you reason about it."
          visual={<CostsShowcase />}
        />

        <FeatureBand
          eyebrow="Agents"
          eyebrowIcon={Robot}
          align="split"
          title="Every agent, accounted for."
          body="One workspace key can carry any number of agents. Each appears the moment it sends its first event, with its run count, status mix, and a verified column recomputed from its own chain."
          visual={<AgentsShowcase />}
        />

        <Breather alt sub="Every row is hash-chained and recomputed on read, never a stored flag.">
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

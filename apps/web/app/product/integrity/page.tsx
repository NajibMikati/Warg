"use client";

import { SealCheck, LinkSimple, TreeStructure, Terminal } from "@phosphor-icons/react";
import { SiteHeader } from "@/components/marketing/site-header";
import { Section7_Footer } from "@/components/marketing/footer";
import {
  ProductHero,
  FeatureRow,
  FeatureBand,
  Breather,
  ScreenStudioSlot,
} from "@/components/marketing/product/sections";
import { ChainVerifyShowcase } from "@/components/marketing/product/showcase-chain-verify";
import { HashBlockShowcase } from "@/components/marketing/product/showcase-hashblock";
import { CheckpointsShowcase } from "@/components/marketing/product/showcase-checkpoints";
import { EvidenceVerifyShowcase } from "@/components/marketing/product/showcase-evidence-verify";

/*
 * INTEGRITY — a tour of the proof layer: the hash chain, Merkle checkpoints, and
 * the zero-dependency verifier. Static surfaces are the real Integrity console
 * code; the one moment that needs motion (the chain verifying, one link breaking,
 * everything after going red) is a Screen.studio slot. The honesty thread runs
 * throughout.
 */
export default function IntegrityProductPage() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main>
        <ProductHero
          eyebrow="Integrity"
          eyebrowIcon={SealCheck}
          annotation="/ tamper-evident"
          title="Proof nothing was altered."
          subtitle="A per-session hash chain with Merkle checkpoints. Anyone can verify the whole history, including an auditor who doesn't trust warg."
          visual={<ChainVerifyShowcase lift />}
        />

        <ScreenStudioSlot
          eyebrow="Hash chain"
          eyebrowIcon={LinkSimple}
          annotation="/ everything after goes red"
          alt
          title="One broken link, and you know."
          body="The chain verifies top to bottom. Alter a single byte and the recomputed hash stops matching. The break is named, and every event after it goes red."
          label="Demo recording"
        />

        <FeatureRow
          eyebrow="Hash chain"
          eyebrowIcon={LinkSimple}
          annotation="/ recomputed, never trusted"
          title="Every event links to the last."
          body="Each event's hash binds its own content and the hash of its predecessor. Change a field, reorder, insert, or delete and the recomputed hash stops matching, down to the exact field."
          bullets={[
            { title: "Recomputed live", desc: "The verified badge comes from /api/verify, never a stored flag." },
            { title: "Names the break", desc: "Stored and recomputed shown side by side, so you see what changed." },
          ]}
          visual={<HashBlockShowcase />}
        />

        <FeatureBand
          eyebrow="Checkpoints"
          eyebrowIcon={TreeStructure}
          annotation="/ sealed every few hours"
          alt
          title="Sealed every few hours."
          body="Every six hours warg signs a Merkle root over every session's chain head with its Ed25519 key. Point WARG_ANCHOR_URL at any append-only location and the anchor becomes independent of warg entirely."
          visual={
            <div className="mx-auto max-w-3xl">
              <CheckpointsShowcase />
            </div>
          }
        />

        <FeatureRow
          eyebrow="Verifier"
          eyebrowIcon={Terminal}
          annotation="/ verify it yourself"
          flip
          title="Don&apos;t trust us. Verify us."
          body="One click produces a zip: full sessions in chain order, recomputed verification, decision and reversal logs, a signed manifest, and verify.mjs, a zero-dependency Node script that re-checks every file hash, the manifest signature, and every chain offline."
          bullets={[
            { title: "Portable proof", desc: "Hand it to an auditor; it verifies on any machine, no warg needed." },
            { title: "Names the tamper", desc: "If a file or event was altered, verify.mjs prints the exact one." },
          ]}
          visual={<EvidenceVerifyShowcase />}
        />

        <Breather sub="The verifier is open. You don't have to trust us.">
          One broken link is all it takes to know.
        </Breather>

        <Section7_Footer
          cta={{
            title: "Accountability",
            accent: "you can prove.",
            subtitle: "Hand a regulator the evidence pack and they re-check every hash, signature, and chain offline. No trust in warg required.",
          }}
        />
      </main>
    </div>
  );
}

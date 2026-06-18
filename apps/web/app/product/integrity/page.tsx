"use client";

import { SealCheck, LinkSimple, TreeStructure, FileZip, ShieldCheck, Certificate, Terminal, Check } from "@phosphor-icons/react";
import { SiteHeader } from "@/components/marketing/site-header";
import { Section7_Footer } from "@/components/marketing/footer";
import { ProductHero, FeatureRow, FeatureBand } from "@/components/marketing/product/sections";
import { PrincipleGrid } from "@/components/marketing/product/principles";
import { ChainVerifyShowcase } from "@/components/marketing/product/showcase-chain-verify";
import { HashBlockShowcase } from "@/components/marketing/product/showcase-hashblock";
import { CheckpointsShowcase } from "@/components/marketing/product/showcase-checkpoints";
import { EvidenceVerifyShowcase } from "@/components/marketing/product/showcase-evidence-verify";

/*
 * INTEGRITY — proof nothing was altered. Same benchmark scaffold as Monitor:
 * left-leaning hero (a session chain verifying, floating), alternating feature
 * rows, a closing principle trio. Every visual is a faithful, self-animating
 * slice of the real Integrity surfaces, non-interactive.
 */
export default function IntegrityProductPage() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main>
        <ProductHero
          eyebrow="Integrity"
          eyebrowIcon={SealCheck}
          title={
            <>
              Proof nothing
              <br />
              <span className="text-muted">was altered.</span>
            </>
          }
          subtitle="Every event links to the one before it by hash, forming a per-session chain. warg recomputes that chain on every read, never trusting a stored flag, so if a single byte changes the break is obvious and named."
          visual={<ChainVerifyShowcase lift />}
        />

        <FeatureRow
          eyebrow="Hash chain"
          eyebrowIcon={LinkSimple}
          title={
            <>
              Every event links <span className="text-muted">to the last.</span>
            </>
          }
          body="Each event's hash binds its own content and the hash of its predecessor. Change a field, reorder, insert, or delete an event and the recomputed hash stops matching, so the tamper is detectable down to the exact field."
          bullets={[
            { title: "Recomputed, never trusted", desc: "The Verified badge comes from /api/verify, recomputed live, never a stored flag." },
            { title: "Names the break", desc: "stored vs recomputed are shown side by side, so you see exactly what changed." },
          ]}
          visual={<HashBlockShowcase />}
        />

        <FeatureRow
          eyebrow="Evidence pack"
          eyebrowIcon={FileZip}
          flip
          title={
            <>
              Verify it <span className="text-muted">without trusting warg.</span>
            </>
          }
          body="One click produces a zip: full sessions in chain order, recomputed verification, decision and reversal logs, a signed manifest, and verify.mjs, a zero-dependency Node script that re-checks every file hash, the manifest signature, and every chain offline."
          bullets={[
            { title: "Portable proof", desc: "Hand it to a regulator or auditor; it verifies on any machine, no warg needed." },
            { title: "Names the tamper", desc: "If a file or event was altered, verify.mjs prints the exact one and fails." },
          ]}
          visual={<EvidenceVerifyShowcase />}
        />

        <FeatureBand
          eyebrow="Checkpoints"
          eyebrowIcon={TreeStructure}
          alt
          title={
            <>
              Signed roots, <span className="text-muted">anchored externally.</span>
            </>
          }
          body="Every six hours warg signs a Merkle root over every session's chain head with its Ed25519 key. Point WARG_ANCHOR_URL at any append-only location and the anchor becomes independent of warg entirely."
          visual={
            <div className="mx-auto max-w-3xl">
              <CheckpointsShowcase />
            </div>
          }
        />

        <PrincipleGrid
          eyebrow="Verifiable without trust"
          eyebrowIcon={ShieldCheck}
          title={
            <>
              Proof you can check <span className="text-muted">yourself.</span>
            </>
          }
          intro="Integrity is not a claim warg makes; it is math anyone can re-run. Receipts, checkpoints, and the offline verifier all check against a public key you can compare out of band."
          items={[
            {
              icon: Certificate,
              title: "Ed25519 receipts",
              desc: "Every approval decision and compensation carries a signed receipt inside metadata, so the event hash covers it too.",
              visual: <ReceiptArtifact />,
            },
            {
              icon: TreeStructure,
              title: "Merkle checkpoints",
              desc: "A signed root over every session head, on a schedule and on demand, optionally anchored to an external append-only log.",
              visual: <MerkleArtifact />,
            },
            {
              icon: Terminal,
              title: "Offline verify",
              desc: "verify.mjs embeds the public key and re-checks file hashes, the manifest signature, and every chain with zero dependencies.",
              visual: <VerifyArtifact />,
            },
          ]}
        />

        <Section7_Footer
          cta={{
            title: "Proof that survives the audit.",
            accent: "Verify it yourself.",
            subtitle: "Hand a regulator the evidence pack and they can re-check every hash, signature, and chain offline. No trust in warg required.",
          }}
        />
      </main>
    </div>
  );
}

/* ── Principle artifacts ────────────────────────────────────────────────────*/

function ReceiptArtifact() {
  return (
    <div className="flex h-full flex-col justify-center font-mono text-[11px]">
      <div className="text-[10px] uppercase tracking-wide text-faint">metadata.receipt</div>
      <pre className="mt-1.5 leading-relaxed text-foreground">{`{
  "key_id": "wk_8a3f2e1b…",
  "sig": "kL9mN2oP4qR6sT8u…"
}`}</pre>
      <div className="mt-1.5 flex items-center gap-1.5 text-[10px] text-verified">
        <Check size={11} weight="bold" /> covered by the event hash
      </div>
    </div>
  );
}

function MerkleArtifact() {
  const chip = (t: string, accent?: boolean) => (
    <span className={accent ? "rounded border border-accent/30 bg-accent/[0.07] px-1.5 py-0.5 text-accent" : "rounded border border-border bg-card px-1.5 py-0.5 text-muted"}>{t}</span>
  );
  return (
    <div className="flex h-full flex-col items-center justify-center gap-1.5 font-mono text-[10px]">
      {chip("root 9f4c…", true)}
      <span className="h-2 w-px bg-border-strong" />
      <div className="flex gap-3">
        {chip("node")}
        {chip("node")}
      </div>
      <span className="h-2 w-px bg-border-strong" />
      <div className="flex gap-1.5">
        {chip("s1")}
        {chip("s2")}
        {chip("s3")}
        {chip("s4")}
      </div>
      <span className="mt-0.5 text-[9px] text-faint">session chain heads</span>
    </div>
  );
}

function VerifyArtifact() {
  return (
    <div className="flex h-full flex-col justify-center gap-2 font-mono text-[11px]">
      <div className="overflow-hidden rounded-md border border-border bg-card px-3 py-2.5">
        <div className="text-faint">$ node verify.mjs</div>
        <div className="mt-1 flex items-center gap-1.5 font-semibold text-verified">
          <Check size={12} weight="bold" /> RESULT: VERIFIED
        </div>
      </div>
      <span className="text-[10px] text-faint">file hashes · signature · hash chains</span>
    </div>
  );
}

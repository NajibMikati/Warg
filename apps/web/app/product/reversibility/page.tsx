"use client";

import { ArrowUUpLeft, SquaresFour, ArrowArcLeft, ArrowsClockwise, Stack, HandPalm, Eye, Check, X } from "@phosphor-icons/react";
import { SiteHeader } from "@/components/marketing/site-header";
import { Section7_Footer } from "@/components/marketing/footer";
import { ProductHero, FeatureRow, FeatureBand } from "@/components/marketing/product/sections";
import { PrincipleGrid } from "@/components/marketing/product/principles";
import { RevClassesShowcase } from "@/components/marketing/product/showcase-rev-classes";
import { ReversalsShowcase } from "@/components/marketing/product/showcase-reversals";
import { CausalShowcase } from "@/components/marketing/product/showcase-causal";

/*
 * REVERSIBILITY — undo that acts on real systems. Distinct structure from the
 * other pillars: the causal graph leads as the hero, the classification surface
 * runs full-width as a band, then reversals stream in a flipped row. Every
 * visual is the REAL Reversibility console code (causal-graph.tsx, rev-bits.tsx)
 * fed mock data, non-interactive.
 */
export default function ReversibilityProductPage() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main>
        <ProductHero
          eyebrow="Reversibility"
          eyebrowIcon={ArrowUUpLeft}
          title={
            <>
              Reverse in
              <br />
              <span className="text-muted">causal order.</span>
            </>
          }
          subtitle="Reversibility builds the causal cone of an action from the entities it touched and reverses it in order, stopping at any pivot. Each inverse runs through the first matching executor against real systems, or is recorded honestly when none can act."
          visual={<CausalShowcase lift />}
        />

        <FeatureBand
          eyebrow="Classification"
          eyebrowIcon={SquaresFour}
          alt
          title={
            <>
              Every action, <span className="text-muted">classified.</span>
            </>
          }
          body="Before anything can be undone, warg classifies each action with the I/R/K/X taxonomy and tracks the reversible share and which inverses an executor can actually run."
          visual={<RevClassesShowcase />}
        />

        <FeatureRow
          eyebrow="Reversals"
          eyebrowIcon={ArrowArcLeft}
          flip
          title={
            <>
              Undo that acts on <span className="text-muted">real systems.</span>
            </>
          }
          body="Each inverse runs through the first matching executor: your SDK handler, a signed webhook, an MCP inverse tool, or the built-in Stripe connector. Every reversal is itself policy-checked and recorded as a new hash-chained event."
          bullets={[
            { title: "Real or recorded", desc: "Executed against your systems when an executor matches, recorded-only when none does." },
            { title: "Always on the chain", desc: "Linked to the original via reverses / reversed_by, with its own receipt." },
          ]}
          visual={<ReversalsShowcase />}
        />

        <PrincipleGrid
          eyebrow="How undo runs"
          eyebrowIcon={ArrowsClockwise}
          title={
            <>
              Real when it can, <span className="text-muted">honest when it can't.</span>
            </>
          }
          intro="Undo never pretends. It executes through the first connector that can act, refuses to cross a pivot, and labels recorded-only reversals as exactly that."
          items={[
            {
              icon: Stack,
              title: "First matching executor",
              desc: "An inverse runs through your SDK handler, then a webhook, then an MCP tool, then Stripe. The first one that can act wins.",
              visual: <ExecutorArtifact />,
            },
            {
              icon: HandPalm,
              title: "Stops at the pivot",
              desc: "The cone reverses dependents first and halts at any point of no return. Committed actions are never forced backward.",
              visual: <PivotArtifact />,
            },
            {
              icon: Eye,
              title: "Recorded, not faked",
              desc: "When no executor can act, the undo is recorded against warg's world-state projection and labeled recorded only.",
              visual: <RecordedArtifact />,
            },
          ]}
        />

        <Section7_Footer
          cta={{
            title: "Undo what an agent did.",
            accent: "Wire up reversibility.",
            subtitle: "Classify your actions, connect an executor, and reverse in causal order, for real.",
          }}
        />
      </main>
    </div>
  );
}

/* ── Principle artifacts ────────────────────────────────────────────────────*/

function ExecutorArtifact() {
  const rows = [
    { n: 1, t: "SDK runtime", state: "skip" },
    { n: 2, t: "Webhook", state: "skip" },
    { n: 3, t: "MCP inverse tool", state: "skip" },
    { n: 4, t: "Stripe connector", state: "match" },
  ];
  return (
    <div className="flex h-full flex-col justify-center gap-1 font-mono text-[11px]">
      {rows.map((r) => (
        <div
          key={r.n}
          className={
            r.state === "match"
              ? "flex items-center gap-2 rounded-md border border-accent/40 bg-accent/[0.07] px-2 py-1"
              : "flex items-center gap-2 rounded-md border border-border bg-card px-2 py-1"
          }
        >
          <span className="text-[10px] tabular-nums text-faint">{r.n}</span>
          <span className={r.state === "match" ? "text-foreground" : "text-faint"}>{r.t}</span>
          {r.state === "match" && <span className="ml-auto text-[10px] text-accent">via Stripe</span>}
        </div>
      ))}
    </div>
  );
}

function PivotArtifact() {
  return (
    <div className="flex h-full flex-col justify-center gap-1.5 font-mono text-[11px]">
      <div className="flex items-center gap-2 text-verified">
        <Check size={12} weight="bold" /> charge <span className="text-faint">reversible</span>
      </div>
      <div className="flex items-center gap-2 text-verified">
        <Check size={12} weight="bold" /> create_record <span className="text-faint">reversible</span>
      </div>
      <div className="flex items-center gap-2 py-0.5">
        <span className="text-[9px] font-semibold uppercase tracking-wide text-pending">pivot</span>
        <span className="h-px flex-1 bg-pending/40" />
      </div>
      <div className="flex items-center gap-2 text-faint">
        <X size={12} weight="bold" /> place_order <span>past the pivot</span>
      </div>
    </div>
  );
}

function RecordedArtifact() {
  return (
    <div className="flex h-full flex-col justify-center gap-2 font-mono text-[11px]">
      <span className="text-foreground">delete_record</span>
      <span className="text-faint">no executor matched</span>
      <span className="inline-flex w-fit items-center rounded-md border border-border bg-card px-2 py-1 text-muted">
        → recorded only
      </span>
      <span className="text-[10px] text-faint">against world-state projection</span>
    </div>
  );
}

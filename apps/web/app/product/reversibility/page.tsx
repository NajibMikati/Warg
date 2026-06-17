"use client";

import { ArrowUUpLeft, SquaresFour, ArrowArcLeft, TreeStructure, ArrowsClockwise, Stack, HandPalm, Eye, Check, X } from "@phosphor-icons/react";
import { SiteHeader } from "@/components/marketing/site-header";
import { Section7_Footer } from "@/components/marketing/footer";
import { ProductHero, FeatureRow } from "@/components/marketing/product/sections";
import { PrincipleGrid } from "@/components/marketing/product/principles";
import { UndoConeShowcase } from "@/components/marketing/product/showcase-undo-cone";
import { RevClassesShowcase } from "@/components/marketing/product/showcase-rev-classes";
import { ReversalsShowcase } from "@/components/marketing/product/showcase-reversals";
import { CausalShowcase } from "@/components/marketing/product/showcase-causal";

/*
 * REVERSIBILITY — undo that acts on real systems. Same benchmark scaffold as
 * Monitor: left-leaning hero (the undo cone, floating), alternating feature
 * rows, a closing principle trio. Every visual is a faithful, self-animating
 * slice of the real Reversibility console, non-interactive.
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
              Undo what an agent did.
              <br />
              <span className="text-muted">For real.</span>
            </>
          }
          subtitle="Reversibility computes the causal cone of an action and reverses it in order, stopping at any pivot. Each inverse runs through the first matching executor against real systems, or is recorded honestly when none can act."
          visual={<UndoConeShowcase lift />}
        />

        <FeatureRow
          eyebrow="Classification"
          eyebrowIcon={SquaresFour}
          title={
            <>
              Every action, <span className="text-muted">classified.</span>
            </>
          }
          body="Before anything can be undone, warg classifies each action with the I/R/K/X taxonomy: idempotent, reversible, compensable, pivot, or irreversible. That classification is what makes undo causal-consistent instead of a blind retry."
          bullets={[
            { title: "Knows what's safe", desc: "Idempotent and reversible undo cleanly; compensable runs a forward inverse." },
            { title: "Knows what isn't", desc: "Pivots and irreversible actions are flagged honestly, never silently 'undone'." },
          ]}
          visual={<RevClassesShowcase />}
        />

        <FeatureRow
          eyebrow="Reversals"
          eyebrowIcon={ArrowArcLeft}
          flip
          alt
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

        <FeatureRow
          eyebrow="Causal cone"
          eyebrowIcon={TreeStructure}
          title={
            <>
              Reverse in <span className="text-muted">causal order.</span>
            </>
          }
          body="warg builds the causal graph of a session from the entities each action touched. Undo walks the cone of an action in reverse, so dependents come undone before what they depend on, and it stops the moment it hits a pivot."
          bullets={[
            { title: "Dependencies, mapped", desc: "Edges are shared entities, so the graph reflects what actually caused what." },
            { title: "Stops at the pivot", desc: "Anything past a point of no return is left intact and labeled, not forced." },
          ]}
          visual={<CausalShowcase />}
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

        <Section7_Footer />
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

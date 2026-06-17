"use client";

import { ShieldCheck, Tray, Medal, ListChecks, Scales, ShieldPlus, FlowArrow, ArrowRight } from "@phosphor-icons/react";
import { SiteHeader } from "@/components/marketing/site-header";
import { Section7_Footer } from "@/components/marketing/footer";
import { ProductHero, FeatureRow, FeatureBand } from "@/components/marketing/product/sections";
import { PrincipleGrid } from "@/components/marketing/product/principles";
import { RulesShowcase } from "@/components/marketing/product/showcase-rules";
import { TiersShowcase } from "@/components/marketing/product/showcase-tiers";
import { RuleActivityShowcase } from "@/components/marketing/product/showcase-rule-activity";
import { ApprovalsShowcase } from "@/components/marketing/product/showcase-approvals";

/*
 * GOVERNANCE — the guardrail pillar. Distinct rhythm: the rules list leads as
 * the hero, the rule-activity log runs full-width as a band right after it, then
 * trust tiers and approvals alternate. Every visual is the REAL Governance
 * console code (rule-row, firing-row, tier-row, approval-card) fed mock data.
 */
export default function GovernanceProductPage() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main>
        <ProductHero
          eyebrow="Governance"
          eyebrowIcon={ShieldCheck}
          title={
            <>
              Judge every action,
              <br />
              <span className="text-muted">before it runs.</span>
            </>
          }
          subtitle="Governance is the guardrail layer. A first-match policy engine checks every action against your rules, then blocks it, holds it for a human, or lets it through, before it ever reaches the world."
          visual={<RulesShowcase lift />}
        />

        <FeatureBand
          eyebrow="Rule activity"
          eyebrowIcon={ListChecks}
          alt
          title={
            <>
              Watch the rules <span className="text-muted">catch real traffic.</span>
            </>
          }
          body="Every firing is replayed over real evidence and linked to the exact event that triggered it: the matched condition, the observed value, and a click straight through to the action in Monitor."
          visual={<RuleActivityShowcase />}
        />

        <FeatureRow
          eyebrow="Trust tiers"
          eyebrowIcon={Medal}
          title={
            <>
              Autonomy that's <span className="text-muted">earned, not assigned.</span>
            </>
          }
          body="Govern by tier, not by a rule per agent. Each tier inherits a baseline; trust is earned from a clean, verified history and revoked the moment a circuit breaker trips, a tampered event, a tight action loop, or a volume spike."
          bullets={[
            { title: "Graduated baselines", desc: "Observed holds everything; Principal holds nothing. Most restrictive wins against explicit rules." },
            { title: "Earned and revoked", desc: "Promotions come from verified history; breakers demote or suspend automatically." },
          ]}
          visual={<TiersShowcase />}
        />

        <FeatureRow
          eyebrow="Approvals"
          eyebrowIcon={Tray}
          flip
          title={
            <>
              Hold the risky ones <span className="text-muted">for a human.</span>
            </>
          }
          body="When a rule's outcome is require approval, the action is held as a pending event and surfaced here. Approve or deny in one click, in the console or from Slack. Approval never re-runs the action; it arms a one-shot retry the agent consumes exactly once."
          bullets={[
            { title: "One decision path", desc: "Console and Slack route through the same writer, so the decision, the approver, and the evidence always match." },
            { title: "Approve-then-retry", desc: "A grant fingerprinted to the exact call. The agent's next identical retry executes exactly once." },
          ]}
          visual={<ApprovalsShowcase />}
        />

        <PrincipleGrid
          eyebrow="How the engine decides"
          eyebrowIcon={Scales}
          title={
            <>
              One engine, <span className="text-muted">three doors, one verdict.</span>
            </>
          }
          intro="The same compiled policy engine runs at the gateway, the MCP proxy, and the SDK, so a rule means the same thing no matter how an agent connects."
          items={[
            {
              icon: ListChecks,
              title: "First match wins",
              desc: "Rules evaluate top to bottom by priority. The first one that matches decides; nothing below it runs.",
              visual: <FirstMatchArtifact />,
            },
            {
              icon: ShieldPlus,
              title: "Fails open by default",
              desc: "An evaluation error never interrupts your agent. A rule or an agent can opt into fail-closed when safety matters more.",
              visual: <FailOpenArtifact />,
            },
            {
              icon: FlowArrow,
              title: "One decision path",
              desc: "Console and Slack approvals route through one shared writer, so the decision, the approver, and the evidence are always identical.",
              visual: <OneDecisionArtifact />,
            },
          ]}
        />

        <Section7_Footer
          cta={{
            title: "Decide what your agents may do.",
            accent: "Set the guardrails.",
            subtitle: "Write a rule in plain language and the engine enforces it at the gateway, the MCP proxy, and the SDK.",
          }}
        />
      </main>
    </div>
  );
}

/* ── Principle artifacts ────────────────────────────────────────────────────*/

function FirstMatchArtifact() {
  const rows = [
    { p: 1, t: "amount_usd > 4000", o: "Block", state: "nomatch" },
    { p: 2, t: "amount_usd ≥ 1000", o: "Require approval", state: "match" },
    { p: 3, t: "class is irreversible", o: "Require approval", state: "skip" },
  ];
  return (
    <div className="flex h-full flex-col justify-center gap-1.5">
      {rows.map((r) => (
        <div
          key={r.p}
          className={
            r.state === "match"
              ? "flex items-center gap-2 rounded-md border border-accent/40 bg-accent/[0.07] px-2 py-1.5"
              : "flex items-center gap-2 rounded-md border border-border bg-card px-2 py-1.5"
          }
        >
          <span className="font-mono text-[10px] tabular-nums text-faint">{r.p}</span>
          <span className={r.state === "skip" ? "font-mono text-[11px] text-faint line-through" : "font-mono text-[11px] text-secondary"}>{r.t}</span>
          <span className="ml-auto text-[10px] font-medium uppercase tracking-wide">
            {r.state === "match" ? <span className="text-accent">matched</span> : r.state === "nomatch" ? <span className="text-faint">no match</span> : <span className="text-faint">skipped</span>}
          </span>
        </div>
      ))}
    </div>
  );
}

function FailOpenArtifact() {
  return (
    <div className="flex h-full flex-col justify-center gap-2.5 font-mono text-[11px]">
      <div className="text-[10px] uppercase tracking-wide text-faint">on evaluation error</div>
      <div className="flex items-center gap-2">
        <span className="rounded-md border border-border bg-card px-2 py-1 text-secondary">default</span>
        <ArrowRight size={12} weight="bold" className="text-faint" />
        <span className="rounded-md border border-verified/30 bg-verified/[0.08] px-2 py-1 text-verified">allow through</span>
      </div>
      <div className="flex items-center gap-2">
        <span className="rounded-md border border-border bg-card px-2 py-1 text-secondary">fail-closed</span>
        <ArrowRight size={12} weight="bold" className="text-faint" />
        <span className="rounded-md border border-tampered/30 bg-tampered/[0.08] px-2 py-1 text-tampered">block</span>
        <span className="text-[10px] text-faint">opt-in</span>
      </div>
    </div>
  );
}

function OneDecisionArtifact() {
  return (
    <div className="flex h-full items-center justify-center gap-2.5 font-mono text-[11px]">
      <div className="flex flex-col gap-2">
        <span className="rounded-md border border-border bg-card px-2 py-1 text-secondary">console</span>
        <span className="rounded-md border border-border bg-card px-2 py-1 text-secondary">slack</span>
      </div>
      <div className="flex flex-col items-center text-border-strong">
        <span className="h-5 w-4 rounded-tr-md border-r border-t border-border-strong" />
        <span className="h-5 w-4 rounded-br-md border-b border-r border-border-strong" />
      </div>
      <ArrowRight size={12} weight="bold" className="text-faint" />
      <span className="rounded-md border border-accent/30 bg-accent/[0.08] px-2 py-1 text-accent">one writer</span>
      <ArrowRight size={12} weight="bold" className="text-faint" />
      <span className="rounded-md border border-verified/30 bg-verified/[0.08] px-2 py-1 text-verified">decision</span>
    </div>
  );
}

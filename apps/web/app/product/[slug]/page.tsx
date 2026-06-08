import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/marketing/site-header";

// Mirror lib/site's DASHBOARD_URL without importing it — lib/site pulls in
// Phosphor icons at module scope, which crash during static page-data collection.
const DASHBOARD_URL = process.env.NEXT_PUBLIC_DASHBOARD_URL ?? "https://dashboard-trywarg.vercel.app";

function ArrowLeftIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path d="M9.5 3.5 5 8l4.5 4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5 8h7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function ArrowUpRightIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path d="M5 11 11 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5.5 5H11v5.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/*
 * Product feature tabs — on-site pages for each capability (the Product nav and
 * the landing bento link here, not straight into the console). Lightweight for
 * now: the headline, the one-liner, and a path into the live console. Real
 * marketing content lands later.
 */

type Feature = {
  title: string;
  tagline: string;
  blurb: string;
  consolePath: string;
};

const FEATURES: Record<string, Feature> = {
  monitor: {
    title: "Monitor",
    tagline: "A live, tamper-evident feed of every action.",
    blurb:
      "Every agent action is recorded the moment it happens — timestamp, agent, tool call, and outcome — as hash-chained evidence you can trust and replay.",
    consolePath: "/console/monitor",
  },
  governance: {
    title: "Governance",
    tagline: "Policies, trust tiers, and human approvals.",
    blurb:
      "Judge actions before they run. Write plain-language guardrails, assign trust tiers, and route risky calls to a human — warg decides, your agents stay in flow.",
    consolePath: "/console/governance/rules",
  },
  reversibility: {
    title: "Reversibility",
    tagline: "Map and undo what an agent has done.",
    blurb:
      "warg builds the causal graph of a session, classifies every action, and runs the exact inverse to undo what shouldn't have happened — in reverse causal order.",
    consolePath: "/console/reversibility",
  },
  integrity: {
    title: "Integrity",
    tagline: "Per-session hash chain. Proof nothing was altered.",
    blurb:
      "Each event links to the previous one by hash, so the record is verifiable end to end. If a byte changes, the chain breaks and the tamper is obvious.",
    consolePath: "/console",
  },
};

export function generateStaticParams() {
  return Object.keys(FEATURES).map((slug) => ({ slug }));
}

export default function ProductFeaturePage({ params }: { params: { slug: string } }) {
  const feature = FEATURES[params.slug];
  if (!feature) notFound();

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-5 pb-28 pt-40 sm:pt-44">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-[13px] text-muted transition-colors duration-150 hover:text-foreground"
        >
          <ArrowLeftIcon /> Back to home
        </Link>
        <h1
          className="mt-8 tracking-[-0.02em] text-foreground"
          style={{ fontWeight: 400, fontSize: "clamp(2rem, 5vw, 3.25rem)", lineHeight: 1.05 }}
        >
          {feature.title}
        </h1>
        <p className="mt-4 max-w-xl text-[18px] leading-relaxed text-accent">{feature.tagline}</p>
        <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-muted">{feature.blurb}</p>

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <a
            href={`${DASHBOARD_URL}${feature.consolePath}`}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-[14px] font-medium text-primary-foreground transition-[background-color,transform] duration-150 ease-out hover:bg-primary-hover active:scale-[0.97]"
          >
            Open in console <ArrowUpRightIcon />
          </a>
          <Link
            href="/"
            className="inline-flex h-9 items-center rounded-lg border border-border bg-card px-3.5 text-[14px] font-medium text-muted transition-colors duration-150 hover:border-border-strong hover:text-foreground"
          >
            Explore the platform
          </Link>
        </div>
      </main>
    </div>
  );
}

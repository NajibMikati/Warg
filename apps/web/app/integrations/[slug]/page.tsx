import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight, Check, Circle } from "@phosphor-icons/react/dist/ssr";
import { SiteHeader } from "@/components/marketing/site-header";
import { Section7_Footer } from "@/components/marketing/footer";
import { ConnectorLogo } from "@/components/marketing/integrations/logo";
import {
  ALL_INTEGRATIONS,
  integrationBySlug,
  humanizeAction,
  CONTAINER,
  type IntegrationEntry,
} from "@/lib/integrations";

/*
 * PER-CONNECTOR PAGE - /integrations/[slug]. Generated from the descriptor-driven
 * integration entries so the content cannot drift from what warg actually does.
 * Live connectors get the full page (what warg does, the real reversible actions
 * from the descriptor, how to connect, links to docs). Coming-soon connectors
 * get a lighter, clearly-marked page with no fake connect, pointing to the
 * universal MCP connector that covers them today.
 */

export function generateStaticParams() {
  return ALL_INTEGRATIONS.map((e) => ({ slug: e.slug }));
}

export function generateMetadata({ params }: { params: { slug: string } }): Metadata {
  const entry = integrationBySlug(params.slug);
  if (!entry) return { title: "Integration · warg" };
  const verb = entry.status === "live" ? "Capture, govern, and reverse" : "Coming soon";
  return {
    title: `${entry.name} · warg`,
    description: `${verb} ${entry.name}. ${entry.description}`,
  };
}

const WHAT_WARG_DOES: { title: string; desc: string }[] = [
  { title: "Captures", desc: "Every call your agent makes is recorded into a tamper-evident, hash-chained feed." },
  { title: "Governs", desc: "Policies, trust tiers, and human approvals decide what is allowed before it runs." },
  { title: "Reverses", desc: "When an action must be undone, warg runs its declared inverse as a new governed event." },
];

function StatusChip({ status }: { status: IntegrationEntry["status"] }) {
  if (status === "live") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-verified/25 bg-verified/[0.08] px-2.5 py-1 text-[12px] font-medium text-verified">
        <Circle size={8} weight="fill" />
        Live
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-transparent px-2.5 py-1 text-[12px] font-medium text-muted">
      <Circle size={8} weight="fill" className="text-faint" />
      Coming soon
    </span>
  );
}

function CapabilityChip({ label, soon }: { label: string; soon?: boolean }) {
  return (
    <span
      className={
        soon
          ? "inline-flex items-center rounded-full border border-border bg-transparent px-2.5 py-1 text-[12px] font-medium text-faint"
          : "inline-flex items-center rounded-full border border-accent/20 bg-accent/[0.06] px-2.5 py-1 text-[12px] font-medium text-accent"
      }
    >
      {label}
    </span>
  );
}

export default function ConnectorPage({ params }: { params: { slug: string } }) {
  const entry = integrationBySlug(params.slug);
  if (!entry) notFound();
  const live = entry.status === "live";

  // The honest descriptor view: real data only (slug, auth, executable inverses).
  const descriptorLines = [
    `connector: "${entry.slug}"`,
    `category:  "${entry.category}"`,
    live ? `auth:      ${entry.oauth ? '"oauth"     # one-click in Settings → Connectors' : '"api_key"   # paste a scoped key in Settings → Connectors'}` : `status:    "coming_soon"`,
    ...(live && entry.actionTypes.length
      ? ["reverses:", ...entry.actionTypes.map((a) => `  - ${a}`)]
      : []),
  ];

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="px-5 pb-8 pt-28 sm:pt-32">
        <div className={CONTAINER}>
          <Link
            href="/integrations"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted outline-none transition-colors duration-150 hover:text-accent focus-visible:text-accent"
          >
            <ArrowLeft size={14} />
            Integrations
          </Link>

          {/* Header */}
          <div className="mt-8 flex flex-col gap-5 border-b border-border pb-10 sm:flex-row sm:items-center sm:gap-6">
            <ConnectorLogo name={entry.name} size={72} />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-3">
                <h1
                  className="tracking-[-0.02em] text-foreground"
                  style={{ fontWeight: 400, fontSize: "clamp(1.9rem, 4vw, 2.6rem)", lineHeight: 1.1 }}
                >
                  {entry.name}
                </h1>
                <StatusChip status={entry.status} />
              </div>
              <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-muted sm:text-[16px]">
                {entry.description}
              </p>
            </div>
          </div>

          {/* Capability labels */}
          <div className="mt-8">
            <p className="text-[13px] font-medium text-muted">Capabilities</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {entry.labels.map((l) => (
                <CapabilityChip key={l} label={l} soon={!live} />
              ))}
            </div>
          </div>

          {live ? (
            <>
              {/* What warg does */}
              <div className="mt-12">
                <h2
                  className="tracking-[-0.02em] text-foreground"
                  style={{ fontWeight: 400, fontSize: "clamp(1.4rem, 3vw, 1.9rem)", lineHeight: 1.15 }}
                >
                  What warg does with {entry.name}.
                </h2>
                <div className="mt-6 grid gap-4 sm:grid-cols-3">
                  {WHAT_WARG_DOES.map((w) => (
                    <div key={w.title} className="rounded-xl border border-border bg-card p-5">
                      <h3 className="text-[15px] font-medium tracking-[-0.01em] text-foreground">{w.title}</h3>
                      <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">{w.desc}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Reversible actions from the descriptor */}
              {entry.actionTypes.length > 0 && (
                <div className="mt-12">
                  <h2
                    className="tracking-[-0.02em] text-foreground"
                    style={{ fontWeight: 400, fontSize: "clamp(1.4rem, 3vw, 1.9rem)", lineHeight: 1.15 }}
                  >
                    Inverses it executes.
                  </h2>
                  <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-muted">
                    Each runs with your own credentials as a new, governed, hash-chained event linked to the
                    original. If it lacks what it needs to act safely, it records the reason instead of guessing.
                  </p>
                  <ul className="mt-5 grid gap-2 sm:grid-cols-2">
                    {entry.actionTypes.map((a) => (
                      <li
                        key={a}
                        className="flex items-center gap-2.5 rounded-lg border border-border bg-card px-4 py-3"
                      >
                        <Check size={15} weight="bold" className="shrink-0 text-accent" />
                        <span className="text-[14px] text-foreground">{humanizeAction(a)}</span>
                        <span className="ml-auto font-mono text-[12px] text-faint">{a}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Connect */}
              <div className="mt-12">
                <h2
                  className="tracking-[-0.02em] text-foreground"
                  style={{ fontWeight: 400, fontSize: "clamp(1.4rem, 3vw, 1.9rem)", lineHeight: 1.15 }}
                >
                  Connect {entry.name}.
                </h2>
                <div className="mt-6 grid gap-4 lg:grid-cols-2">
                  <ol className="flex flex-col gap-4">
                    {[
                      "Point your agent's traffic through the warg gateway so every call is captured.",
                      entry.oauth
                        ? `Open Settings → Connectors and connect ${entry.name} in one click.`
                        : `Open Settings → Connectors and paste a scoped ${entry.name} key.`,
                      "warg reverses an action by running its declared inverse, governed and on the record.",
                    ].map((step, i) => (
                      <li key={i} className="flex gap-3">
                        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-border bg-card text-[12px] font-medium text-accent">
                          {i + 1}
                        </span>
                        <span className="text-[14px] leading-relaxed text-secondary">{step}</span>
                      </li>
                    ))}
                  </ol>
                  <pre className="overflow-x-auto rounded-xl border border-border bg-card p-4 font-mono text-[12.5px] leading-relaxed text-secondary">
                    {descriptorLines.join("\n")}
                  </pre>
                </div>
              </div>
            </>
          ) : (
            /* Coming-soon: no fake connect; point to the universal MCP path. */
            <div className="mt-12 rounded-2xl border border-border bg-card p-7">
              <h2
                className="tracking-[-0.02em] text-foreground"
                style={{ fontWeight: 400, fontSize: "clamp(1.4rem, 3vw, 1.9rem)", lineHeight: 1.15 }}
              >
                A native {entry.name} connector is on the way.
              </h2>
              <p className="mt-3 max-w-2xl text-[14.5px] leading-relaxed text-muted">
                A native connector will execute {entry.name} inverses with your own credentials. Until then,
                anything {entry.name} exposes over MCP is already captured and governed through the universal
                connector, and a declared inverse tool runs the undo. Breadth is never a wall.
              </p>
              <Link
                href="/docs/mcp"
                className="mt-5 inline-flex items-center gap-1 text-[14px] font-medium text-accent outline-none focus-visible:underline"
              >
                Use it today over MCP
                <ArrowUpRight size={15} />
              </Link>
            </div>
          )}

          {/* Docs links */}
          <div className="mt-12 flex flex-wrap gap-3">
            <Link
              href="/docs/connectors"
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-4 text-[14px] font-medium tracking-[-0.01em] text-foreground outline-none transition-colors duration-150 hover:bg-surface focus-visible:ring-2 focus-visible:ring-accent/50"
            >
              Connector docs
              <ArrowUpRight size={15} className="text-muted" />
            </Link>
            <Link
              href="/docs/reversibility"
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-4 text-[14px] font-medium tracking-[-0.01em] text-foreground outline-none transition-colors duration-150 hover:bg-surface focus-visible:ring-2 focus-visible:ring-accent/50"
            >
              How reversal works
              <ArrowUpRight size={15} className="text-muted" />
            </Link>
          </div>
        </div>
      </main>

      <Section7_Footer
        cta={{
          title: live ? `Put ${entry.name} on the record.` : "Govern every tool",
          accent: live ? "Start in minutes." : "your agents touch.",
          subtitle: live
            ? `Connect ${entry.name} and warg captures, governs, and reverses every action your agents take through it.`
            : "Native connectors for the systems your agents act on, and the universal MCP connector for everything else.",
        }}
      />
    </div>
  );
}

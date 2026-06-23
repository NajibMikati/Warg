import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight, Check } from "@phosphor-icons/react/dist/ssr";
import { DocsBody, DocsDescription, DocsPage, DocsTitle } from "fumadocs-ui/page";
import type { TableOfContents } from "fumadocs-core/server";
import { ConnectorLogo } from "@/components/marketing/integrations/logo";
import {
  ALL_INTEGRATIONS,
  integrationBySlug,
  humanizeAction,
  type IntegrationEntry,
} from "@/lib/integrations";

/*
 * PER-CONNECTOR DOCS PAGE - /docs/integrations/[slug]. Lives inside the Fumadocs
 * /docs route group, so it inherits the docs chrome (nav tree, search, on-page
 * rail) while rendering descriptor-derived content: the content cannot drift
 * from what the connector actually does. Live connectors get the full page
 * (what warg does, the real reversible inverses, how to connect). Coming-soon
 * connectors get a lighter, clearly-marked page that points to the universal
 * MCP connector. This is the docs home for every integration card.
 */

export function generateStaticParams() {
  return ALL_INTEGRATIONS.map((e) => ({ slug: e.slug }));
}

export function generateMetadata({ params }: { params: { slug: string } }): Metadata {
  const entry = integrationBySlug(params.slug);
  if (!entry) return { title: "Integration · warg docs" };
  const verb = entry.status === "live" ? "Capture, govern, and reverse" : "Coming soon";
  return {
    title: `${entry.name} · warg docs`,
    description: `${verb} ${entry.name}. ${entry.description}`,
  };
}

const WHAT_WARG_DOES: { title: string; desc: string }[] = [
  { title: "Captures", desc: "Every call your agent makes is recorded into a tamper-evident, hash-chained feed." },
  { title: "Governs", desc: "Policies, trust tiers, and human approvals decide what is allowed before it runs." },
  { title: "Reverses", desc: "When an action must be undone, warg runs its declared inverse as a new governed event." },
];

function buildToc(entry: IntegrationEntry): TableOfContents {
  if (entry.status !== "live") {
    return [{ title: "Availability", url: "#availability", depth: 2 }];
  }
  const toc: TableOfContents = [{ title: `What warg does`, url: "#what", depth: 2 }];
  if (entry.actionTypes.length > 0) {
    toc.push({ title: "Inverses it executes", url: "#inverses", depth: 2 });
  }
  toc.push({ title: `Connect ${entry.name}`, url: "#connect", depth: 2 });
  return toc;
}

export default function ConnectorDocsPage({ params }: { params: { slug: string } }) {
  const entry = integrationBySlug(params.slug);
  if (!entry) notFound();
  const live = entry.status === "live";

  const descriptorLines = [
    `connector: "${entry.slug}"`,
    `category:  "${entry.category}"`,
    live
      ? `auth:      ${entry.oauth ? '"oauth"     # one-click in Settings → Connectors' : '"api_key"   # paste a scoped key in Settings → Connectors'}`
      : `status:    "coming_soon"`,
    ...(live && entry.actionTypes.length
      ? ["reverses:", ...entry.actionTypes.map((a) => `  - ${a}`)]
      : []),
  ];

  return (
    <DocsPage
      toc={buildToc(entry)}
      footer={{ enabled: false }}
      tableOfContentPopover={{ enabled: false }}
    >
      <Link
        href="/docs/integrations"
        className="not-prose mb-3 inline-flex items-center gap-1 text-[12.5px] font-medium text-accent no-underline"
      >
        App connectors
      </Link>
      <div className="not-prose mb-5 flex items-center gap-4">
        <ConnectorLogo name={entry.name} size={56} />
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-medium"
            style={
              live
                ? { color: "rgb(var(--verified))", background: "rgb(var(--verified) / 0.1)" }
                : { color: "rgb(var(--muted-foreground))", background: "rgb(var(--inset))" }
            }
          >
            {live ? "Live" : "Coming soon"}
          </span>
          <span className="inline-flex items-center rounded-full bg-inset px-2.5 py-1 text-[12px] font-medium text-secondary">
            {entry.category}
          </span>
          {live && (
            <span className="inline-flex items-center rounded-full border px-2.5 py-1 text-[12px] font-medium text-muted">
              {entry.oauth ? "OAuth" : "API key"}
            </span>
          )}
        </div>
      </div>

      <DocsTitle>{entry.name}</DocsTitle>
      <DocsDescription>{entry.description}</DocsDescription>

      <DocsBody>
        <div className="not-prose mb-8 flex flex-wrap gap-2">
          {entry.labels.map((l) => (
            <span
              key={l}
              className={
                live
                  ? "inline-flex items-center rounded-full border border-accent/20 bg-accent/[0.06] px-2.5 py-1 text-[12px] font-medium text-accent"
                  : "inline-flex items-center rounded-full border border-border px-2.5 py-1 text-[12px] font-medium text-faint"
              }
            >
              {l}
            </span>
          ))}
        </div>

        {live ? (
          <>
            <h2 id="what">What warg does with {entry.name}</h2>
            <div className="not-prose grid gap-4 sm:grid-cols-3">
              {WHAT_WARG_DOES.map((w) => (
                <div key={w.title} className="rounded-xl border bg-card p-5">
                  <h3 className="text-[15px] font-medium tracking-[-0.01em] text-foreground">{w.title}</h3>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">{w.desc}</p>
                </div>
              ))}
            </div>

            {entry.actionTypes.length > 0 && (
              <>
                <h2 id="inverses">Inverses it executes</h2>
                <p>
                  Each runs with your own credentials as a new, governed, hash-chained event linked to the
                  original. If it lacks what it needs to act safely, it records the reason instead of guessing.
                </p>
                <ul className="not-prose mt-4 grid gap-2 sm:grid-cols-2">
                  {entry.actionTypes.map((a) => (
                    <li
                      key={a}
                      className="flex items-center gap-2.5 rounded-lg border bg-card px-4 py-3"
                    >
                      <Check size={15} weight="bold" className="shrink-0 text-accent" />
                      <span className="text-[14px] text-foreground">{humanizeAction(a)}</span>
                      <span className="ml-auto font-mono text-[12px] text-faint">{a}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}

            <h2 id="connect">Connect {entry.name}</h2>
            <ol>
              <li>Point your agent&apos;s traffic through the warg gateway so every call is captured.</li>
              <li>
                {entry.oauth
                  ? `Open Settings → Connectors and connect ${entry.name} in one click.`
                  : `Open Settings → Connectors and paste a scoped ${entry.name} key.`}
              </li>
              <li>warg reverses an action by running its declared inverse, governed and on the record.</li>
            </ol>
            <pre>
              <code>{descriptorLines.join("\n")}</code>
            </pre>
          </>
        ) : (
          <>
            <h2 id="availability">Availability</h2>
            <p>
              A native {entry.name} connector is on the way: it will execute {entry.name} inverses with your
              own credentials. Until then, anything {entry.name} exposes over MCP is already captured and
              governed through the universal connector, and a declared inverse tool runs the undo. Breadth is
              never a wall.
            </p>
            <Link
              href="/docs/mcp"
              className="not-prose inline-flex items-center gap-1 text-[14px] font-medium text-accent"
            >
              Use it today over MCP
              <ArrowUpRight size={15} />
            </Link>
          </>
        )}

        <hr />
        <p className="not-prose flex flex-wrap gap-4 text-[14px]">
          <Link href="/docs/connectors" className="inline-flex items-center gap-1 font-medium text-accent">
            Connector docs <ArrowUpRight size={14} />
          </Link>
          <Link href="/docs/reversibility" className="inline-flex items-center gap-1 font-medium text-accent">
            How reversal works <ArrowUpRight size={14} />
          </Link>
          <Link href="/integrations" className="inline-flex items-center gap-1 font-medium text-muted">
            All integrations <ArrowUpRight size={14} />
          </Link>
        </p>
      </DocsBody>
    </DocsPage>
  );
}

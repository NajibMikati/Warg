import Link from "next/link";
import { ConnectorLogo } from "@/components/marketing/integrations/logo";
import { LIVE_INTEGRATIONS, SOON_INTEGRATIONS, type IntegrationEntry } from "@/lib/integrations";

/*
 * The integrations index, rendered inside the docs hub page. Every connector
 * links to its own /docs/integrations/[slug] page. Cards read from the same
 * descriptor-derived entries as the marketing grid, so labels stay honest.
 */
function Card({ entry }: { entry: IntegrationEntry }) {
  const live = entry.status === "live";
  return (
    <Link
      href={`/docs/integrations/${entry.slug}`}
      className="group flex flex-col rounded-xl border bg-card p-4 no-underline transition-[border-color,transform] duration-150 ease-out hover:-translate-y-0.5 hover:border-accent/40"
    >
      <div className="flex items-center gap-3">
        <ConnectorLogo name={entry.name} size={36} />
        <span className="text-[14px] font-semibold tracking-[-0.01em] text-foreground">{entry.name}</span>
        {!live && <span className="ml-auto text-[11px] font-medium text-faint">Soon</span>}
      </div>
      <p className="mt-2 text-[13px] leading-relaxed text-muted">{entry.description}</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {entry.labels.slice(0, 2).map((l) => (
          <span
            key={l}
            className={
              live
                ? "inline-flex items-center rounded-full border border-accent/20 bg-accent/[0.06] px-2 py-0.5 text-[11px] font-medium text-accent"
                : "inline-flex items-center rounded-full border border-border px-2 py-0.5 text-[11px] font-medium text-faint"
            }
          >
            {l}
          </span>
        ))}
      </div>
    </Link>
  );
}

export function ConnectorIndex() {
  return (
    <div className="not-prose my-7 flex flex-col gap-8">
      <section>
        <h3 className="mb-3 text-[13px] font-medium text-muted">Live connectors</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {LIVE_INTEGRATIONS.map((e) => (
            <Card key={e.slug} entry={e} />
          ))}
        </div>
      </section>
      <section>
        <h3 className="mb-3 text-[13px] font-medium text-muted">On the roadmap</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {SOON_INTEGRATIONS.map((e) => (
            <Card key={e.slug} entry={e} />
          ))}
        </div>
      </section>
    </div>
  );
}

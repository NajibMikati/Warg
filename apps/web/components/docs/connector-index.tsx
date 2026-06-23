"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { MagnifyingGlass } from "@phosphor-icons/react";
import { ConnectorLogo } from "@/components/marketing/integrations/logo";
import { LIVE_INTEGRATIONS, SOON_INTEGRATIONS, type IntegrationEntry } from "@/lib/integrations";

/*
 * The connectors directory, rendered on the /docs/integrations hub. Modeled on
 * Composio's toolkits index: a search field over a calm grid of connector
 * tiles, each with its real logo, name, one-line capability, and an honest
 * status. Every tile links to its own /docs/integrations/[slug] page. Labels
 * come from the same descriptor-derived entries as the marketing grid, so they
 * cannot drift from what the platform does.
 */
const ALL = [...LIVE_INTEGRATIONS, ...SOON_INTEGRATIONS];
const FILTERS = ["All", "Live", "Coming soon"] as const;
type Filter = (typeof FILTERS)[number];

function Tile({ entry }: { entry: IntegrationEntry }) {
  const live = entry.status === "live";
  return (
    <Link
      href={`/docs/integrations/${entry.slug}`}
      className="group flex items-start gap-3 rounded-xl border bg-card p-4 no-underline transition-[border-color,transform] duration-150 ease-out hover:-translate-y-0.5 hover:border-accent/40"
    >
      <ConnectorLogo name={entry.name} size={36} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate text-[14px] font-semibold tracking-[-0.01em] text-foreground">
            {entry.name}
          </span>
          {!live && (
            <span className="shrink-0 rounded-full bg-inset px-1.5 py-0.5 text-[10px] font-medium text-faint">
              Soon
            </span>
          )}
        </div>
        <p className="mt-1 line-clamp-2 text-[12.5px] leading-relaxed text-muted">
          {entry.description}
        </p>
      </div>
    </Link>
  );
}

export function ConnectorIndex() {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("All");

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ALL.filter((e) => {
      if (filter === "Live" && e.status !== "live") return false;
      if (filter === "Coming soon" && e.status !== "soon") return false;
      if (!q) return true;
      return (
        e.name.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        e.description.toLowerCase().includes(q)
      );
    }).sort((a, b) => a.name.localeCompare(b.name));
  }, [query, filter]);

  return (
    <div className="not-prose my-7">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <MagnifyingGlass
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search connectors"
            className="h-10 w-full rounded-lg border bg-card pl-9 pr-3 text-[14px] text-foreground placeholder:text-faint focus:border-accent/50 focus:outline-none focus:ring-2 focus:ring-accent/20"
          />
        </div>
        <div className="flex items-center gap-1 rounded-lg border bg-card p-1">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className="rounded-md px-2.5 py-1.5 text-[12.5px] font-medium transition-colors duration-150"
              style={{
                color: filter === f ? "rgb(var(--foreground))" : "rgb(var(--muted-foreground))",
                background: filter === f ? "rgb(var(--inset))" : "transparent",
              }}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      <p className="mt-3 text-[12.5px] text-faint">
        {results.length} connector{results.length === 1 ? "" : "s"}
      </p>

      {results.length > 0 ? (
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {results.map((e) => (
            <Tile key={e.slug} entry={e} />
          ))}
        </div>
      ) : (
        <div className="mt-3 rounded-xl border bg-card px-4 py-10 text-center text-[14px] text-muted">
          No connector matches that. Anything reachable over MCP is still captured and
          governed through the{" "}
          <Link href="/docs/mcp" className="font-medium text-accent">
            universal connector
          </Link>
          .
        </div>
      )}
    </div>
  );
}

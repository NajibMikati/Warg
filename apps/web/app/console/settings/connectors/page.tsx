import { Suspense } from "react";
import { getIngestEndpoint } from "@/lib/ingest-endpoint";
import { CONSOLE_ACCOUNT } from "@/lib/account";
import { ConnectTabs, type Door } from "../connect/connect-tabs";
import { OutboundConnectors } from "./outbound";
import { PageHeader, ScaffoldContainer } from "../ui";

export const dynamic = "force-dynamic";

const DOORS = new Set<Door>(["gateway", "mcp", "sdk"]);

/*
 * CONNECTORS, warg's doors, in two directions:
 *
 *   HERO (inbound)      The three CONNECTION METHODS (Gateway / MCP / SDK), how
 *                       agents reach warg. An activation flow (the tight vertical
 *                       stepper), allowed to break the section-list pattern.
 *   SECONDARY (outbound) Where warg sends evidence and asks for approval, the
 *                       universal "Any MCP server" card + the grouped catalog.
 *
 * `?path=` deep-links a hero door (e.g. the universal card's "Set up MCP server"
 * lands on the MCP method).
 */
export default function ConnectorsPage({
  searchParams,
}: {
  searchParams?: { path?: string };
}) {
  const endpoint = getIngestEndpoint();
  const origin = endpoint.replace(/\/api\/events$/, "");
  const requested = searchParams?.path as Door | undefined;
  const initialDoor = requested && DOORS.has(requested) ? requested : "gateway";

  return (
    <ScaffoldContainer>
      <PageHeader
        title="Connectors"
        description="warg's doors, in two directions: how your agents reach warg, and where warg sends its evidence and approvals."
      />

      {/* HERO, connection methods (inbound). The activation flow. */}
      <section className="mt-7">
        <div className="mb-4">
          <h2 className="text-[13px] font-semibold tracking-[-0.01em] text-foreground">
            Connect your agents
          </h2>
          <p className="mt-1 text-pretty text-[12.5px] leading-relaxed text-muted">
            How agents get into warg. Route an agent through a door so every action it takes is
            gated, recorded, and reversible. Pick the door that matches how your agent runs.
          </p>
        </div>
        <ConnectTabs embedded origin={origin} account={CONSOLE_ACCOUNT} initialDoor={initialDoor} />
      </section>

      {/* SECONDARY, outbound connectors. useSearchParams needs a Suspense boundary. */}
      <Suspense fallback={null}>
        <OutboundConnectors />
      </Suspense>
    </ScaffoldContainer>
  );
}

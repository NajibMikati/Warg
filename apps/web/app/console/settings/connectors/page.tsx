import { Suspense } from "react";
import { OutboundConnectors } from "./outbound";
import { PageHeader, ScaffoldContainer } from "../ui";

export const dynamic = "force-dynamic";

/*
 * SETTINGS ▸ INTEGRATIONS (outbound), where warg sends its evidence and asks a
 * human to approve, and where it acts back on the world to undo an action. The
 * universal "Any MCP server" card leads, then the grouped catalog. How agents
 * reach warg (inbound) lives separately under Connect agents.
 *
 * This route stays `/connectors` because the OAuth connect/callback flow lands
 * here (?connect=, ?connected=, ?error=), handled inside OutboundConnectors.
 */
export default function IntegrationsPage() {
  return (
    <ScaffoldContainer>
      <PageHeader
        title="Integrations"
        description="Where warg sends evidence, asks for approval, and acts back on the world to reverse an action. Connect a destination so warg can reach it with your own credentials."
      />
      {/* useSearchParams (OAuth return params) needs a Suspense boundary. */}
      <Suspense fallback={null}>
        <OutboundConnectors />
      </Suspense>
    </ScaffoldContainer>
  );
}

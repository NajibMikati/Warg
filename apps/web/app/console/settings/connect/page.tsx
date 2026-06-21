import { getIngestEndpoint } from "@/lib/ingest-endpoint";
import { CONSOLE_ACCOUNT } from "@/lib/account";
import { ConnectTabs, type Door } from "./connect-tabs";

export const dynamic = "force-dynamic";

const DOORS = new Set<Door>(["gateway", "mcp", "sdk"]);

/* Three doors, one chain: Gateway | MCP | SDK. The optional ?path= deep-links a
 * door (e.g. the Connectors "Set up MCP server" action lands on the MCP path). */
export default function ConnectPage({
  searchParams,
}: {
  searchParams?: { path?: string };
}) {
  const endpoint = getIngestEndpoint();
  const origin = endpoint.replace(/\/api\/events$/, "");
  const requested = searchParams?.path as Door | undefined;
  const initialDoor = requested && DOORS.has(requested) ? requested : "gateway";
  return <ConnectTabs origin={origin} account={CONSOLE_ACCOUNT} initialDoor={initialDoor} />;
}

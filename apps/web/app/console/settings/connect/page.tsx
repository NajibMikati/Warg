import { getIngestEndpoint } from "@/lib/ingest-endpoint";
import { CONSOLE_ACCOUNT } from "@/lib/account";
import { ConnectTabs, type Door } from "./connect-tabs";

export const dynamic = "force-dynamic";

const DOORS = new Set<Door>(["gateway", "mcp", "sdk"]);

/*
 * SETTINGS ▸ CONNECT AGENTS (inbound), how agents reach warg. The activation
 * flow: a method selector (Gateway / MCP / SDK) over a numbered stepper that ends
 * by listening for the first governed request. This is the inbound door; where
 * warg sends evidence OUT lives separately under Integrations.
 *
 * `?path=` deep-links a method (e.g. ?path=mcp lands on the MCP proxy).
 */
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

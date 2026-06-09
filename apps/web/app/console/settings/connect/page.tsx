import { getIngestEndpoint } from "@/lib/ingest-endpoint";
import { CONSOLE_ACCOUNT } from "@/lib/account";
import { ConnectTabs } from "./connect-tabs";

export const dynamic = "force-dynamic";

/* Three doors, one chain: Gateway | MCP | SDK (Level-3 in-page tabs). */
export default function ConnectPage() {
  const endpoint = getIngestEndpoint();
  const origin = endpoint.replace(/\/api\/events$/, "");
  return <ConnectTabs origin={origin} account={CONSOLE_ACCOUNT} />;
}

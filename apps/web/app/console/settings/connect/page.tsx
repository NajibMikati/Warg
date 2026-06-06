import { getIngestEndpoint } from "@/lib/ingest-endpoint";
import { CONSOLE_ACCOUNT } from "@/lib/account";
import { ConnectQuickstart } from "./connect-quickstart";

export const dynamic = "force-dynamic";

export default function ConnectPage() {
  const endpoint = getIngestEndpoint();
  const origin = endpoint.replace(/\/api\/events$/, "");
  return <ConnectQuickstart origin={origin} account={CONSOLE_ACCOUNT} />;
}

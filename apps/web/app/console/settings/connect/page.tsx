import { getIngestEndpoint } from "@/lib/ingest-endpoint";
import { CONSOLE_ACCOUNT } from "@/lib/account";
import { ConnectQuickstart } from "./connect-quickstart";

export const dynamic = "force-dynamic";

export default function ConnectPage() {
  return <ConnectQuickstart endpoint={getIngestEndpoint()} account={CONSOLE_ACCOUNT} />;
}

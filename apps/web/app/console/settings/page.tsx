/*
 * SETTINGS (server) — resolves the live ingest endpoint from the request host
 * and whether key-based access is enabled (a boolean only; a secret VALUE is
 * never read or exposed). All presentation lives in the client SettingsView.
 */

import { headers } from "next/headers";
import { SettingsView } from "./settings-view";

export const dynamic = "force-dynamic";

export default function SettingsPage() {
  const h = headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto =
    h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const endpoint = `${proto}://${host}/api/events`;
  const secretRequired = !!process.env.INGEST_SECRET;

  return <SettingsView endpoint={endpoint} secretRequired={secretRequired} />;
}

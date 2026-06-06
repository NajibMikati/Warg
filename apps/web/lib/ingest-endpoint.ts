import { headers } from "next/headers";

/**
 * Resolve the public ingest endpoint from the incoming request host. Server-only
 * (reads request headers); never exposes any secret. Shared by the Connect and
 * API Keys settings tabs so the quickstart and key flows show a real URL.
 */
export function getIngestEndpoint(): string {
  const h = headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto =
    h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}/api/events`;
}

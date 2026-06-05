/** Shared config + pretty logging for the demo agents. */

export const ENDPOINT =
  process.env.ACCOUNTABILITY_API_URL ??
  process.env.AGENT_ENDPOINT ??
  "http://localhost:3000/api/events";

/** Optional shared secret (Bearer) for the hosted backend. */
export const SECRET = process.env.INGEST_SECRET;

export function banner(title: string): void {
  console.log("\n" + "─".repeat(64));
  console.log("  " + title);
  console.log("─".repeat(64));
  console.log(`  ingestion endpoint: ${ENDPOINT}\n`);
}

export function logEvent(
  label: string,
  detail: Record<string, unknown>,
): void {
  console.log(`  • ${label}`, JSON.stringify(detail));
}

export function done(sessionId: string, delivered: boolean): void {
  console.log(
    `\n  ${delivered ? "✓ all evidence delivered" : "⚠ some events still queued (is the web app running?)"}`,
  );
  console.log(`  session: ${sessionId}`);
  console.log(`  → open the console:  http://localhost:3000/console\n`);
}

export function newSessionId(prefix: string): string {
  return `${prefix}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "")}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

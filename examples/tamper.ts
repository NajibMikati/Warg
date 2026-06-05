/**
 * TAMPER DEMO — proves the integrity badge is real, not decorative.
 *
 * Edits a stored event's `outcome` in the local dev file store WITHOUT
 * recomputing its hash (exactly what a malicious actor editing the DB would do).
 * Refresh the console: that event — and everything chained after it — flips to
 * "Tampered ✗", because /api/verify recomputes verifyChain over stored evidence.
 *
 * Only works with the local-file backend (no Supabase env). Usage:
 *   pnpm --filter @accountability/examples exec tsx tamper.ts [session_id]
 */

import { promises as fs } from "node:fs";
import path from "node:path";

interface StoredEvent {
  id: string;
  session_id: string;
  outcome: Record<string, unknown>;
  [k: string]: unknown;
}

async function main() {
  // The web app writes the store relative to ITS cwd (apps/web).
  const candidates = [
    path.resolve(process.cwd(), "../apps/web/.local-store/events.json"),
    path.resolve(process.cwd(), "../../apps/web/.local-store/events.json"),
    path.resolve(process.cwd(), "apps/web/.local-store/events.json"),
  ];

  let file = "";
  for (const c of candidates) {
    try {
      await fs.access(c);
      file = c;
      break;
    } catch {
      /* keep looking */
    }
  }
  if (!file) {
    console.error(
      "Could not find the local event store. Run a demo first, or you're on Supabase (tamper via the DB instead).",
    );
    process.exit(1);
  }

  const events = JSON.parse(await fs.readFile(file, "utf8")) as StoredEvent[];
  const sessionArg = process.argv[2];
  const pool = sessionArg
    ? events.filter((e) => e.session_id === sessionArg)
    : events;

  if (pool.length === 0) {
    console.error("No events to tamper with for that session.");
    process.exit(1);
  }

  // Tamper a middle event so we can see the break propagate through later ones.
  const victim = pool[Math.floor(pool.length / 2)]!;
  victim.outcome = { ...victim.outcome, __tampered_by_demo: true };

  await fs.writeFile(file, JSON.stringify(events, null, 2), "utf8");

  console.log(`Tampered event ${victim.id} (session ${victim.session_id}).`);
  console.log("Refresh http://localhost:3000/console — it will show Tampered ✗.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

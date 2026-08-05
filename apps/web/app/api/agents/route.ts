/**
 * /api/agents — the multi-agent overview for an account.
 *
 * GET ?account_id=...  → one row per DISTINCT agent the account has ever sent
 * events under (an agent "exists" by sending ≥1 event — no registration). Each
 * row carries exact per-status counts + last-active (from the account_agents()
 * SQL aggregation, so it scales to any agent count) PLUS a recomputed integrity
 * roll-up.
 *
 * Integrity is NEVER trusted from a flag: we recompute it from the hash chain
 * with verifyChain over a bounded window of the account's most-recent events
 * (INTEGRITY_SCAN), grouped by session and attributed back to each agent. The
 * window keeps the endpoint cheap for high-volume accounts; counts above stay
 * exact regardless. For an agent whose entire history fits the window this is a
 * complete verdict; otherwise it reflects recent activity (state: "verified").
 */

import { NextResponse } from "next/server";
import { verifyChain, type AgentEvent } from "@accountability/core";
import { getStore, type AgentSummary } from "@/lib/store";
import { GOV_AGENT } from "@/lib/trust";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const INTEGRITY_SCAN = 3000;

type IntegrityState = "verified" | "tampered" | "checking";

/** Follow prev_hash → hash links into true chain order (same as /api/verify). */
function orderByChain(events: AgentEvent[]): AgentEvent[] {
  if (events.length < 2) return events;
  const byPrev = new Map<string | null, AgentEvent>();
  for (const e of events) byPrev.set(e.prev_hash ?? null, e);
  const genesis = events.find((e) => !e.prev_hash);
  if (!genesis) return events;
  const ordered: AgentEvent[] = [];
  const seen = new Set<string>();
  let current: AgentEvent | undefined = genesis;
  while (current && !seen.has(current.id)) {
    ordered.push(current);
    seen.add(current.id);
    current = current.hash ? byPrev.get(current.hash) : undefined;
  }
  return ordered.length === events.length ? ordered : events;
}

export async function GET(request: Request): Promise<NextResponse> {
  const accountId =
    new URL(request.url).searchParams.get("account_id") ?? "default";
  const store = getStore();

  try {
    // Exclude the internal governance pseudo-agent that records tier changes.
    const agents = (await store.listAgents(accountId)).filter((a) => a.agent_id !== GOV_AGENT);

    // Recompute integrity over a bounded recent window, per agent.
    const { events } = await store.query({
      account_id: accountId,
      limit: INTEGRITY_SCAN,
      offset: 0,
    });
    // query() returns newest-first; verification walks prev_hash → hash, so flip
    // to chain order BEFORE grouping. Otherwise orderByChain's fallback (when a
    // session's links don't reconstruct) verifies a reversed chain and reports
    // valid events as tampered — this once inflated 12 real breaks to 114.
    const chronological = [...events].sort((a, b) =>
      a.timestamp.localeCompare(b.timestamp),
    );
    const bySession = new Map<string, AgentEvent[]>();
    for (const e of chronological) {
      const arr = bySession.get(e.session_id);
      if (arr) arr.push(e);
      else bySession.set(e.session_id, [e]);
    }

    // agent_id → { checked, tampered }
    const roll = new Map<string, { checked: number; tampered: number }>();
    for (const sessionEvents of bySession.values()) {
      const result = await verifyChain(orderByChain(sessionEvents));
      const verdict = new Map(result.events.map((e) => [e.id, e.valid]));
      for (const e of sessionEvents) {
        const r = roll.get(e.agent_id) ?? { checked: 0, tampered: 0 };
        r.checked += 1;
        if (verdict.get(e.id) === false) r.tampered += 1;
        roll.set(e.agent_id, r);
      }
    }

    const withIntegrity = agents.map((a: AgentSummary) => {
      const r = roll.get(a.agent_id);
      let state: IntegrityState;
      if (!r || r.checked === 0) state = "checking";
      else if (r.tampered > 0) state = "tampered";
      else state = "verified";
      return {
        ...a,
        integrity: {
          state,
          checked: r?.checked ?? 0,
          tampered: r?.tampered ?? 0,
        },
      };
    });

    return NextResponse.json({ agents: withIntegrity, account: accountId });
  } catch (err) {
    return NextResponse.json(
      { error: "store_error", message: String(err) },
      { status: 500 },
    );
  }
}

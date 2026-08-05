/**
 * /api/governance/trust — trust tiers over the agents warg monitors.
 *
 * GET  ?account_id=  → every agent with its current tier, time-in-tier, recent
 *      incidents, an earned-promotion suggestion, a circuit-breaker verdict, and
 *      its promote/demote history. Tier state is read from the append-only
 *      trust_assignment events; signals are computed from the agent's record.
 *
 * POST { account_id, agent_id, tier?, action?, reason?, by? }
 *      Records a tier change (or suspend/reinstate) as a hash-chained governance
 *      event. The trust ladder is itself accountable.
 */

import { NextResponse } from "next/server";
import { z } from "zod";
import { computeHash, verifyChain, type AgentEvent, type SealedEvent } from "@accountability/core";
import { getStore, appendToSession } from "@/lib/store";
import { checkSecret } from "@/lib/auth";
import {
  DEFAULT_TIER,
  GOV_AGENT,
  TRUST_ACTION,
  TRUST_SESSION,
  TIER_ORDER,
  circuitBreaker,
  suggestPromotion,
  type Tier,
  type TrustSignals,
} from "@/lib/trust";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SCAN = 3000;
const DAY = 86_400_000;

interface TrustChange {
  tier: Tier;
  previous: Tier | null;
  at: string;
  by: string;
  reason: string;
  suspended: boolean;
}

const actionKey = (e: AgentEvent) => (e.tool_name && e.tool_name.length ? e.tool_name : e.action_type);

function orderByChain(events: AgentEvent[]): AgentEvent[] {
  if (events.length < 2) return events;
  const byPrev = new Map<string | null, AgentEvent>();
  for (const e of events) byPrev.set(e.prev_hash ?? null, e);
  const genesis = events.find((e) => !e.prev_hash);
  if (!genesis) return events;
  const ordered: AgentEvent[] = [];
  const seen = new Set<string>();
  let cur: AgentEvent | undefined = genesis;
  while (cur && !seen.has(cur.id)) {
    ordered.push(cur);
    seen.add(cur.id);
    cur = cur.hash ? byPrev.get(cur.hash) : undefined;
  }
  return ordered.length === events.length ? ordered : events;
}

/** Latest tier assignment per target agent, with history, from trust events. */
async function loadAssignments(accountId: string): Promise<
  Map<string, { tier: Tier; since: string; by: string; suspended: boolean; fail_mode: "open" | "closed"; history: TrustChange[] }>
> {
  const store = getStore();
  const { events } = await store.query({
    account_id: accountId,
    action_type: TRUST_ACTION,
    limit: 1000,
    offset: 0,
  });
  // Oldest first to build history in order.
  const chron = [...events].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  const map = new Map<
    string,
    { tier: Tier; since: string; by: string; suspended: boolean; fail_mode: "open" | "closed"; history: TrustChange[] }
  >();
  for (const e of chron) {
    const o = (e.outcome ?? {}) as Record<string, unknown>;
    const target = String(o.target ?? "");
    if (!target) continue;
    const tier = (o.tier as Tier) ?? DEFAULT_TIER;
    const change: TrustChange = {
      tier,
      previous: (o.previous as Tier) ?? null,
      at: e.timestamp,
      by: String(o.by ?? "console"),
      reason: String(o.reason ?? ""),
      suspended: Boolean(o.suspended),
    };
    const prev = map.get(target);
    // fail_mode is sticky: an assignment that does not restate it keeps the prior.
    const failMode: "open" | "closed" =
      o.fail_mode === "closed" ? "closed" : o.fail_mode === "open" ? "open" : prev?.fail_mode ?? "open";
    map.set(target, {
      tier,
      since: change.at,
      by: change.by,
      suspended: change.suspended,
      fail_mode: failMode,
      history: [...(prev?.history ?? []), change],
    });
  }
  return map;
}

export async function GET(request: Request): Promise<NextResponse> {
  const accountId = new URL(request.url).searchParams.get("account_id") ?? "default";
  const store = getStore();
  try {
    const [agents, assignments, scan] = await Promise.all([
      store.listAgents(accountId),
      loadAssignments(accountId),
      store.query({ account_id: accountId, limit: SCAN, offset: 0 }),
    ]);

    // Group the scan window by agent and by session for signal computation.
    const now = Date.now();
    const bySession = new Map<string, AgentEvent[]>();
    for (const e of scan.events) {
      const arr = bySession.get(e.session_id);
      if (arr) arr.push(e);
      else bySession.set(e.session_id, [e]);
    }
    // Recompute integrity per session → tampered per agent. Chronological sort
    // FIRST: orderByChain falls back to the given order when the chain can't be
    // walked (genesis outside the scan window), and the store returns newest-
    // first — verifying a reversed chain flags every event as tampered.
    const tampered = new Map<string, number>();
    for (const evs of bySession.values()) {
      const chron = [...evs].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
      const result = await verifyChain(orderByChain(chron));
      const verdict = new Map(result.events.map((e) => [e.id, e.valid]));
      for (const e of evs) {
        if (verdict.get(e.id) === false) tampered.set(e.agent_id, (tampered.get(e.agent_id) ?? 0) + 1);
      }
    }
    // Per-agent run-repeat + today/avg volume from the window.
    const perAgent = new Map<
      string,
      { first: number; last: number; today: number; days: Set<string>; runRepeat: Map<string, Map<string, number>> }
    >();
    for (const e of scan.events) {
      const t = new Date(e.timestamp).getTime();
      const day = e.timestamp.slice(0, 10);
      const a = perAgent.get(e.agent_id) ?? {
        first: t,
        last: t,
        today: 0,
        days: new Set<string>(),
        runRepeat: new Map(),
      };
      a.first = Math.min(a.first, t);
      a.last = Math.max(a.last, t);
      a.days.add(day);
      if (now - t < DAY) a.today += 1;
      const runs = a.runRepeat.get(e.session_id) ?? new Map<string, number>();
      runs.set(actionKey(e), (runs.get(actionKey(e)) ?? 0) + 1);
      a.runRepeat.set(e.session_id, runs);
      perAgent.set(e.agent_id, a);
    }

    const out = agents
      .filter((a) => a.agent_id !== GOV_AGENT)
      .map((a) => {
        const asg = assignments.get(a.agent_id);
        const tier: Tier = asg?.tier ?? DEFAULT_TIER;
        const pa = perAgent.get(a.agent_id);
        const tamp = tampered.get(a.agent_id) ?? 0;
        const daysActive = pa ? Math.max(0, Math.round((pa.last - pa.first) / DAY)) : 0;
        const recentIncidents = (() => {
          let n = 0;
          for (const e of scan.events) {
            if (e.agent_id !== a.agent_id) continue;
            if (now - new Date(e.timestamp).getTime() >= DAY) continue;
            if (e.status === "blocked" || e.status === "failed") n += 1;
          }
          return n + tamp;
        })();
        let maxRunRepeat = 0;
        for (const runs of pa?.runRepeat.values() ?? []) {
          for (const c of runs.values()) maxRunRepeat = Math.max(maxRunRepeat, c);
        }
        const avgDaily = pa && pa.days.size > 0 ? a.total / pa.days.size : a.total;
        const baselineRatio = avgDaily > 0 ? (pa?.today ?? 0) / avgDaily : 1;

        const signals: TrustSignals = {
          daysActive,
          total: a.total,
          blocked: a.blocked,
          failed: a.failed,
          tampered: tamp,
          recentIncidents,
          maxRunRepeat,
          baselineRatio,
        };
        const suspended = asg?.suspended ?? false;
        const breaker = suspended ? null : circuitBreaker(tier, signals);
        const suggestion = suspended ? null : suggestPromotion(tier, signals);
        return {
          agent_id: a.agent_id,
          tier,
          assigned: Boolean(asg),
          suspended,
          fail_mode: asg?.fail_mode ?? "open",
          since: asg?.since ?? null,
          time_in_tier_days: asg ? Math.max(0, Math.round((now - new Date(asg.since).getTime()) / DAY)) : null,
          incidents: recentIncidents,
          tampered: tamp,
          signals,
          suggestion,
          breaker,
          history: asg?.history ?? [],
          last_active: a.last_active,
          total: a.total,
        };
      });

    return NextResponse.json({ agents: out, account: accountId, tiers: TIER_ORDER });
  } catch (err) {
    return NextResponse.json({ error: "trust_error", message: String(err) }, { status: 500 });
  }
}

const Body = z.object({
  account_id: z.string().min(1).default("default"),
  agent_id: z.string().min(1),
  tier: z.enum(["observed", "supervised", "trusted", "principal"]).optional(),
  action: z.enum(["suspend", "reinstate"]).optional(),
  // Per-agent failure mode for an ENGINE-level policy error. Opt-in fail-closed.
  fail_mode: z.enum(["open", "closed"]).optional(),
  previous: z.enum(["observed", "supervised", "trusted", "principal"]).optional(),
  reason: z.string().optional(),
  by: z.string().optional(),
});

export async function POST(request: Request): Promise<NextResponse> {
  const gate = checkSecret(request);
  if (!gate.ok) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body", issues: parsed.error.issues }, { status: 400 });
  }
  const b = parsed.data;
  if (!b.tier && !b.action && !b.fail_mode) {
    return NextResponse.json({ error: "invalid_body", message: "tier, action, or fail_mode required" }, { status: 400 });
  }
  const store = getStore();
  try {
    const assignments = await loadAssignments(b.account_id);
    const current = assignments.get(b.agent_id);
    const tier: Tier = b.tier ?? current?.tier ?? DEFAULT_TIER;
    const suspended = b.action === "suspend" ? true : b.action === "reinstate" ? false : false;
    const reason =
      b.reason ??
      (b.action === "suspend"
        ? "Suspended by an operator."
        : b.action === "reinstate"
          ? "Reinstated by an operator."
          : b.fail_mode
            ? `Failure mode set to fail ${b.fail_mode}.`
            : `Set to ${tier}.`);

    // The trust ledger is a single shared session; atomic append keeps it linear
    // even when several tier changes land at once.
    await appendToSession(
      store,
      TRUST_SESSION,
      async (prevHash) => {
        const draft: AgentEvent = {
          id: crypto.randomUUID(),
          timestamp: new Date().toISOString(),
          agent_id: GOV_AGENT,
          session_id: TRUST_SESSION,
          action_type: TRUST_ACTION,
          tool_name: TRUST_ACTION,
          inputs: { target: b.agent_id, tier },
          reasoning: reason,
          authority: b.by ?? "console",
          outcome: {
            target: b.agent_id,
            tier,
            previous: b.previous ?? current?.tier ?? null,
            suspended,
            reason,
            by: b.by ?? "console",
            // Carry the failure mode so loadTierMap can read it; absent = inherit.
            ...(b.fail_mode ? { fail_mode: b.fail_mode } : {}),
          },
          status: "completed",
          metadata: { account_id: b.account_id, trust: true, target: b.agent_id },
          prev_hash: prevHash,
          hash: null,
        };
        const hash = await computeHash(draft, prevHash);
        return { ...draft, hash } as SealedEvent;
      },
      b.account_id,
    );
    return NextResponse.json({ ok: true, agent_id: b.agent_id, tier, suspended }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: "assign_failed", message: String(err) }, { status: 500 });
  }
}

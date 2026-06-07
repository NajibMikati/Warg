/*
 * Runner. Provisions a warg key + provider key + guardrail rules, then runs the
 * selected agents through the gateway as live traffic. After a data-sync run it
 * demonstrates a real undo through the reversibility endpoint.
 *
 *   pnpm test-agents            # all agents
 *   pnpm test-agents rogue      # just the rogue agent
 *   pnpm test-agents support research
 */

import { config } from "./lib/env.js";
import { ensureGuardrails, ensureProviderKey, ensureWargKey } from "./lib/provision.js";
import type { Agent, AgentResult } from "./agents/types.js";
import { supportAgent } from "./agents/support-agent.js";
import { dataSyncAgent } from "./agents/data-sync-agent.js";
import { researchAgent } from "./agents/research-agent.js";
import { opsAgent } from "./agents/ops-agent.js";
import { rogueAgent } from "./agents/rogue-agent.js";

const AGENTS: Record<string, Agent> = {
  support: supportAgent,
  "data-sync": dataSyncAgent,
  research: researchAgent,
  ops: opsAgent,
  rogue: rogueAgent,
};

function mask(key: string | null): string {
  if (!key) return "(none)";
  return key.length > 12 ? `${key.slice(0, 12)}…` : key;
}

function adminHeaders(): Record<string, string> {
  const h: Record<string, string> = { "content-type": "application/json" };
  if (config.ingestSecret) h["authorization"] = `Bearer ${config.ingestSecret}`;
  return h;
}

/** Find a completed, undoable event from a session and compensate it for real. */
async function demoUndo(session: string): Promise<void> {
  console.log("\n• Reversal demo");
  let eventId: string | null = null;
  try {
    const url = `${config.baseUrl}/api/events?account_id=${encodeURIComponent(
      config.account,
    )}&session_id=${encodeURIComponent(session)}&action_type=create_record&status=completed&limit=5`;
    const res = await fetch(url);
    const json = (await res.json()) as any;
    eventId = json?.events?.[0]?.id ?? null;
  } catch {
    /* ignore */
  }
  if (!eventId) {
    console.log("    no completed create_record found yet (events may still be flushing).");
    return;
  }

  const res = await fetch(`${config.baseUrl}/api/reversibility/compensate`, {
    method: "POST",
    headers: adminHeaders(),
    body: JSON.stringify({ account_id: config.account, event_id: eventId }),
  });
  const json = (await res.json().catch(() => null)) as any;
  if (json?.ok && json?.compensation?.id) {
    const inv = json.inverse ? `${json.inverse.name}(${Object.keys(json.inverse.inputs ?? {}).join(", ")})` : "inverse";
    console.log(`    undid ${eventId.slice(0, 8)}… via ${inv}`);
    console.log(`    linked reversal event: ${String(json.compensation.id).slice(0, 8)}… (status ${json.status})`);
  } else {
    console.log(`    compensate → ${json?.status ?? res.status} ${json?.reason ?? ""}`);
  }
}

async function countEvents(): Promise<number> {
  try {
    const res = await fetch(
      `${config.baseUrl}/api/events?account_id=${encodeURIComponent(config.account)}&limit=1`,
    );
    const json = (await res.json()) as any;
    return Number(json?.total ?? 0);
  } catch {
    return -1;
  }
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2).filter((a) => a !== "all");
  const selected = argv.length > 0 ? argv : Object.keys(AGENTS);
  const unknown = selected.filter((s) => !AGENTS[s]);
  if (unknown.length > 0) {
    console.error(`Unknown agent(s): ${unknown.join(", ")}. Valid: ${Object.keys(AGENTS).join(", ")}, all`);
    process.exit(1);
  }

  console.log("warg test-agents");
  console.log(`  gateway   ${config.baseUrl}`);
  console.log(`  account   ${config.account}`);
  console.log(`  provider  ${config.provider} (${config.model})`);

  // ── Provisioning ──────────────────────────────────────────────────────────
  console.log("\n• Setup");
  try {
    await ensureWargKey();
    console.log(`    warg key  ${mask(config.wargKey)}`);
  } catch (e) {
    console.error(`    ${(e as Error).message}`);
    process.exit(1);
  }
  const providerState = await ensureProviderKey();
  console.log(
    `    provider key ${providerState}` +
      (providerState === "skipped" && !config.openaiKey
        ? " (set OPENAI_API_KEY for live LLM calls)"
        : ""),
  );
  await ensureGuardrails();
  console.log("    guardrail rules ensured");

  const before = await countEvents();

  // ── Run agents ──────────────────────────────────────────────────────────
  const results: AgentResult[] = [];
  let dataSyncSession: string | null = null;
  for (const name of selected) {
    const agent = AGENTS[name]!;
    console.log(`\n• ${agent.name} — ${agent.description}`);
    const r = await agent.run();
    results.push(r);
    if (name === "data-sync") dataSyncSession = r.session;
  }

  if (dataSyncSession) {
    // Give async ingest a moment to land before we look the event up.
    await new Promise((res) => setTimeout(res, 1500));
    await demoUndo(dataSyncSession);
  }

  // ── Summary ───────────────────────────────────────────────────────────────
  const after = await countEvents();
  console.log("\n── Summary ───────────────────────────────────────────");
  for (const r of results) {
    console.log(
      `  ${r.agent.padEnd(18)} llm:${r.llmCalls}  ok:${r.toolCompleted}  pending:${r.toolPending}  blocked:${r.toolBlocked}` +
        (r.note ? `  — ${r.note}` : ""),
    );
  }
  if (before >= 0 && after >= 0) {
    console.log(`\n  events in account: ${before} → ${after} (+${after - before})`);
  }
  console.log("\n  Open the console to see runs, costs, guardrail Activity, and reversals.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

#!/usr/bin/env node
/**
 * ──────────────────────────────────────────────────────────────────────────
 *  @accountability/mcp — warg's stdio MCP wrapper
 * ──────────────────────────────────────────────────────────────────────────
 *
 *   npx @accountability/mcp \
 *     --server "npx -y @modelcontextprotocol/server-filesystem /tmp" \
 *     --api-key warg_sk_... --agent-id my-agent \
 *     --endpoint https://<host>/api/events
 *
 * Spawns the stdio MCP server as a child process, exposes stdio to the host
 * client (Claude Desktop, Cursor, anything speaking MCP stdio), and runs the
 * SAME intercept lifecycle as warg's hosted MCP proxy, in-process, by
 * reusing @accountability/core:
 *
 *   - tools/call → synchronous fail-open policy check BEFORE forwarding
 *     (PolicyEngine, fetched from the warg API, refreshed in background).
 *   - block → tool-level isError result with a parseable { warg } body.
 *   - require_approval → records the held event, waits for the human
 *     decision up to the hold window; approved → forwards; denied/expired →
 *     tool-level verdict with the retry contract (approval arms a grant).
 *   - allow → forwards; the child's result is recorded as a hash-chained
 *     event (Recorder + Transport: same events, same chain, same console).
 *   - Everything else passes through untouched.
 *
 * MCP stdio framing is newline-delimited JSON; we never reorder or buffer
 * messages we are not intercepting.
 */

import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import process from "node:process";
import {
  PolicyEngine,
  Recorder,
  Transport,
  waitForDecision,
} from "@accountability/core";

/* ── Args ──────────────────────────────────────────────────────────────────*/

interface Args {
  server: string;
  endpoint: string;
  apiKey?: string;
  agentId: string;
  sessionId: string;
  authority: string;
  serverName: string;
  holdSeconds: number;
}

function parseArgs(argv: string[]): Args {
  const get = (flag: string): string | undefined => {
    const i = argv.indexOf(flag);
    return i >= 0 && i + 1 < argv.length ? argv[i + 1] : undefined;
  };
  const server = get("--server");
  const endpoint = get("--endpoint") ?? process.env.ACCOUNTABILITY_API_URL;
  if (!server || !endpoint) {
    process.stderr.write(
      "usage: npx @accountability/mcp --server \"<command>\" --endpoint https://<host>/api/events " +
        "[--api-key warg_sk_...] [--agent-id my-agent] [--session-id id] [--name slug] [--hold-seconds 50]\n",
    );
    process.exit(2);
  }
  return {
    server,
    endpoint,
    apiKey: get("--api-key") ?? process.env.WARG_API_KEY,
    agentId: get("--agent-id") ?? "mcp-client",
    sessionId: get("--session-id") ?? `mcp-stdio-${Date.now().toString(36)}`,
    authority: get("--authority") ?? "cli:warg-mcp",
    serverName: get("--name") ?? "stdio",
    holdSeconds: Number(get("--hold-seconds") ?? 50) || 50,
  };
}

/* ── JSON-RPC helpers (stdio framing = one JSON message per line) ──────────*/

interface RpcMessage {
  jsonrpc?: string;
  id?: number | string | null;
  method?: string;
  params?: Record<string, unknown>;
  result?: Record<string, unknown>;
  error?: { code: number; message: string };
}

function verdictResult(
  id: number | string | null,
  warg: Record<string, unknown>,
): RpcMessage {
  return {
    jsonrpc: "2.0",
    id,
    result: {
      isError: true,
      content: [{ type: "text", text: JSON.stringify({ warg }) }],
    },
  };
}

const MAX_OUTCOME_CHARS = 4000;
function truncateResult(result: unknown): unknown {
  const raw = JSON.stringify(result ?? null);
  if (raw.length <= MAX_OUTCOME_CHARS) return result;
  return { truncated: true, preview: raw.slice(0, MAX_OUTCOME_CHARS) };
}

/* ── Main ──────────────────────────────────────────────────────────────────*/

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const apiBase = args.endpoint.replace(/\/events\/?$/, "");

  // The same capture spine every SDK integration uses: fail-safe transport,
  // per-session recorder (owns the hash chain), fail-open policy engine.
  const transport = new Transport({ endpoint: args.endpoint, apiKey: args.apiKey });
  const policyEngine = new PolicyEngine({
    endpoint: `${apiBase}/policies`,
    accountId: "default",
    secret: args.apiKey,
  });
  policyEngine.start();
  const recorder = new Recorder({
    agent_id: args.agentId,
    session_id: args.sessionId,
    authority: args.authority,
    transport,
    policyEngine,
  });
  const eventMeta = { gateway: "mcp", mcp_server: args.serverName };

  // Spawn the wrapped stdio server. stderr passes through for debuggability.
  const child = spawn(args.server, { shell: true, stdio: ["pipe", "pipe", "inherit"] });
  child.on("exit", (code) => process.exit(code ?? 0));
  process.on("SIGINT", () => child.kill("SIGINT"));
  process.on("SIGTERM", () => child.kill("SIGTERM"));

  const toChild = (msg: unknown) => child.stdin.write(`${JSON.stringify(msg)}\n`);
  const toHost = (msg: unknown) => process.stdout.write(`${JSON.stringify(msg)}\n`);

  // tools/call requests we forwarded, awaiting the child's response so the
  // outcome can be recorded (id → call info).
  const inFlight = new Map<
    number | string,
    { tool: string; args: Record<string, unknown>; approvalId?: string }
  >();

  /* ── Child → host: passthrough + outcome recording ── */
  createInterface({ input: child.stdout }).on("line", (line) => {
    if (!line.trim()) return;
    process.stdout.write(`${line}\n`); // verbatim, never reordered
    try {
      const msg = JSON.parse(line) as RpcMessage;
      if (msg.id === undefined || msg.id === null) return;
      const call = inFlight.get(msg.id);
      if (!call) return;
      inFlight.delete(msg.id);
      const isError = Boolean(msg.error) || Boolean(msg.result?.isError);
      void recorder.record({
        action_type: call.tool,
        tool_name: call.tool,
        inputs: call.args,
        outcome: {
          result: truncateResult(msg.result ?? null),
          ...(msg.error ? { rpc_error: msg.error } : {}),
        },
        status: isError ? "failed" : "completed",
        metadata: {
          ...eventMeta,
          ...(call.approvalId ? { approval_id: call.approvalId } : {}),
        },
      });
    } catch {
      /* non-JSON line — already passed through */
    }
  });

  /* ── Host → child: intercept tools/call, passthrough the rest ── */
  createInterface({ input: process.stdin }).on("line", (line) => {
    if (!line.trim()) return;
    let msg: RpcMessage | null = null;
    try {
      msg = JSON.parse(line) as RpcMessage;
    } catch {
      msg = null;
    }
    if (!msg || msg.method !== "tools/call") {
      child.stdin.write(`${line}\n`);
      return;
    }
    void interceptToolCall(msg, line);
  });
  process.stdin.on("end", () => child.stdin.end());

  async function interceptToolCall(msg: RpcMessage, rawLine: string): Promise<void> {
    const id = msg.id ?? null;
    const params = (msg.params ?? {}) as {
      name?: string;
      arguments?: Record<string, unknown>;
    };
    const tool = typeof params.name === "string" ? params.name : "unknown_tool";
    const toolArgs =
      params.arguments && typeof params.arguments === "object" && !Array.isArray(params.arguments)
        ? params.arguments
        : {};

    // Synchronous, fail-open policy check (identical engine to every door).
    const decision = recorder.evaluatePolicy(tool, toolArgs);
    const ruleName =
      decision.rule?.label && decision.rule.label.length > 0
        ? decision.rule.label
        : (decision.rule?.action_type ?? null);

    if (decision.decision === "block") {
      const held = await recorder.record({
        action_type: tool,
        tool_name: tool,
        inputs: toolArgs,
        outcome: { blocked_by_policy: true, policy: { mode: "block", rule: ruleName } },
        status: "blocked",
        reasoning: "Blocked by the warg stdio wrapper before reaching the server.",
        metadata: eventMeta,
      });
      toHost(
        verdictResult(id, {
          decision: "blocked",
          rule: ruleName,
          event_id: held?.id ?? null,
          message: `Tool call "${tool}" was blocked by a Warg policy and did not reach the server.`,
        }),
      );
      return;
    }

    if (decision.decision === "require_approval") {
      const held = await recorder.record({
        action_type: tool,
        tool_name: tool,
        inputs: toolArgs,
        outcome: { held_for_approval: true, policy: { mode: "require_approval", rule: ruleName } },
        status: "pending",
        reasoning: "Held for approval by the warg stdio wrapper before reaching the server.",
        metadata: eventMeta,
      });
      await transport.drain(5_000); // the console must see the pending event

      // Hold the call open up to the hold window, exactly like the hosted proxy.
      const verdict = held
        ? await waitForDecision(apiBase, held.id, {
            timeoutMs: args.holdSeconds * 1000,
            apiKey: args.apiKey,
          })
        : "timeout";

      if (verdict === "approved" && held) {
        // Approval armed a one-shot grant; forward the original call once and
        // link the executed event via metadata.approval_id (recorded on the
        // child's response above).
        if (id !== null && id !== undefined) {
          inFlight.set(id, { tool, args: toolArgs, approvalId: held.id });
        }
        child.stdin.write(`${rawLine}\n`);
        return;
      }
      if (verdict === "denied") {
        toHost(
          verdictResult(id, {
            decision: "denied",
            rule: ruleName,
            event_id: held?.id ?? null,
            message: `Tool call "${tool}" was denied by a human reviewer and did not reach the server.`,
          }),
        );
        return;
      }
      toHost(
        verdictResult(id, {
          decision: "pending_approval",
          rule: ruleName,
          approval_id: held?.id ?? null,
          message:
            "This call is held for human approval. Approved actions can be retried; this call will execute on retry within 10 minutes.",
        }),
      );
      return;
    }

    // allow / alert / log → forward and record the outcome on response.
    if (id !== null && id !== undefined) inFlight.set(id, { tool, args: toolArgs });
    child.stdin.write(`${rawLine}\n`);
  }
}

void main();

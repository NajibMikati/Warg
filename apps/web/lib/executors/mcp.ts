/**
 * ──────────────────────────────────────────────────────────────────────────
 *  MCP EXECUTOR — compensations as real tool calls through the MCP door
 * ──────────────────────────────────────────────────────────────────────────
 *
 * A reversibility rule can declare that its inverse runs as a tool call on a
 * registered MCP server: { server: <slug>, tool: <name>, argsTemplate }.
 * The executor resolves the args from the ORIGINAL event (literals or
 * "$.inputs.<key>" / "$.outcome.<key>" references) and runs the tool against
 * the upstream server using warg's stored (encrypted) auth.
 *
 * The compensation's policy check and its hash-chained record happen in
 * compensateEvent's existing path BEFORE/AFTER this executor runs, exactly
 * like the webhook and Stripe arms: rules decide if, executors decide how.
 */

import type {
  CompensationContext,
  CompensationExecutor,
  CompensationResult,
} from "@accountability/core";
import { getStore, type InverseTool } from "@/lib/store";
import { callUpstreamTool, buildArgsFromTemplate, truncateToolResult } from "@/lib/mcp";

export interface McpExecutorConfig {
  accountId: string;
  inverseTool: InverseTool;
}

export function buildMcpExecutor(config: McpExecutorConfig): CompensationExecutor {
  return {
    name: "mcp",
    // The executor is built per-rule (the rule carries the inverse tool), so
    // it accepts the compensating action it was assembled for.
    matches: () => true,

    async execute(ctx: CompensationContext): Promise<CompensationResult> {
      const { server: slug, tool, argsTemplate } = config.inverseTool;
      const server = await getStore().getMcpServer(config.accountId, slug);
      if (!server || !server.enabled) {
        return {
          executed: false,
          outcome: { reason: `MCP server "${slug}" is not registered or is disabled.` },
        };
      }

      // Args: the template against the original event, with the inverse
      // call's own inputs as a fallback when no template is declared.
      const args =
        argsTemplate && Object.keys(argsTemplate).length > 0
          ? buildArgsFromTemplate(argsTemplate, ctx.original)
          : ctx.compensation.inputs;

      const res = await callUpstreamTool(server, tool, {
        ...args,
        // Downstream idempotency: the server can dedupe on this key.
        _warg_idempotency_key: ctx.idempotency_key,
      });

      if (!res.ok) {
        return { executed: false, outcome: { mcp_server: slug, tool }, error: res.error };
      }
      if (res.isError) {
        return {
          executed: false,
          outcome: { mcp_server: slug, tool, result: truncateToolResult(res.result) },
          error: `MCP tool "${tool}" returned an error result.`,
        };
      }
      return {
        executed: true,
        outcome: { mcp_server: slug, tool, result: truncateToolResult(res.result) },
      };
    },
  };
}

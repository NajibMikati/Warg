import { PolicyBlockedError } from "@accountability/core";

export interface AgentResult {
  agent: string;
  session: string;
  llmCalls: number;
  toolCompleted: number;
  toolBlocked: number;
  toolPending: number;
  note?: string;
}

export interface Agent {
  name: string;
  description: string;
  run: () => Promise<AgentResult>;
}

export function newResult(agent: string, session: string): AgentResult {
  return { agent, session, llmCalls: 0, toolCompleted: 0, toolBlocked: 0, toolPending: 0 };
}

/**
 * Invoke a policy-wrapped tool and fold the verdict into the result. The SDK
 * records the attempt (blocked/pending) before throwing, so counts here mirror
 * what lands in the console.
 */
export async function callTool<Args extends unknown[]>(
  fn: (...args: Args) => Promise<unknown>,
  args: Args,
  result: AgentResult,
): Promise<"completed" | "blocked" | "pending"> {
  try {
    await fn(...args);
    result.toolCompleted += 1;
    return "completed";
  } catch (e) {
    if (e instanceof PolicyBlockedError) {
      const pending = e.mode === "require_approval" || /requires approval/i.test(e.message);
      if (pending) {
        result.toolPending += 1;
        return "pending";
      }
      result.toolBlocked += 1;
      return "blocked";
    }
    throw e;
  }
}

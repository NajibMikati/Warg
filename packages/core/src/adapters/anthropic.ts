/**
 * ANTHROPIC SDK ADAPTER (tool use).
 *
 * Anthropic's pattern: `client.messages.create(...)` returns a `content` array
 * that may contain `tool_use` blocks; your code runs the tools and returns
 * `tool_result` blocks. Mirrors the OpenAI adapter: patch `messages.create` to
 * capture the model's decision, and `tools(map)` to capture executions.
 */

import type { Recorder } from "../recorder.js";
import {
  type AgentAdapter,
  instrumentTool,
  safeRecord,
  toolCallInputs,
} from "./base.js";

interface AnthropicLike {
  messages?: {
    create: (...args: unknown[]) => Promise<unknown>;
  };
}

type ToolMap = Record<string, (...args: never[]) => unknown | Promise<unknown>>;

export interface AnthropicTracker<TClient> {
  client: TClient;
  tools<M extends ToolMap>(map: M): M;
  record: Recorder["record"];
}

function isAnthropicLike(target: unknown): target is AnthropicLike {
  const t = target as AnthropicLike | null;
  return (
    !!t &&
    typeof t === "object" &&
    !!t.messages &&
    typeof t.messages.create === "function"
  );
}

export const anthropicAdapter: AgentAdapter<
  AnthropicLike,
  AnthropicTracker<AnthropicLike>
> = {
  name: "anthropic",

  detect(target: unknown): boolean {
    return isAnthropicLike(target);
  },

  instrument(client: AnthropicLike, recorder: Recorder): AnthropicTracker<AnthropicLike> {
    const messages = client.messages!;
    const originalCreate = messages.create.bind(messages);

    messages.create = async (...args: unknown[]): Promise<unknown> => {
      const response = await originalCreate(...args);
      void recordMessage(recorder, args[0], response);
      return response;
    };

    return {
      client,
      tools<M extends ToolMap>(map: M): M {
        const wrapped = {} as M;
        for (const name of Object.keys(map) as Array<keyof M>) {
          const fn = map[name] as (...a: unknown[]) => unknown;
          wrapped[name] = instrumentTool(recorder, String(name), fn, {
            action_type: "tool_call",
            mapInputs: toolCallInputs,
            mapOutcome: (result: unknown) => ({ result }),
            metadata: { framework: "anthropic" },
          }) as unknown as M[keyof M];
        }
        return wrapped;
      },
      record: recorder.record.bind(recorder),
    };
  },
};

async function recordMessage(
  recorder: Recorder,
  request: unknown,
  response: unknown,
): Promise<void> {
  try {
    const req = (request ?? {}) as { model?: string };
    const res = (response ?? {}) as {
      content?: Array<
        | { type: "text"; text?: string }
        | { type: "tool_use"; name?: string; input?: unknown }
      >;
      stop_reason?: string;
    };

    const content = res.content ?? [];
    const text = content
      .filter((b): b is { type: "text"; text?: string } => b.type === "text")
      .map((b) => b.text ?? "")
      .join("\n");
    const toolUses = content
      .filter(
        (b): b is { type: "tool_use"; name?: string; input?: unknown } =>
          b.type === "tool_use",
      )
      .map((b) => ({ name: b.name ?? null, input: b.input ?? null }));

    await safeRecord(recorder, {
      action_type: "llm_completion",
      tool_name: null,
      inputs: { model: req.model ?? null },
      reasoning: text || null,
      outcome: { stop_reason: res.stop_reason ?? null, tool_uses: toolUses },
      status: "completed",
      metadata: { framework: "anthropic" },
    });
  } catch {
    // never throw
  }
}

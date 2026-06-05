/**
 * OPENAI SDK ADAPTER (tool / function calling) — the primary, most common case.
 *
 * The OpenAI SDK pattern: you call `client.chat.completions.create(...)`, the
 * model returns `tool_calls`, your code executes the matching tool functions,
 * and you feed results back. There are therefore TWO things worth capturing:
 *
 *   1. The model's DECISION  → an "llm_completion" event holding the assistant's
 *      content (reasoning) and the tool_calls it requested.
 *   2. The tool EXECUTION    → a "tool_call" event per tool your code runs.
 *
 * This adapter instruments both:
 *   • It monkey-patches `client.chat.completions.create` to record (1).
 *   • It exposes `tools(map)` to wrap your tool-executor functions for (2).
 *
 * Everything is fail-safe: a recording error never changes the SDK's behavior.
 */

import type { Recorder } from "../recorder.js";
import {
  type AgentAdapter,
  instrumentTool,
  safeRecord,
  toolCallInputs,
} from "./base.js";

/** Minimal structural type of the part of the OpenAI client we touch. */
interface OpenAILike {
  chat?: {
    completions?: {
      create: (...args: unknown[]) => Promise<unknown>;
    };
  };
}

type ToolMap = Record<
  string,
  (...args: never[]) => unknown | Promise<unknown>
>;

export interface OpenAITracker<TClient> {
  /** The same client, with completions create patched to record decisions. */
  client: TClient;
  /**
   * Wrap a map of tool-executor functions so each invocation is recorded as a
   * "tool_call" event. Returns a map with identical keys/signatures.
   */
  tools<M extends ToolMap>(map: M): M;
  /** Manual escape hatch. */
  record: Recorder["record"];
}

function isOpenAILike(target: unknown): target is OpenAILike {
  const t = target as OpenAILike | null;
  return (
    !!t &&
    typeof t === "object" &&
    !!t.chat &&
    !!t.chat.completions &&
    typeof t.chat.completions.create === "function"
  );
}

export const openaiAdapter: AgentAdapter<OpenAILike, OpenAITracker<OpenAILike>> = {
  name: "openai",

  detect(target: unknown): boolean {
    return isOpenAILike(target);
  },

  instrument(client: OpenAILike, recorder: Recorder): OpenAITracker<OpenAILike> {
    // (1) Patch chat.completions.create to capture the model's decisions.
    const completions = client.chat!.completions!;
    const originalCreate = completions.create.bind(completions);

    completions.create = async (...args: unknown[]): Promise<unknown> => {
      const response = await originalCreate(...args);
      // Record AFTER the call so we never block/alter it; fully fail-safe.
      void recordCompletion(recorder, args[0], response);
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
            metadata: { framework: "openai" },
          }) as unknown as M[keyof M];
        }
        return wrapped;
      },
      record: recorder.record.bind(recorder),
    };
  },
};

/** Extract reasoning + requested tool_calls from a chat completion response. */
async function recordCompletion(
  recorder: Recorder,
  request: unknown,
  response: unknown,
): Promise<void> {
  try {
    const req = (request ?? {}) as { model?: string };
    const choice = (response as {
      choices?: Array<{
        message?: {
          content?: string | null;
          tool_calls?: Array<{ function?: { name?: string; arguments?: string } }>;
        };
        finish_reason?: string;
      }>;
    })?.choices?.[0];

    const message = choice?.message;
    const toolCalls = (message?.tool_calls ?? []).map((tc) => ({
      name: tc.function?.name ?? null,
      arguments: safeParseJson(tc.function?.arguments),
    }));

    await safeRecord(recorder, {
      action_type: "llm_completion",
      tool_name: null,
      inputs: { model: req.model ?? null },
      reasoning: message?.content ?? null,
      outcome: {
        finish_reason: choice?.finish_reason ?? null,
        tool_calls: toolCalls,
      },
      status: "completed",
      metadata: { framework: "openai" },
    });
  } catch {
    // never throw
  }
}

function safeParseJson(value: string | undefined): unknown {
  if (typeof value !== "string") return value ?? null;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

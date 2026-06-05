/**
 * LANGCHAIN / LANGGRAPH ADAPTER (callbacks / hooks).
 *
 * LangChain doesn't ask you to wrap functions; instead it emits lifecycle
 * CALLBACKS (handleToolStart/handleToolEnd/handleToolError, handleLLMStart/End,
 * handleChainStart/End). The idiomatic integration is therefore a CallbackHandler
 * that you attach via `{ callbacks: [...] }` on `invoke()` (or globally). The same
 * handler shape works for LangGraph, which reuses LangChain callbacks.
 *
 * This adapter produces such a handler. It correlates start/end events by the
 * `runId` LangChain provides, so each tool run becomes ONE canonical event with
 * inputs (from start) and outcome (from end/error).
 *
 * `instrument()` returns `{ handler, callbacks, record }`. Pass `callbacks` to
 * your runnable: `await chain.invoke(input, { callbacks })`.
 */

import type { Recorder } from "../recorder.js";
import { type AgentAdapter, errorToString, safeRecord } from "./base.js";

/** The subset of the LangChain BaseCallbackHandler interface we implement. */
export interface LangChainCallbackHandler {
  name: string;
  handleToolStart?(
    tool: { name?: string } | unknown,
    input: string,
    runId: string,
    parentRunId?: string,
    tags?: string[],
    metadata?: Record<string, unknown>,
    runName?: string,
  ): void | Promise<void>;
  handleToolEnd?(output: unknown, runId: string): void | Promise<void>;
  handleToolError?(err: unknown, runId: string): void | Promise<void>;
  handleLLMEnd?(output: unknown, runId: string): void | Promise<void>;
}

export interface LangChainTracker {
  handler: LangChainCallbackHandler;
  /** Pass this to `runnable.invoke(input, { callbacks })`. */
  callbacks: LangChainCallbackHandler[];
  record: Recorder["record"];
}

function isLangChainRunnable(target: unknown): boolean {
  const t = target as Record<string, unknown> | null;
  return (
    !!t &&
    typeof t === "object" &&
    typeof (t as { invoke?: unknown }).invoke === "function" &&
    // LangChain runnables/serializables expose these markers.
    ("lc_namespace" in t || "lc_serializable" in t || "lc_kwargs" in t)
  );
}

export const langchainAdapter: AgentAdapter<unknown, LangChainTracker> = {
  name: "langchain",

  detect(target: unknown): boolean {
    return isLangChainRunnable(target);
  },

  instrument(_target: unknown, recorder: Recorder): LangChainTracker {
    // Correlate start → end by runId. We stash the tool name + parsed input at
    // start and emit the event on end/error.
    const pending = new Map<
      string,
      { tool: string; input: unknown; runName?: string }
    >();

    const handler: LangChainCallbackHandler = {
      name: "accountability",

      handleToolStart(tool, input, runId, _parentRunId, _tags, _metadata, runName) {
        const name =
          (tool as { name?: string })?.name ?? runName ?? "tool";
        pending.set(runId, { tool: name, input: parseMaybeJson(input), runName });
      },

      async handleToolEnd(output, runId) {
        const started = pending.get(runId);
        pending.delete(runId);
        await safeRecord(recorder, {
          action_type: "tool_call",
          tool_name: started?.tool ?? "tool",
          inputs: wrap("input", started?.input),
          reasoning: null,
          outcome: wrap("output", parseMaybeJson(output)),
          status: "completed",
          metadata: { framework: "langchain", run_id: runId },
        });
      },

      async handleToolError(err, runId) {
        const started = pending.get(runId);
        pending.delete(runId);
        await safeRecord(recorder, {
          action_type: "tool_call",
          tool_name: started?.tool ?? "tool",
          inputs: wrap("input", started?.input),
          reasoning: null,
          outcome: { error: errorToString(err) },
          status: "failed",
          metadata: { framework: "langchain", run_id: runId },
        });
      },

      async handleLLMEnd(output, runId) {
        const text = extractLLMText(output);
        await safeRecord(recorder, {
          action_type: "llm_completion",
          tool_name: null,
          inputs: {},
          reasoning: text,
          outcome: {},
          status: "completed",
          metadata: { framework: "langchain", run_id: runId },
        });
      },
    };

    return {
      handler,
      callbacks: [handler],
      record: recorder.record.bind(recorder),
    };
  },
};

function wrap(key: string, value: unknown): Record<string, unknown> {
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return { [key]: value ?? null };
}

function parseMaybeJson(value: unknown): unknown {
  if (typeof value !== "string") return value ?? null;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

function extractLLMText(output: unknown): string | null {
  try {
    const generations = (output as {
      generations?: Array<Array<{ text?: string }>>;
    })?.generations;
    const text = generations?.[0]?.[0]?.text;
    return text ?? null;
  } catch {
    return null;
  }
}

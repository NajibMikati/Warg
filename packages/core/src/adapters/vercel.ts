/**
 * VERCEL AI SDK ADAPTER.
 *
 * The Vercel AI SDK (`ai` package) defines tools as objects with an `execute`
 * method: `tool({ description, parameters, execute })`, passed as a `tools` map
 * to `generateText` / `streamText`. The cleanest interception point is wrapping
 * each tool's `execute`. This adapter takes the `tools` map and returns an
 * equivalent map whose `execute` functions record canonical events.
 */

import type { Recorder } from "../recorder.js";
import { type AgentAdapter, instrumentTool } from "./base.js";

interface VercelTool {
  description?: string;
  parameters?: unknown;
  execute?: (...args: unknown[]) => unknown | Promise<unknown>;
  [key: string]: unknown;
}

type VercelToolMap = Record<string, VercelTool>;

function isVercelToolMap(target: unknown): target is VercelToolMap {
  if (!target || typeof target !== "object" || Array.isArray(target)) return false;
  const values = Object.values(target as Record<string, unknown>);
  return (
    values.length > 0 &&
    values.every(
      (v) =>
        !!v &&
        typeof v === "object" &&
        "parameters" in (v as object) &&
        typeof (v as VercelTool).execute === "function",
    )
  );
}

export const vercelAdapter: AgentAdapter<VercelToolMap, VercelToolMap> = {
  name: "vercel",

  detect(target: unknown): boolean {
    return isVercelToolMap(target);
  },

  instrument(tools: VercelToolMap, recorder: Recorder): VercelToolMap {
    const wrapped: VercelToolMap = {};
    for (const name of Object.keys(tools)) {
      const def = tools[name]!;
      const exec = def.execute;
      if (typeof exec !== "function") {
        wrapped[name] = def;
        continue;
      }
      wrapped[name] = {
        ...def,
        // Vercel calls execute(args, { toolCallId, messages }).
        execute: instrumentTool(recorder, name, exec, {
          action_type: "tool_call",
          mapInputs: (args: unknown) => ({ arguments: args }),
          mapOutcome: (result: unknown) => ({ result }),
          metadata: { framework: "vercel" },
        }),
      };
    }
    return wrapped;
  },
};

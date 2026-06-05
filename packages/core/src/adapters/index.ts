/**
 * Adapter registry. `track()` tries each adapter's `detect()` in order and uses
 * the first match; the generic adapter is LAST because it accepts anything.
 *
 * To add a framework: implement an `AgentAdapter` in its own file and add it to
 * `builtinAdapters` ABOVE `genericAdapter`. Nothing else changes.
 */

import type { AgentAdapter } from "./base.js";
import { openaiAdapter } from "./openai.js";
import { anthropicAdapter } from "./anthropic.js";
import { langchainAdapter } from "./langchain.js";
import { vercelAdapter } from "./vercel.js";
import { genericAdapter } from "./generic.js";

export * from "./base.js";
export * from "./generic.js";
export { openaiAdapter, type OpenAITracker } from "./openai.js";
export { anthropicAdapter, type AnthropicTracker } from "./anthropic.js";
export {
  langchainAdapter,
  type LangChainTracker,
  type LangChainCallbackHandler,
} from "./langchain.js";
export { vercelAdapter } from "./vercel.js";

/** Detection order matters: specific frameworks first, generic last. */
export const builtinAdapters: AgentAdapter<any, any>[] = [
  openaiAdapter,
  anthropicAdapter,
  langchainAdapter,
  vercelAdapter,
  genericAdapter,
];

/**
 * Resolve which adapter handles `target`. Honors an explicit `framework` name,
 * otherwise auto-detects. Always succeeds (falls back to generic).
 */
export function resolveAdapter(
  target: unknown,
  framework?: string,
  adapters: AgentAdapter<any, any>[] = builtinAdapters,
): AgentAdapter<any, any> {
  if (framework) {
    const named = adapters.find((a) => a.name === framework);
    if (named) return named;
  }
  for (const adapter of adapters) {
    try {
      if (adapter.detect(target)) return adapter;
    } catch {
      // a misbehaving detect() must never break resolution
    }
  }
  return genericAdapter;
}

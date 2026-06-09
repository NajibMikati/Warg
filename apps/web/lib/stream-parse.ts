/**
 * ──────────────────────────────────────────────────────────────────────────
 *  SSE STREAM PARSING — evidence parity for streamed gateway exchanges
 * ──────────────────────────────────────────────────────────────────────────
 *
 * Streamed responses used to record only {provider, http_status, streamed}.
 * This module parses the DRAINED tee branch of a streamed provider response
 * (never the branch the caller receives) so streamed exchanges record the
 * same evidence as non-streamed ones: response id, usage, finish/stop reason,
 * and any tool calls the model emitted.
 *
 * Pure and dependency-free so it is trivially unit-testable. It must NEVER
 * throw: malformed SSE yields { ok: false } and the gateway falls back to the
 * minimal outcome with metadata.stream_parse = "failed".
 *
 * Formats handled:
 *   • OpenAI chat completions stream: `data: {...}` chunks ending in
 *     `data: [DONE]`. Tool calls arrive as choices[].delta.tool_calls
 *     fragments (id + function.name on the first fragment, function.arguments
 *     accumulated across chunks, keyed by the fragment's `index`). Usage
 *     arrives on the final chunk when stream_options.include_usage is set.
 *   • Anthropic messages stream: named events. message_start carries the
 *     message id and base usage; tool_use blocks open with
 *     content_block_start, accumulate input_json_delta fragments, and close
 *     with content_block_stop; message_delta carries stop_reason and the
 *     output token usage.
 */

export type StreamProvider = "openai" | "anthropic";

/** A tool call the model emitted in its response (stream or not). */
export interface EmittedToolCall {
  id: string | null;
  name: string;
  /** Parsed arguments object when the JSON is valid, else the raw (truncated) string. */
  arguments: Record<string, unknown> | string;
}

export interface ParsedStream {
  /** False when the transcript could not be parsed; callers fall back. */
  ok: boolean;
  response_id: string | null;
  usage: Record<string, unknown> | null;
  /** OpenAI finish_reason / Anthropic stop_reason. */
  finish_reason: string | null;
  tool_calls: EmittedToolCall[];
}

const FAILED: ParsedStream = {
  ok: false,
  response_id: null,
  usage: null,
  finish_reason: null,
  tool_calls: [],
};

/** Cap on a single tool call's raw `arguments` payload in recorded evidence. */
export const MAX_TOOL_ARGS_CHARS = 4000;

/* ── Public API ─────────────────────────────────────────────────────────── */

/** Parse a complete SSE transcript drained from the tee branch. Never throws. */
export function parseSseTranscript(
  transcript: string,
  provider: StreamProvider,
): ParsedStream {
  try {
    return provider === "openai" ? parseOpenAi(transcript) : parseAnthropic(transcript);
  } catch {
    return { ...FAILED };
  }
}

/**
 * Extract emitted tool calls + finish/stop reason from a parsed NON-streamed
 * response body, so both modes produce identical evidence. Never throws.
 */
export function extractResponseToolCalls(
  body: unknown,
  provider: StreamProvider,
): { tool_calls: EmittedToolCall[]; finish_reason: string | null } {
  try {
    if (!body || typeof body !== "object") return { tool_calls: [], finish_reason: null };
    const b = body as Record<string, unknown>;
    if (provider === "openai") {
      const out: EmittedToolCall[] = [];
      let finish: string | null = null;
      const choices = Array.isArray(b.choices) ? (b.choices as Record<string, unknown>[]) : [];
      for (const choice of choices) {
        if (typeof choice?.finish_reason === "string" && !finish) {
          finish = choice.finish_reason;
        }
        const msg = choice?.message as Record<string, unknown> | undefined;
        const tcs = Array.isArray(msg?.tool_calls) ? (msg.tool_calls as Record<string, unknown>[]) : [];
        for (const tc of tcs) {
          const fn = tc?.function as { name?: unknown; arguments?: unknown } | undefined;
          if (typeof fn?.name === "string") {
            out.push({
              id: typeof tc.id === "string" ? tc.id : null,
              name: fn.name,
              arguments: finalizeArgs(
                typeof fn.arguments === "string" ? fn.arguments : JSON.stringify(fn.arguments ?? {}),
              ),
            });
          }
        }
      }
      return { tool_calls: out, finish_reason: finish };
    }
    // Anthropic: tool_use blocks in content[].
    const out: EmittedToolCall[] = [];
    const content = Array.isArray(b.content) ? (b.content as Record<string, unknown>[]) : [];
    for (const block of content) {
      if (block?.type === "tool_use" && typeof block?.name === "string") {
        out.push({
          id: typeof block.id === "string" ? block.id : null,
          name: block.name,
          arguments: finalizeArgs(JSON.stringify(block.input ?? {})),
        });
      }
    }
    const finish = typeof b.stop_reason === "string" ? b.stop_reason : null;
    return { tool_calls: out, finish_reason: finish };
  } catch {
    return { tool_calls: [], finish_reason: null };
  }
}

/* ── SSE event splitting ────────────────────────────────────────────────── */

interface SseEvent {
  event: string | null;
  data: string;
}

/** Split a raw SSE transcript into events (blank-line delimited blocks). */
function splitSse(transcript: string): SseEvent[] {
  const events: SseEvent[] = [];
  // Normalize CRLF, then split on the blank line between events.
  const blocks = transcript.replace(/\r\n/g, "\n").split("\n\n");
  for (const block of blocks) {
    let event: string | null = null;
    const dataLines: string[] = [];
    for (const line of block.split("\n")) {
      if (line.startsWith("event:")) event = line.slice(6).trim();
      else if (line.startsWith("data:")) dataLines.push(line.slice(5).trimStart());
    }
    if (dataLines.length > 0) events.push({ event, data: dataLines.join("\n") });
  }
  return events;
}

/* ── OpenAI chat completions stream ─────────────────────────────────────── */

function parseOpenAi(transcript: string): ParsedStream {
  let responseId: string | null = null;
  let usage: Record<string, unknown> | null = null;
  let finish: string | null = null;
  let validChunks = 0;
  // Tool call fragments accumulate per (choice index, tool_call index).
  const frags = new Map<string, { id: string | null; name: string | null; args: string }>();
  const order: string[] = [];

  for (const ev of splitSse(transcript)) {
    if (ev.data === "[DONE]") continue;
    let chunk: Record<string, unknown>;
    try {
      chunk = JSON.parse(ev.data) as Record<string, unknown>;
    } catch {
      continue; // skip unparseable chunks; overall validity decided at the end
    }
    if (!chunk || typeof chunk !== "object") continue;
    validChunks += 1;

    if (!responseId && typeof chunk.id === "string") responseId = chunk.id;
    // Usage arrives on the final chunk when stream_options.include_usage is set.
    if (chunk.usage && typeof chunk.usage === "object") {
      usage = chunk.usage as Record<string, unknown>;
    }

    const choices = Array.isArray(chunk.choices) ? (chunk.choices as Record<string, unknown>[]) : [];
    for (const choice of choices) {
      if (typeof choice?.finish_reason === "string" && choice.finish_reason) {
        finish = choice.finish_reason;
      }
      const delta = choice?.delta as Record<string, unknown> | undefined;
      const tcs = Array.isArray(delta?.tool_calls) ? (delta.tool_calls as Record<string, unknown>[]) : [];
      for (const tc of tcs) {
        const choiceIdx = typeof choice.index === "number" ? choice.index : 0;
        const tcIdx = typeof tc.index === "number" ? tc.index : 0;
        const key = `${choiceIdx}:${tcIdx}`;
        let frag = frags.get(key);
        if (!frag) {
          frag = { id: null, name: null, args: "" };
          frags.set(key, frag);
          order.push(key);
        }
        if (typeof tc.id === "string" && tc.id) frag.id = tc.id;
        const fn = tc.function as { name?: unknown; arguments?: unknown } | undefined;
        if (typeof fn?.name === "string" && fn.name) frag.name = fn.name;
        if (typeof fn?.arguments === "string") frag.args += fn.arguments;
      }
    }
  }

  if (validChunks === 0) return { ...FAILED };

  const toolCalls: EmittedToolCall[] = [];
  for (const key of order) {
    const f = frags.get(key)!;
    if (!f.name) continue; // a fragment set without a name is not a usable call
    toolCalls.push({ id: f.id, name: f.name, arguments: finalizeArgs(f.args) });
  }
  return { ok: true, response_id: responseId, usage, finish_reason: finish, tool_calls: toolCalls };
}

/* ── Anthropic messages stream ──────────────────────────────────────────── */

function parseAnthropic(transcript: string): ParsedStream {
  let responseId: string | null = null;
  let usage: Record<string, unknown> | null = null;
  let stopReason: string | null = null;
  let validChunks = 0;
  // Open tool_use blocks accumulate input_json_delta fragments per block index.
  const blocks = new Map<number, { id: string | null; name: string; json: string }>();
  const order: number[] = [];

  for (const ev of splitSse(transcript)) {
    let data: Record<string, unknown>;
    try {
      data = JSON.parse(ev.data) as Record<string, unknown>;
    } catch {
      continue;
    }
    if (!data || typeof data !== "object") continue;
    const type = typeof data.type === "string" ? data.type : ev.event;
    if (!type) continue;
    validChunks += 1;

    if (type === "message_start") {
      const msg = data.message as Record<string, unknown> | undefined;
      if (typeof msg?.id === "string") responseId = msg.id;
      if (msg?.usage && typeof msg.usage === "object") {
        usage = { ...(msg.usage as Record<string, unknown>) };
      }
    } else if (type === "content_block_start") {
      const block = data.content_block as Record<string, unknown> | undefined;
      const idx = typeof data.index === "number" ? data.index : -1;
      if (block?.type === "tool_use" && typeof block?.name === "string" && idx >= 0) {
        blocks.set(idx, {
          id: typeof block.id === "string" ? block.id : null,
          name: block.name,
          json: "",
        });
        order.push(idx);
      }
    } else if (type === "content_block_delta") {
      const delta = data.delta as Record<string, unknown> | undefined;
      const idx = typeof data.index === "number" ? data.index : -1;
      const block = blocks.get(idx);
      if (block && delta?.type === "input_json_delta" && typeof delta.partial_json === "string") {
        block.json += delta.partial_json;
      }
    } else if (type === "message_delta") {
      const delta = data.delta as Record<string, unknown> | undefined;
      if (typeof delta?.stop_reason === "string") stopReason = delta.stop_reason;
      // message_delta carries cumulative output tokens; merge onto base usage.
      if (data.usage && typeof data.usage === "object") {
        usage = { ...(usage ?? {}), ...(data.usage as Record<string, unknown>) };
      }
    }
  }

  if (validChunks === 0) return { ...FAILED };

  const toolCalls: EmittedToolCall[] = order.map((idx) => {
    const b = blocks.get(idx)!;
    return { id: b.id, name: b.name, arguments: finalizeArgs(b.json) };
  });
  return {
    ok: true,
    response_id: responseId,
    usage,
    finish_reason: stopReason,
    tool_calls: toolCalls,
  };
}

/* ── helpers ────────────────────────────────────────────────────────────── */

/**
 * Truncate the raw arguments payload, then parse to an object when valid.
 * An over-limit or invalid payload stays a (truncated) string so the
 * evidence is still honest about what the model emitted.
 */
function finalizeArgs(raw: string): Record<string, unknown> | string {
  const capped = raw.length > MAX_TOOL_ARGS_CHARS ? raw.slice(0, MAX_TOOL_ARGS_CHARS) : raw;
  if (capped !== raw) return capped;
  if (capped.trim() === "") return {};
  try {
    const parsed = JSON.parse(capped);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : capped;
  } catch {
    return capped;
  }
}

/**
 * Fixture SSE transcripts for both providers, per the Phase 0.5 contract:
 * a plain completion, a single tool call split across many argument deltas,
 * parallel tool calls, usage in the final chunk, and a corrupted transcript
 * that must fall back without throwing.
 */

import { describe, it, expect } from "vitest";
import {
  parseSseTranscript,
  extractResponseToolCalls,
  MAX_TOOL_ARGS_CHARS,
} from "../lib/stream-parse";

const sse = (...datas: string[]) => datas.map((d) => `data: ${d}`).join("\n\n") + "\n\n";

/* ── OpenAI ─────────────────────────────────────────────────────────────── */

describe("parseSseTranscript / openai", () => {
  it("parses a plain completion (id + finish_reason, no tool calls)", () => {
    const t = sse(
      JSON.stringify({
        id: "chatcmpl-abc",
        choices: [{ index: 0, delta: { role: "assistant", content: "Hel" }, finish_reason: null }],
      }),
      JSON.stringify({
        id: "chatcmpl-abc",
        choices: [{ index: 0, delta: { content: "lo" }, finish_reason: null }],
      }),
      JSON.stringify({
        id: "chatcmpl-abc",
        choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
      }),
      "[DONE]",
    );
    const r = parseSseTranscript(t, "openai");
    expect(r.ok).toBe(true);
    expect(r.response_id).toBe("chatcmpl-abc");
    expect(r.finish_reason).toBe("stop");
    expect(r.tool_calls).toEqual([]);
    expect(r.usage).toBeNull();
  });

  it("assembles a single tool call split across many argument deltas", () => {
    const t = sse(
      JSON.stringify({
        id: "chatcmpl-tc1",
        choices: [
          {
            index: 0,
            delta: {
              tool_calls: [
                { index: 0, id: "call_1", function: { name: "issue_refund", arguments: "" } },
              ],
            },
            finish_reason: null,
          },
        ],
      }),
      JSON.stringify({
        choices: [
          { index: 0, delta: { tool_calls: [{ index: 0, function: { arguments: '{"amou' } }] } },
        ],
      }),
      JSON.stringify({
        choices: [
          { index: 0, delta: { tool_calls: [{ index: 0, function: { arguments: 'nt_usd": 4' } }] } },
        ],
      }),
      JSON.stringify({
        choices: [
          { index: 0, delta: { tool_calls: [{ index: 0, function: { arguments: "2}" } }] } },
        ],
      }),
      JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: "tool_calls" }] }),
      "[DONE]",
    );
    const r = parseSseTranscript(t, "openai");
    expect(r.ok).toBe(true);
    expect(r.finish_reason).toBe("tool_calls");
    expect(r.tool_calls).toEqual([
      { id: "call_1", name: "issue_refund", arguments: { amount_usd: 42 } },
    ]);
  });

  it("assembles parallel tool calls by fragment index", () => {
    const t = sse(
      JSON.stringify({
        id: "chatcmpl-tc2",
        choices: [
          {
            index: 0,
            delta: {
              tool_calls: [
                { index: 0, id: "call_a", function: { name: "lookup", arguments: "" } },
                { index: 1, id: "call_b", function: { name: "charge", arguments: "" } },
              ],
            },
          },
        ],
      }),
      JSON.stringify({
        choices: [
          {
            index: 0,
            delta: {
              tool_calls: [
                { index: 0, function: { arguments: '{"order":"o_1"}' } },
                { index: 1, function: { arguments: '{"amount_usd":12}' } },
              ],
            },
          },
        ],
      }),
      JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: "tool_calls" }] }),
      "[DONE]",
    );
    const r = parseSseTranscript(t, "openai");
    expect(r.tool_calls).toEqual([
      { id: "call_a", name: "lookup", arguments: { order: "o_1" } },
      { id: "call_b", name: "charge", arguments: { amount_usd: 12 } },
    ]);
  });

  it("captures usage from the final chunk (stream_options include_usage)", () => {
    const usage = { prompt_tokens: 11, completion_tokens: 7, total_tokens: 18 };
    const t = sse(
      JSON.stringify({
        id: "chatcmpl-u",
        choices: [{ index: 0, delta: { content: "hi" }, finish_reason: null }],
      }),
      JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] }),
      JSON.stringify({ id: "chatcmpl-u", choices: [], usage }),
      "[DONE]",
    );
    const r = parseSseTranscript(t, "openai");
    expect(r.ok).toBe(true);
    expect(r.usage).toEqual(usage);
  });

  it("truncates oversized accumulated arguments to the cap", () => {
    const big = '{"text":"' + "x".repeat(MAX_TOOL_ARGS_CHARS * 2) + '"}';
    const t = sse(
      JSON.stringify({
        id: "chatcmpl-big",
        choices: [
          {
            index: 0,
            delta: {
              tool_calls: [{ index: 0, id: "call_big", function: { name: "send_email", arguments: big } }],
            },
          },
        ],
      }),
      "[DONE]",
    );
    const r = parseSseTranscript(t, "openai");
    const args = r.tool_calls[0]!.arguments;
    expect(typeof args).toBe("string");
    expect((args as string).length).toBe(MAX_TOOL_ARGS_CHARS);
  });
});

/* ── Anthropic ──────────────────────────────────────────────────────────── */

const anthropicEvent = (event: string, data: unknown) =>
  `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

describe("parseSseTranscript / anthropic", () => {
  it("parses a plain completion (id, stop_reason, merged usage)", () => {
    const t =
      anthropicEvent("message_start", {
        type: "message_start",
        message: { id: "msg_01", usage: { input_tokens: 25, output_tokens: 1 } },
      }) +
      anthropicEvent("content_block_start", {
        type: "content_block_start",
        index: 0,
        content_block: { type: "text", text: "" },
      }) +
      anthropicEvent("content_block_delta", {
        type: "content_block_delta",
        index: 0,
        delta: { type: "text_delta", text: "Hello" },
      }) +
      anthropicEvent("content_block_stop", { type: "content_block_stop", index: 0 }) +
      anthropicEvent("message_delta", {
        type: "message_delta",
        delta: { stop_reason: "end_turn" },
        usage: { output_tokens: 9 },
      }) +
      anthropicEvent("message_stop", { type: "message_stop" });
    const r = parseSseTranscript(t, "anthropic");
    expect(r.ok).toBe(true);
    expect(r.response_id).toBe("msg_01");
    expect(r.finish_reason).toBe("end_turn");
    expect(r.usage).toEqual({ input_tokens: 25, output_tokens: 9 });
    expect(r.tool_calls).toEqual([]);
  });

  it("assembles a tool_use block from input_json_delta fragments", () => {
    const t =
      anthropicEvent("message_start", {
        type: "message_start",
        message: { id: "msg_02", usage: { input_tokens: 40, output_tokens: 2 } },
      }) +
      anthropicEvent("content_block_start", {
        type: "content_block_start",
        index: 0,
        content_block: { type: "tool_use", id: "toolu_1", name: "issue_refund", input: {} },
      }) +
      anthropicEvent("content_block_delta", {
        type: "content_block_delta",
        index: 0,
        delta: { type: "input_json_delta", partial_json: '{"amount' },
      }) +
      anthropicEvent("content_block_delta", {
        type: "content_block_delta",
        index: 0,
        delta: { type: "input_json_delta", partial_json: '_usd": 19.5}' },
      }) +
      anthropicEvent("content_block_stop", { type: "content_block_stop", index: 0 }) +
      anthropicEvent("message_delta", {
        type: "message_delta",
        delta: { stop_reason: "tool_use" },
        usage: { output_tokens: 31 },
      });
    const r = parseSseTranscript(t, "anthropic");
    expect(r.ok).toBe(true);
    expect(r.finish_reason).toBe("tool_use");
    expect(r.usage).toEqual({ input_tokens: 40, output_tokens: 31 });
    expect(r.tool_calls).toEqual([
      { id: "toolu_1", name: "issue_refund", arguments: { amount_usd: 19.5 } },
    ]);
  });
});

/* ── Corrupted transcripts ──────────────────────────────────────────────── */

describe("parseSseTranscript / corrupted input", () => {
  it("records the fallback shape (ok: false) without throwing — openai", () => {
    const r = parseSseTranscript("data: {not json at all\n\ndata: %%%%\n\n", "openai");
    expect(r).toEqual({
      ok: false,
      response_id: null,
      usage: null,
      finish_reason: null,
      tool_calls: [],
    });
  });

  it("records the fallback shape (ok: false) without throwing — anthropic", () => {
    const r = parseSseTranscript("garbage\u0000bytes without any SSE framing", "anthropic");
    expect(r.ok).toBe(false);
  });

  it("handles an empty transcript", () => {
    expect(parseSseTranscript("", "openai").ok).toBe(false);
    expect(parseSseTranscript("", "anthropic").ok).toBe(false);
  });
});

/* ── Non-streamed parity ────────────────────────────────────────────────── */

describe("extractResponseToolCalls", () => {
  it("extracts openai message.tool_calls and finish_reason", () => {
    const body = {
      id: "chatcmpl-x",
      choices: [
        {
          index: 0,
          finish_reason: "tool_calls",
          message: {
            role: "assistant",
            tool_calls: [
              { id: "call_9", type: "function", function: { name: "charge", arguments: '{"amount_usd":5}' } },
            ],
          },
        },
      ],
    };
    const r = extractResponseToolCalls(body, "openai");
    expect(r.finish_reason).toBe("tool_calls");
    expect(r.tool_calls).toEqual([{ id: "call_9", name: "charge", arguments: { amount_usd: 5 } }]);
  });

  it("extracts anthropic tool_use blocks and stop_reason", () => {
    const body = {
      id: "msg_x",
      stop_reason: "tool_use",
      content: [
        { type: "text", text: "Refunding." },
        { type: "tool_use", id: "toolu_9", name: "issue_refund", input: { amount_usd: 8 } },
      ],
    };
    const r = extractResponseToolCalls(body, "anthropic");
    expect(r.finish_reason).toBe("tool_use");
    expect(r.tool_calls).toEqual([
      { id: "toolu_9", name: "issue_refund", arguments: { amount_usd: 8 } },
    ]);
  });

  it("never throws on junk", () => {
    expect(extractResponseToolCalls(null, "openai")).toEqual({ tool_calls: [], finish_reason: null });
    expect(extractResponseToolCalls("nope", "anthropic")).toEqual({ tool_calls: [], finish_reason: null });
  });
});

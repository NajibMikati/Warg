/**
 * ──────────────────────────────────────────────────────────────────────────
 *  UNIVERSAL EVENT SCHEMA
 * ──────────────────────────────────────────────────────────────────────────
 *
 * This file defines the ONE canonical, framework-neutral event type that every
 * integration maps into. It is the contract that everything else in the system
 * depends on: adapters produce it, the transport ships it, the API validates
 * and stores it, the integrity module hashes it, and the console renders it.
 *
 * Design rules for this schema:
 *
 *   1. LANGUAGE-NEUTRAL. The shape is expressible in any language (no functions,
 *      no class instances). A Python SDK can emit byte-identical JSON. This is
 *      why every field is a primitive, a string enum, or plain JSON.
 *
 *   2. STABLE & ADDITIVE. Adding a new framework must never require changing the
 *      canonical fields. Per-integration specifics go in `metadata` (free-form
 *      JSON), never as new top-level columns.
 *
 *   3. SELF-DESCRIBING EVIDENCE. Each event answers the accountability questions:
 *        - WHAT did the agent do?        → action_type, tool_name, inputs
 *        - WHY did it do it?             → reasoning
 *        - UNDER WHOSE AUTHORITY?        → authority (the principal it acts for)
 *        - WHAT HAPPENED?               → outcome, status
 *        - IS IT UNTAMPERED?            → prev_hash, hash (see integrity.ts)
 *
 *   4. HASHABLE. The fields that participate in the tamper-evident chain are
 *      everything EXCEPT `hash` itself. `prev_hash` IS included so reordering or
 *      splicing the chain is detectable. See `HASHABLE_EVENT_KEYS` below.
 */

import { z } from "zod";

/**
 * JSON value type. Inputs / outcome / metadata are free-form but must be
 * serializable. We validate that they are JSON-compatible (no functions,
 * no undefined, no symbols) so the canonical serialization is deterministic
 * across languages and runtimes.
 */
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

/**
 * A JSON object (the top level of `inputs`, `outcome`, `metadata`).
 *
 * We validate "is an object" but type the values as `unknown` for ergonomics:
 * adapters across many frameworks produce `Record<string, unknown>`, and forcing
 * the strict recursive `JsonValue` type at every call site adds friction without
 * adding safety. JSON-SERIALIZABILITY (the real requirement, since we hash the
 * canonical JSON) is instead guaranteed at record time by `toJsonObject()`, which
 * round-trips through JSON and drops anything non-serializable.
 */
const jsonObjectSchema = z.record(z.unknown());

/**
 * Coerce an arbitrary object into a guaranteed-JSON-serializable object by
 * round-tripping through JSON (drops functions, undefined, symbols). This is the
 * boundary that makes canonical hashing safe and cross-language reproducible.
 */
export function toJsonObject(value: unknown): Record<string, unknown> {
  try {
    const parsed = JSON.parse(JSON.stringify(value ?? {}));
    return parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

/**
 * The status of an action.
 *   - "completed": the action ran and succeeded.
 *   - "failed":    the action ran and errored (still valuable evidence).
 *   - "pending":   the action is in-flight, OR held awaiting approval (policy
 *                  mode "require_approval" — stubbed in v0).
 *   - "blocked":   a policy BLOCKED the action; the tool never ran. The event is
 *                  still hash-chained evidence that the block happened.
 *
 * NOTE: adding "blocked" is an additive, backward-compatible change. Existing
 * events are unaffected (their hashes cover their own status value). New
 * frameworks/states must extend metadata or this enum — never reshape the event.
 */
export const EventStatus = z.enum([
  "completed",
  "failed",
  "pending",
  "blocked",
]);
export type EventStatus = z.infer<typeof EventStatus>;

/**
 * The canonical event. THIS IS THE CONTRACT.
 *
 * `hash` and `prev_hash` are optional at construction time (the recorder fills
 * them in via the integrity module) but required once an event is "sealed" and
 * sent to the API — see `SealedEventSchema`.
 */
export const EventSchema = z.object({
  /** Globally unique event id (uuid v4). */
  id: z.string().min(1),

  /** ISO-8601 UTC timestamp of when the action was recorded. */
  timestamp: z.string().datetime({ offset: true }),

  /** Stable identifier of the agent (a deployment / persona), not a single run. */
  agent_id: z.string().min(1),

  /** Identifier for one continuous run / conversation. Hash chains are per-session. */
  session_id: z.string().min(1),

  /**
   * Coarse classification of the action, framework-neutral.
   * e.g. "tool_call", "llm_completion", "http_request", "db_write".
   */
  action_type: z.string().min(1),

  /** Specific tool / function invoked, if any. e.g. "send_email", "issue_refund". */
  tool_name: z.string().nullable().default(null),

  /** The arguments the agent passed to the action. */
  inputs: jsonObjectSchema.default({}),

  /** The agent's stated reasoning for taking the action, if captured. */
  reasoning: z.string().nullable().default(null),

  /**
   * The principal the agent acted on behalf of — a user, org, service account,
   * or role. This is the "authority" under which the action was taken and is
   * central to accountability.
   */
  authority: z.string().min(1),

  /** The result of the action (return value, response, error payload, etc.). */
  outcome: jsonObjectSchema.default({}),

  /** Terminal status of the action. */
  status: EventStatus,

  /** Free-form, per-integration metadata. NEVER promote these to top-level. */
  metadata: jsonObjectSchema.default({}),

  /**
   * Hash of the PREVIOUS event in the same session, or null for the first event.
   * Including this in the hashable content is what links events into a chain.
   */
  prev_hash: z.string().nullable(),

  /**
   * SHA-256 over the canonical serialization of all OTHER fields + prev_hash.
   * Computed by integrity.computeHash. Optional until sealed.
   */
  hash: z.string().nullable(),
});

export type AgentEvent = z.infer<typeof EventSchema>;

/**
 * A "sealed" event has been through the integrity module and therefore has a
 * non-null `hash`. This is what the transport sends and the API ingests.
 */
export const SealedEventSchema = EventSchema.extend({
  hash: z.string().min(1),
});
export type SealedEvent = z.infer<typeof SealedEventSchema>;

/**
 * The keys that participate in the integrity hash, in a FIXED canonical order.
 * This order is part of the cross-language contract: a Python SDK must hash the
 * exact same key set. `hash` is intentionally excluded (you cannot hash a value
 * that includes itself); `prev_hash` is intentionally included (chain linkage).
 */
export const HASHABLE_EVENT_KEYS = [
  "id",
  "timestamp",
  "agent_id",
  "session_id",
  "action_type",
  "tool_name",
  "inputs",
  "reasoning",
  "authority",
  "outcome",
  "status",
  "metadata",
  "prev_hash",
] as const;

/**
 * Input accepted when creating a new event. The recorder fills in id, timestamp,
 * agent/session/authority context, and the hash fields, so callers (adapters)
 * only supply what they observed about the action itself.
 */
export const EventInputSchema = z.object({
  action_type: z.string().min(1),
  tool_name: z.string().nullable().optional(),
  inputs: jsonObjectSchema.optional(),
  reasoning: z.string().nullable().optional(),
  outcome: jsonObjectSchema.optional(),
  status: EventStatus.optional(),
  metadata: jsonObjectSchema.optional(),
});
export type EventInput = z.infer<typeof EventInputSchema>;

/**
 * Helper to parse/validate an arbitrary value as a canonical event, throwing a
 * descriptive error on failure.
 */
// Public cross-language contract surface (future Python SDK parity); intentionally unused internally.
export function parseEvent(value: unknown): AgentEvent {
  return EventSchema.parse(value);
}

// Public cross-language contract surface (future Python SDK parity); intentionally unused internally.
export function parseSealedEvent(value: unknown): SealedEvent {
  return SealedEventSchema.parse(value);
}

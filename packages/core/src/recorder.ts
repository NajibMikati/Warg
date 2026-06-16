/**
 * ──────────────────────────────────────────────────────────────────────────
 *  RECORDER — turns a partial observation into a sealed, chained event
 * ──────────────────────────────────────────────────────────────────────────
 *
 * The recorder is the bridge between ADAPTERS (which observe framework-specific
 * actions) and the INTEGRITY + TRANSPORT layers. Adapters never touch hashing or
 * the network; they only describe WHAT happened via `record(input)`. The recorder:
 *
 *   1. Stamps the universal context (agent_id, session_id, authority, id, time).
 *   2. Chains the event: sets prev_hash to the last event's hash and computes
 *      this event's hash via the integrity module.
 *   3. Validates against the schema.
 *   4. Hands the sealed event to the transport (fire-and-forget, fail-safe).
 *
 * Hash chains are PER SESSION: each session_id has its own running prev_hash.
 *
 * Like the transport, `record()` is designed to be fail-safe — a problem while
 * recording evidence must never break the host agent. It still returns the
 * sealed event (useful for demos / tests), but errors are contained.
 */

import { computeHash } from "./integrity.js";
import {
  EventInputSchema,
  EventSchema,
  toJsonObject,
  type EventInput,
  type SealedEvent,
} from "./schema.js";
import type { Transport } from "./transport.js";
import { classifyAction, type PolicyDecision, type PolicyEngine } from "./policy.js";
import {
  redactParts,
  DEFAULT_REDACTION_CONFIG,
  type RedactionConfig,
} from "./redaction.js";

export interface RecorderContext {
  agent_id: string;
  session_id: string;
  /** Principal the agent acts for; can be overridden per-event via metadata. */
  authority: string;
  /**
   * Tenancy scope. Stamped into every event's metadata as `account_id` so the
   * storage layer can project it into the `account_id` column. Defaults to
   * "default" (single-tenant today; structured for multi-tenant later WITHOUT
   * changing the canonical event shape or its hash).
   */
  account_id?: string;
}

export interface RecorderOptions extends RecorderContext {
  transport: Transport;
  /** Optional policy engine for synchronous, fail-open interception. */
  policyEngine?: PolicyEngine;
  /**
   * Redaction config applied to the event's inputs/outcome/reasoning BEFORE the
   * event is sealed (so the raw value never enters the hash or leaves the
   * process). SDK events are sealed client-side, so redaction must happen here;
   * the server cannot alter an already-hashed event. Defaults to the built-in
   * config (card/ssn/secret on). Pass `false` to disable.
   */
  redaction?: RedactionConfig | false;
  /** Override id generation (tests). Defaults to crypto.randomUUID(). */
  idFactory?: () => string;
  /** Override timestamp generation (tests). Defaults to new Date().toISOString(). */
  now?: () => string;
}

export class Recorder {
  private readonly ctx: RecorderContext;
  private readonly transport: Transport;
  private readonly accountId: string;
  private readonly policyEngine?: PolicyEngine;
  private readonly redaction: RedactionConfig | null;
  private readonly idFactory: () => string;
  private readonly now: () => string;

  /** Running hash of the last sealed event in this session (null = first). */
  private prevHash: string | null = null;

  /**
   * Serialization tail. Hash chaining is INHERENTLY SEQUENTIAL: each event's
   * hash depends on the previous event's hash. But `record()` is async (the hash
   * computation awaits crypto), so without serialization two overlapping calls
   * would both read the same `prevHash` and produce a forked/broken chain. We
   * chain every record onto this promise so they run strictly one-at-a-time, in
   * call order — even when adapters fire records concurrently.
   */
  private tail: Promise<unknown> = Promise.resolve();

  constructor(options: RecorderOptions) {
    this.ctx = {
      agent_id: options.agent_id,
      session_id: options.session_id,
      authority: options.authority,
      account_id: options.account_id ?? "default",
    };
    this.transport = options.transport;
    this.accountId = options.account_id ?? "default";
    this.policyEngine = options.policyEngine;
    this.redaction =
      options.redaction === false
        ? null
        : options.redaction ?? DEFAULT_REDACTION_CONFIG;
    this.idFactory = options.idFactory ?? (() => crypto.randomUUID());
    this.now = options.now ?? (() => new Date().toISOString());
  }

  /**
   * Synchronous, fail-open policy evaluation for an action. Returns "allow" when
   * no engine is configured or no rule matches. Adapters call this in the
   * tool-wrapping path BEFORE executing the tool.
   */
  evaluatePolicy(
    toolName: string,
    inputs: Record<string, unknown>,
  ): PolicyDecision {
    if (!this.policyEngine) return { decision: "allow" };
    // Pass the acting agent (agent-scoped rules) AND the reversibility class
    // (so a rule can match "class == irreversible"). The class is derived from
    // the built-in default taxonomy in-process; the server layers DB overrides.
    return this.policyEngine.evaluate(toolName, inputs, {
      agentId: this.ctx.agent_id,
      reversibilityClass: classifyAction("tool_call", toolName, inputs),
    });
  }

  /**
   * Record one observed action. Returns the sealed event (or null if recording
   * failed — which is swallowed so the host agent is never affected).
   *
   * `authority` may be overridden per-call (e.g. a tool acting for a different
   * principal); otherwise the recorder's context authority is used.
   */
  async record(
    input: EventInput,
    authorityOverride?: string,
  ): Promise<SealedEvent | null> {
    // Enqueue onto the serialization tail so chaining stays strictly ordered.
    const run = this.tail.then(() => this.doRecord(input, authorityOverride));
    // Keep the tail from rejecting the chain if one record throws.
    this.tail = run.catch(() => undefined);
    return run;
  }

  private async doRecord(
    input: EventInput,
    authorityOverride?: string,
  ): Promise<SealedEvent | null> {
    try {
      const parsedInput = EventInputSchema.parse(input);

      // Classify at capture: stamp the reversibility class into metadata so it
      // is covered by the event hash (zero schema change). A caller-provided
      // class wins; otherwise derive it from the default taxonomy in-process.
      const callerMeta = toJsonObject(parsedInput.metadata ?? {});
      const stampedClass =
        typeof callerMeta.reversibility_class === "string"
          ? callerMeta.reversibility_class
          : classifyAction(parsedInput.action_type, parsedInput.tool_name ?? null, parsedInput.inputs);

      // Redact BEFORE sealing: the raw value never enters the hash or the
      // transport. SDK events are sealed in-process, so this is the only place
      // redaction can run for the SDK door. Record paths (never values) so the
      // Evidence panel can show "N fields redacted".
      const rawInputs = toJsonObject(parsedInput.inputs ?? {});
      const rawOutcome = toJsonObject(parsedInput.outcome ?? {});
      const redacted = this.redaction
        ? redactParts(
            { inputs: rawInputs, outcome: rawOutcome, reasoning: parsedInput.reasoning ?? null },
            this.redaction,
          )
        : { inputs: rawInputs, outcome: rawOutcome, reasoning: parsedInput.reasoning ?? null, redactions: [] };

      const draft = EventSchema.parse({
        id: this.idFactory(),
        timestamp: this.now(),
        agent_id: this.ctx.agent_id,
        session_id: this.ctx.session_id,
        action_type: parsedInput.action_type,
        tool_name: parsedInput.tool_name ?? null,
        // Sanitize JSON fields so canonical hashing is always safe + reproducible.
        inputs: redacted.inputs,
        reasoning: redacted.reasoning,
        authority: authorityOverride ?? this.ctx.authority,
        outcome: redacted.outcome,
        status: parsedInput.status ?? "completed",
        // Stamp tenancy into metadata (kept out of the canonical top-level fields
        // so the schema + hash stay stable). Storage projects it into a column.
        metadata: {
          account_id: this.accountId,
          reversibility_class: stampedClass,
          ...(redacted.redactions.length > 0 ? { redactions: redacted.redactions } : {}),
          ...callerMeta,
        },
        prev_hash: this.prevHash,
        hash: null,
      });

      const hash = await computeHash(draft, this.prevHash);
      const sealed: SealedEvent = { ...draft, hash };

      // Advance the chain BEFORE shipping so concurrent records stay ordered.
      this.prevHash = hash;

      // Fire-and-forget into the fail-safe transport.
      this.transport.enqueue(sealed);
      return sealed;
    } catch (err) {
      // Evidence recording must never throw into the agent.
      if (typeof console !== "undefined") {
        console.debug("[accountability:recorder] record failed (swallowed)", err);
      }
      return null;
    }
  }

  /** Current chain head hash for this session (for diagnostics / resumption). */
  head(): string | null {
    return this.prevHash;
  }

  /**
   * Seed the running chain head. Use when another writer (e.g. the gateway,
   * recording llm_completion events) has already appended to this session and
   * the SDK now needs to continue the SAME chain instead of starting at null.
   * Only safe before any record() in this recorder is in flight.
   */
  seed(prevHash: string | null): void {
    this.prevHash = prevHash;
  }
}

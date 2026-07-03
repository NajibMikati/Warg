/*
 * GLOSSARY — the knowledge behind "hover to learn".
 *
 * Real dashboards (Stripe, Linear) explain their domain terms with STATIC,
 * instant, non-interactive definitions on hover/focus — not an LLM. That is the
 * correct and cost-free pattern: a hover answers "what is this?" in one breath;
 * the LLM (Ask warg) is reserved for explicit, on-demand "explain THIS record".
 *
 * Each entry is one plain-English sentence or two, no jargon, no em dashes.
 * Keys are lowercased; look up with glossary("Tampered") or glossary("hash-chain").
 */

export interface GlossaryEntry {
  /** Display title (what the user is hovering). */
  term: string;
  /** Plain-English definition. Keep it to one or two sentences. */
  body: string;
}

const ENTRIES: GlossaryEntry[] = [
  // ── Integrity ──────────────────────────────────────────────────────────
  {
    term: "Verified",
    body: "This step's fingerprint matches its content and links cleanly to the step before it. The record is intact and provably unaltered.",
  },
  {
    term: "Tampered",
    body: "This step's fingerprint no longer matches its recorded content, so the chain is broken here. Something was changed after the event was captured.",
  },
  {
    term: "Intact",
    body: "Every step's fingerprint links cleanly from the first event to the last. Nothing in the run was altered after it happened.",
  },
  {
    term: "Hash chain",
    body: "Each event is fingerprinted and linked to the one before it. Change any event and every later fingerprint stops matching, so tampering is always detectable.",
  },
  {
    term: "Integrity",
    body: "Whether a run's hash chain is unbroken. Intact means provably unaltered; tampered means an event was changed after the fact, and we can show exactly where.",
  },
  {
    term: "Checkpoint",
    body: "A signed snapshot of the chain's state at a moment in time, so integrity can be re-proven later even against an offline copy.",
  },

  // ── Structure ──────────────────────────────────────────────────────────
  {
    term: "Run",
    body: "One session of an agent working toward a goal, recorded as an ordered sequence of steps (events) in the hash chain.",
  },
  {
    term: "Step",
    body: "A single recorded action inside a run, such as a tool call or a model decision, with its inputs, outcome, and fingerprint.",
  },
  {
    term: "Agent",
    body: "An AI worker that takes actions on your behalf. Each agent has a trust tier that decides how much it can do without a human in the loop.",
  },
  {
    term: "Approval",
    body: "An action an agent wanted to take that a rule held back for a human to approve or deny before it can run.",
  },
  {
    term: "Trust tier",
    body: "How much autonomy an agent has earned. Lower tiers have more of their actions held for human approval; higher tiers act more freely.",
  },

  // ── Reversibility classes ───────────────────────────────────────────────
  {
    term: "Idempotent",
    body: "Safe to repeat: running this step again has no extra effect (for example, reading a record). Nothing to undo.",
  },
  {
    term: "Reversible",
    body: "Cleanly undoable: this step can be rolled back to exactly the state before it, with no side effect left behind.",
  },
  {
    term: "Compensable",
    body: "Not undoable directly, but a counter-action cancels it out (for example, a refund compensates a charge). The reversal is a new recorded step.",
  },
  {
    term: "Pivot",
    body: "The point of no return. Steps from here on cannot be cleanly undone, so reversing the run can only go back to just before this step.",
  },
  {
    term: "Irreversible",
    body: "Cannot be undone or compensated (for example, an email already sent). Once done, it stays done.",
  },
  {
    term: "Point of no return",
    body: "The first irreversible step in a run. Everything before it can be unwound; everything after it cannot be cleanly reversed.",
  },

  // ── Reversal ────────────────────────────────────────────────────────────
  {
    term: "Reversal",
    body: "Undoing a run by walking its steps backward, rolling back reversible ones and issuing compensating actions for the rest, stopping at the point of no return.",
  },
  {
    term: "Compensation",
    body: "A new action that cancels out an earlier one that can't be undone directly, such as refunding a charge or crediting a return.",
  },

  // ── Cost ────────────────────────────────────────────────────────────────
  {
    term: "Cost",
    body: "The model spend for this step or run, derived from the input and output tokens at the model's price.",
  },
  {
    term: "Tokens",
    body: "The unit language models bill in. Both the prompt sent and the text generated count toward a step's cost.",
  },
  {
    term: "Held",
    body: "An action paused by a rule, waiting for a human decision. It does not run until someone approves it.",
  },
  {
    term: "Blocked",
    body: "An action a rule stopped outright. It never ran, and the attempt is recorded as evidence.",
  },
  {
    term: "Spend",
    body: "Total model cost across your agents, derived from tokens at each model's price.",
  },
  {
    term: "Active agents",
    body: "Agents that recorded at least one action in the last 24 hours.",
  },
];

/** key (lowercased term + a few aliases) → entry. */
const INDEX: Record<string, GlossaryEntry> = {};
for (const e of ENTRIES) INDEX[e.term.toLowerCase()] = e;

// Convenient aliases so callers can use the token they already have in code.
const ALIASES: Record<string, string> = {
  "hash-chain": "hash chain",
  chain: "hash chain",
  "point-of-no-return": "point of no return",
  pending: "held",
  "pending approvals": "held",
  trust_tier: "trust tier",
  tier: "trust tier",
};
for (const [alias, target] of Object.entries(ALIASES)) {
  const e = INDEX[target];
  if (e) INDEX[alias] = e;
}

/** Look up a term (case-insensitive, alias-aware). Returns undefined if unknown. */
export function glossary(key: string | null | undefined): GlossaryEntry | undefined {
  if (!key) return undefined;
  return INDEX[key.toLowerCase().trim()];
}

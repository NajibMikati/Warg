/**
 * ──────────────────────────────────────────────────────────────────────────
 *  REDACTION — strip secrets from EVIDENCE before it is hashed and stored
 * ──────────────────────────────────────────────────────────────────────────
 *
 * Arbitrary tool arguments flow through warg's doors and would otherwise be
 * hash-chained verbatim into storage forever. Redaction replaces sensitive
 * values with typed placeholders BEFORE the event is canonicalized and hashed,
 * so:
 *
 *   • The chain covers the REDACTED form. The raw value never enters the hash
 *     and never reaches the database.
 *   • There is no "unredacted" copy anywhere. warg cannot reveal what it never
 *     stored — that absence is the compliance guarantee.
 *   • It affects only what warg RECORDS. The provider/tool payload the agent
 *     actually sends or receives is never touched by this module. warg redacts
 *     its evidence, not your traffic.
 *
 * This module is pure and framework-neutral so every door (gateway, MCP, SDK)
 * redacts through the exact same logic.
 */

/** The built-in detectors. Conservative by design: a false positive that blanks
 *  a refund amount is worse than a missed email, so email/phone default OFF. */
export type BuiltinDetector = "credit_card" | "ssn" | "secret" | "email" | "phone";

export const BUILTIN_DETECTORS: BuiltinDetector[] = [
  "credit_card",
  "ssn",
  "secret",
  "email",
  "phone",
];

/** Human metadata for the console (what each detector catches). */
export const DETECTOR_INFO: Record<BuiltinDetector, { label: string; catches: string; type: string }> = {
  credit_card: { label: "Credit card", catches: "13-19 digit card numbers (Luhn-checked)", type: "card" },
  ssn: { label: "US Social Security number", catches: "###-##-#### formatted SSNs", type: "ssn" },
  secret: { label: "API keys & tokens", catches: "sk_, rk_, xoxb-, ghp_, AKIA, Bearer tokens", type: "secret" },
  email: { label: "Email address", catches: "name@domain.tld", type: "email" },
  phone: { label: "Phone number", catches: "North American phone numbers", type: "phone" },
};

/** A custom redaction rule: key-path glob OR value regex (either matches). */
export interface RedactionCustomRule {
  /** Label shown in the console and recorded as the redaction type. */
  name: string;
  /**
   * Dotted key-path glob over inputs/outcome/reasoning, e.g. "inputs.card" or
   * "inputs.*.token". `*` matches one path segment, `**` matches any depth. When
   * a path matches, the WHOLE value at that path is replaced (any type).
   */
  target?: string;
  /** Optional regex (matched against string values anywhere). Substring replace. */
  pattern?: string;
}

export interface RedactionConfig {
  /** Per-detector enable flags. Absent detector = use its default. */
  detectors: Partial<Record<BuiltinDetector, boolean>>;
  custom: RedactionCustomRule[];
}

/** Built-ins: card/ssn/secret ON; email/phone OFF (too noisy). No custom rules. */
export const DEFAULT_REDACTION_CONFIG: RedactionConfig = {
  detectors: { credit_card: true, ssn: true, secret: true, email: false, phone: false },
  custom: [],
};

export function detectorEnabled(config: RedactionConfig, d: BuiltinDetector): boolean {
  return config.detectors[d] ?? DEFAULT_REDACTION_CONFIG.detectors[d] ?? false;
}

/** One recorded redaction. PATHS ONLY — never the value (that is the point). */
export interface RedactionRecord {
  path: string;
  type: string;
}

/* ── Detectors (pure) ──────────────────────────────────────────────────────*/

/** Luhn check — the gate that keeps a 16-digit order id from being blanked. */
function luhnValid(digits: string): boolean {
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = digits.charCodeAt(i) - 48;
    if (n < 0 || n > 9) return false;
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0 && digits.length >= 13 && digits.length <= 19;
}

interface RegexDetector {
  type: string;
  re: RegExp;
  /** Optional extra gate on the matched substring (e.g. Luhn for cards). */
  accept?: (match: string) => boolean;
}

const SECRET_RES: RegExp[] = [
  /\b(?:sk|rk)_[A-Za-z0-9_]{8,}\b/g,
  /\bxoxb-[A-Za-z0-9-]{8,}\b/g,
  /\bghp_[A-Za-z0-9]{20,}\b/g,
  /\bAKIA[0-9A-Z]{12,}\b/g,
  /\bBearer\s+[A-Za-z0-9._-]{12,}\b/g,
];

function builtinDetectors(config: RedactionConfig): RegexDetector[] {
  const out: RegexDetector[] = [];
  if (detectorEnabled(config, "credit_card")) {
    out.push({
      type: "card",
      // 13-19 digits with optional space/hyphen separators.
      re: /\b\d(?:[ -]?\d){12,18}\b/g,
      accept: (m) => luhnValid(m.replace(/[ -]/g, "")),
    });
  }
  if (detectorEnabled(config, "ssn")) {
    out.push({ type: "ssn", re: /\b\d{3}-\d{2}-\d{4}\b/g });
  }
  if (detectorEnabled(config, "secret")) {
    for (const re of SECRET_RES) out.push({ type: "secret", re: new RegExp(re.source, "g") });
  }
  if (detectorEnabled(config, "email")) {
    out.push({ type: "email", re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g });
  }
  if (detectorEnabled(config, "phone")) {
    out.push({
      type: "phone",
      re: /\b\+?1?[\s.-]?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g,
    });
  }
  return out;
}

function placeholder(type: string): string {
  return `[redacted:${type}]`;
}

/** Compile a dotted-path glob to a RegExp. `*` = one segment, `**` = any depth. */
function globToRe(glob: string): RegExp {
  const escaped = glob
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*\*/g, "\u0000") // placeholder for **
    .replace(/\*/g, "[^.]*")
    .replace(/\u0000/g, ".*");
  return new RegExp(`^${escaped}$`);
}

/* ── Recursive redaction over a JSON value ─────────────────────────────────*/

interface Ctx {
  config: RedactionConfig;
  customTargets: { rule: RedactionCustomRule; re: RegExp }[];
  customPatterns: { rule: RedactionCustomRule; re: RegExp }[];
  detectors: RegexDetector[];
  seen: Set<string>;
  out: RedactionRecord[];
}

function record(ctx: Ctx, path: string, type: string): void {
  const key = `${path}|${type}`;
  if (ctx.seen.has(key)) return;
  ctx.seen.add(key);
  ctx.out.push({ path, type });
}

/** Apply detectors + custom patterns to a single string (substring replace). */
function redactString(ctx: Ctx, path: string, value: string): string {
  let result = value;
  for (const det of ctx.detectors) {
    result = result.replace(det.re, (m) => {
      if (det.accept && !det.accept(m)) return m;
      record(ctx, path, det.type);
      return placeholder(det.type);
    });
  }
  for (const { rule, re } of ctx.customPatterns) {
    re.lastIndex = 0;
    if (re.test(result)) {
      result = result.replace(new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g"), () => {
        record(ctx, path, `custom:${rule.name}`);
        return placeholder(`custom:${rule.name}`);
      });
    }
  }
  return result;
}

function redactValue(ctx: Ctx, path: string, value: unknown): unknown {
  // Custom target-glob: replace the WHOLE value at a matching path (any type).
  for (const { rule, re } of ctx.customTargets) {
    if (re.test(path)) {
      record(ctx, path, `custom:${rule.name}`);
      return placeholder(`custom:${rule.name}`);
    }
  }
  if (typeof value === "string") return redactString(ctx, path, value);
  if (Array.isArray(value)) return value.map((v, i) => redactValue(ctx, `${path}.${i}`, v));
  if (value && typeof value === "object") {
    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      result[k] = redactValue(ctx, `${path}.${k}`, v);
    }
    return result;
  }
  return value;
}

export interface RedactableParts {
  inputs?: Record<string, unknown>;
  outcome?: Record<string, unknown>;
  reasoning?: string | null;
}

export interface RedactionResult {
  inputs: Record<string, unknown>;
  outcome: Record<string, unknown>;
  reasoning: string | null;
  /** Paths + types redacted (never values). Empty when nothing matched. */
  redactions: RedactionRecord[];
}

/**
 * Redact an event's inputs, outcome, and reasoning against a config. Pure: the
 * inputs are never mutated; a redacted copy is returned along with the list of
 * paths that were touched (for metadata.redactions). Call this BEFORE hashing.
 */
export function redactParts(parts: RedactableParts, config: RedactionConfig): RedactionResult {
  const ctx: Ctx = {
    config,
    customTargets: config.custom
      .filter((r) => r.target && r.target.length > 0)
      .map((rule) => ({ rule, re: globToRe(rule.target!) })),
    customPatterns: config.custom
      .filter((r) => r.pattern && r.pattern.length > 0)
      .map((rule) => ({ rule, re: safeRe(rule.pattern!) }))
      .filter((x): x is { rule: RedactionCustomRule; re: RegExp } => x.re !== null),
    detectors: builtinDetectors(config),
    seen: new Set(),
    out: [],
  };

  const inputs = redactValue(ctx, "inputs", parts.inputs ?? {}) as Record<string, unknown>;
  const outcome = redactValue(ctx, "outcome", parts.outcome ?? {}) as Record<string, unknown>;
  const reasoning =
    typeof parts.reasoning === "string"
      ? (redactValue(ctx, "reasoning", parts.reasoning) as string)
      : parts.reasoning ?? null;

  return { inputs, outcome, reasoning, redactions: ctx.out };
}

/** Compile a user regex; null (skipped) if it does not parse, never throws. */
function safeRe(pattern: string): RegExp | null {
  try {
    return new RegExp(pattern, "g");
  } catch {
    return null;
  }
}

/**
 * Preview helper for the console "test against sample" field: redact a single
 * string and report what would be replaced. Pure, never throws.
 */
export function redactSample(
  sample: string,
  config: RedactionConfig,
): { redacted: string; types: string[] } {
  const r = redactParts({ reasoning: sample }, config);
  return { redacted: r.reasoning ?? "", types: [...new Set(r.redactions.map((x) => x.type))] };
}

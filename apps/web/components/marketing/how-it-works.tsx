"use client";

/*
 * Landing SECTION 5 — "how it works": the surface vs. the machinery.
 *
 * Two halves split by a hairline divider. LEFT is the machinery — an animated
 * flow diagram showing warg sits IN THE PATH (Agent → warg → Provider): a bright
 * indigo pulse travels the connectors (Stripe technique: a short dash animated
 * along the path via stroke-dashoffset / Framer pathOffset), and as it crosses
 * warg its stages light up (Record → Intercept → Govern), with a dim return
 * pulse lighting Reverse. RIGHT is the surface — the real gateway snippet where
 * exactly ONE line changes (base_url), highlighted while the rest dims.
 *
 * Motion (Emil): the pulse is a seamless linear loop on stroke only; nodes fade
 * in (opacity, staggered) so connectors never detach; the block rises as a whole.
 * Tab switch crossfades ~250ms expo. Reduced-motion shows the static diagram and
 * the final highlighted code, no loop, no entrance.
 */

import { useEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useAnimationFrame,
  useInView,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type Variants,
} from "framer-motion";
import { Check, Copy } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

const EXPO = [0.16, 1, 0.3, 1] as const;
const GATEWAY = "https://gateway.trywarg.com";

/* ─────────────────────────────────────────────────────────────────────────
 * LEFT — animated flow diagram (one responsive SVG so it scales to any width)
 * ──────────────────────────────────────────────────────────────────────── */

const STAGES = ["Record", "Intercept", "Govern", "Reverse"] as const;
const PERIOD = 4200; // ms per full loop
const DASH = 0.26; // visible fraction of a connector the pulse occupies

// timeline windows (fractions of the period)
const W = {
  aFwd: [0.02, 0.26],
  record: [0.26, 0.35],
  intercept: [0.35, 0.44],
  govern: [0.44, 0.53],
  bFwd: [0.53, 0.76],
  bRev: [0.79, 0.9],
  reverse: [0.82, 0.92],
  aRev: [0.9, 1.0],
} as const;

function clamp01(x: number) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}
function windowProgress(t: number, [a, b]: readonly [number, number]) {
  return clamp01((t - a) / (b - a));
}
function inWindow(t: number, [a, b]: readonly [number, number]) {
  return t >= a && t <= b;
}

function FlowDiagram({ reduce }: { reduce: boolean }) {
  const ref = useRef<SVGSVGElement | null>(null);
  const inView = useInView(ref, { margin: "-80px" });
  const [settled, setSettled] = useState(reduce);
  const [stage, setStage] = useState(-1);

  const t = useMotionValue(0);

  useEffect(() => {
    if (!inView || reduce) return;
    const id = setTimeout(() => setSettled(true), 650);
    return () => clearTimeout(id);
  }, [inView, reduce]);

  useAnimationFrame((time) => {
    if (reduce || !inView || !settled) {
      t.set(0);
      return;
    }
    const p = (time % PERIOD) / PERIOD;
    t.set(p);
    const next = inWindow(p, W.record)
      ? 0
      : inWindow(p, W.intercept)
        ? 1
        : inWindow(p, W.govern)
          ? 2
          : inWindow(p, W.reverse)
            ? 3
            : -1;
    setStage((s) => (s === next ? s : next));
  });

  // forward pulses travel toward the world (offset 1 → 0 reads left→right here)
  const offAfwd = useTransform(t, [W.aFwd[0], W.aFwd[1]], [1, 0], { clamp: true });
  const opAfwd = useTransform(t, [W.aFwd[0] - 0.001, W.aFwd[0], W.aFwd[1], W.aFwd[1] + 0.001], [0, 1, 1, 0]);
  const offBfwd = useTransform(t, [W.bFwd[0], W.bFwd[1]], [1, 0], { clamp: true });
  const opBfwd = useTransform(t, [W.bFwd[0] - 0.001, W.bFwd[0], W.bFwd[1], W.bFwd[1] + 0.001], [0, 1, 1, 0]);
  // return pulse (dim) travels back toward the agent
  const offBrev = useTransform(t, [W.bRev[0], W.bRev[1]], [0, 1], { clamp: true });
  const opBrev = useTransform(t, [W.bRev[0] - 0.001, W.bRev[0], W.bRev[1], W.bRev[1] + 0.001], [0, 0.5, 0.5, 0]);
  const offArev = useTransform(t, [W.aRev[0], W.aRev[1]], [0, 1], { clamp: true });
  const opArev = useTransform(t, [W.aRev[0] - 0.001, W.aRev[0], W.aRev[1], W.aRev[1] + 0.001], [0, 0.5, 0.5, 0]);

  const nodeV: Variants = {
    hidden: { opacity: 0 },
    show: (i: number) => ({ opacity: 1, transition: { duration: 0.45, ease: EXPO, delay: i * 0.1 } }),
  };

  const T = {
    fg: "rgb(var(--foreground))",
    muted: "rgb(var(--muted-foreground))",
    faint: "rgb(var(--faint-foreground))",
    accent: "rgb(var(--accent))",
    border: "rgb(var(--border))",
    borderStrong: "rgb(var(--border-strong))",
    card: "rgb(var(--card))",
    surface: "rgb(var(--surface))",
  };

  return (
    <svg
      ref={ref}
      viewBox="0 0 440 220"
      className="h-auto w-full max-w-[440px]"
      role="img"
      aria-label="An agent's call flows through warg to the provider; warg records, intercepts, governs, and can reverse it."
    >
      {/* base connectors */}
      <line x1={98} y1={110} x2={160} y2={110} stroke={T.borderStrong} strokeWidth={1.5} />
      <line x1={280} y1={110} x2={342} y2={110} stroke={T.borderStrong} strokeWidth={1.5} />

      {/* forward pulses (bright) */}
      {!reduce && (
        <>
          <motion.line
            x1={98} y1={110} x2={160} y2={110}
            stroke={T.accent} strokeWidth={3} strokeLinecap="round"
            pathLength={DASH} style={{ pathOffset: offAfwd, opacity: opAfwd }}
          />
          <motion.line
            x1={280} y1={110} x2={342} y2={110}
            stroke={T.accent} strokeWidth={3} strokeLinecap="round"
            pathLength={DASH} style={{ pathOffset: offBfwd, opacity: opBfwd }}
          />
          {/* return pulses (dim) */}
          <motion.line
            x1={280} y1={110} x2={342} y2={110}
            stroke={T.accent} strokeWidth={2} strokeLinecap="round"
            pathLength={DASH} style={{ pathOffset: offBrev, opacity: opBrev }}
          />
          <motion.line
            x1={98} y1={110} x2={160} y2={110}
            stroke={T.accent} strokeWidth={2} strokeLinecap="round"
            pathLength={DASH} style={{ pathOffset: offArev, opacity: opArev }}
          />
        </>
      )}

      {/* Agent node */}
      <motion.g variants={nodeV} custom={0}>
        <rect x={6} y={78} width={92} height={64} rx={10} fill={T.card} stroke={T.border} />
        <text x={52} y={104} textAnchor="middle" fontSize={13} fontWeight={500} fill={T.fg}>
          Agent
        </text>
        <text x={52} y={120} textAnchor="middle" fontSize={9} fill={T.muted}>
          OpenAI · Claude
        </text>
      </motion.g>

      {/* warg node — the machinery in the path */}
      <motion.g variants={nodeV} custom={1}>
        <rect x={160} y={16} width={120} height={188} rx={12} fill={T.card} stroke={T.border} />
        <text x={220} y={37} textAnchor="middle" fontSize={14} fontWeight={500} fill={T.fg}>
          warg
        </text>
        <text x={220} y={50} textAnchor="middle" fontSize={8.5} fill={T.faint}>
          in the path
        </text>
        {STAGES.map((s, i) => {
          const y = 76 + i * 33;
          const on = stage === i;
          return (
            <g key={s}>
              <circle
                cx={178}
                cy={y - 4}
                r={4}
                fill={on ? T.accent : T.card}
                stroke={on ? T.accent : T.borderStrong}
                strokeWidth={1.5}
                style={{ transition: "fill 0.3s ease, stroke 0.3s ease" }}
              />
              <text
                x={192}
                y={y}
                fontSize={12}
                fontWeight={on ? 500 : 400}
                fill={on ? T.fg : T.muted}
                style={{ transition: "fill 0.3s ease" }}
              >
                {s}
              </text>
            </g>
          );
        })}
      </motion.g>

      {/* Provider node */}
      <motion.g variants={nodeV} custom={2}>
        <rect x={342} y={78} width={92} height={64} rx={10} fill={T.card} stroke={T.border} />
        <text x={388} y={104} textAnchor="middle" fontSize={13} fontWeight={500} fill={T.fg}>
          Provider
        </text>
        <text x={388} y={120} textAnchor="middle" fontSize={9} fill={T.muted}>
          tools &amp; APIs
        </text>
      </motion.g>
    </svg>
  );
}

/* ─────────────────────────────────────────────────────────────────────────
 * RIGHT — the code panel (one line changes)
 * ──────────────────────────────────────────────────────────────────────── */

type Tab = "openai" | "anthropic" | "curl";
type Line = { code: string; magic?: boolean; note?: string };

const TAB_LABEL: Record<Tab, string> = { openai: "OpenAI", anthropic: "Anthropic", curl: "curl" };

const SNIPPETS: Record<Tab, Line[]> = {
  openai: [
    { code: "from openai import OpenAI" },
    { code: "" },
    { code: "client = OpenAI(" },
    { code: `    base_url="${GATEWAY}/v1",`, magic: true, note: "the only change" },
    { code: `    api_key="warg_sk_live_…",  # your warg key` },
    { code: ")" },
    { code: "" },
    { code: "client.chat.completions.create(" },
    { code: `    model="gpt-4o-mini",` },
    { code: `    messages=[{"role": "user", "content": "hi"}],` },
    { code: `    extra_headers={"x-warg-agent-id": "support-bot"},` },
    { code: ")" },
  ],
  anthropic: [
    { code: "import anthropic" },
    { code: "" },
    { code: "client = anthropic.Anthropic(" },
    { code: `    base_url="${GATEWAY}",`, magic: true, note: "the only change" },
    { code: `    api_key="warg_sk_live_…",  # your warg key` },
    { code: ")" },
    { code: "" },
    { code: "client.messages.create(" },
    { code: `    model="claude-3-5-sonnet-latest",` },
    { code: "    max_tokens=512," },
    { code: `    messages=[{"role": "user", "content": "hi"}],` },
    { code: `    extra_headers={"x-warg-agent-id": "support-bot"},` },
    { code: ")" },
  ],
  curl: [
    { code: `curl ${GATEWAY}/v1/chat/completions \\`, magic: true, note: "the only change" },
    { code: `  -H "authorization: Bearer warg_sk_live_…" \\` },
    { code: `  -H "x-warg-agent-id: support-bot" \\` },
    { code: `  -H "content-type: application/json" \\` },
    { code: `  -d '{"model":"gpt-4o-mini","messages":[{"role":"user","content":"hi"}]}'` },
  ],
};

const KEYWORDS = /\b(from|import|await|const|let|var|return|curl)\b/g;

/* Restrained syntax highlight on warg's palette: indigo keywords, green strings,
   muted comments. Returns spans; only ever splits plain text. */
function hl(code: string, key: string) {
  let main = code;
  let comment = "";
  const hash = code.indexOf("#");
  // only treat as a comment if the # is not inside a quoted string
  if (hash >= 0 && !/["'][^"']*$/.test(code.slice(0, hash))) {
    main = code.slice(0, hash);
    comment = code.slice(hash);
  }
  const out: React.ReactNode[] = [];
  const re = /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  const pushPlain = (text: string) => {
    let kl = 0;
    let li = 0;
    let km: RegExpExecArray | null;
    KEYWORDS.lastIndex = 0;
    while ((km = KEYWORDS.exec(text))) {
      if (km.index > li) out.push(<span key={`${key}-p${k}-${kl++}`}>{text.slice(li, km.index)}</span>);
      out.push(
        <span key={`${key}-k${k}-${kl++}`} className="text-accent">
          {km[0]}
        </span>,
      );
      li = km.index + km[0].length;
    }
    if (li < text.length) out.push(<span key={`${key}-p${k}-${kl++}`}>{text.slice(li)}</span>);
  };
  while ((m = re.exec(main))) {
    if (m.index > last) pushPlain(main.slice(last, m.index));
    out.push(
      <span key={`${key}-s${k++}`} className="text-verified">
        {m[0]}
      </span>,
    );
    last = m.index + m[0].length;
  }
  if (last < main.length) pushPlain(main.slice(last));
  if (comment) {
    out.push(
      <span key={`${key}-c`} className="text-faint">
        {comment}
      </span>,
    );
  }
  return out;
}

function CodePanel({ reduce }: { reduce: boolean }) {
  const [tab, setTab] = useState<Tab>("openai");
  const [copied, setCopied] = useState(false);
  const lines = SNIPPETS[tab];

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(lines.map((l) => l.code).join("\n"));
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {}
  };

  return (
    <div className="w-full">
      <h3 className="text-[18px] font-medium tracking-[-0.01em] text-foreground">
        One line in. Full accountability.
      </h3>
      <p className="mt-2 text-[14px] leading-relaxed text-muted">
        Point your agent&apos;s base URL at warg. Your code, your provider, and your responses stay
        exactly the same.
      </p>

      <div className="mt-5 overflow-hidden rounded-xl border border-border bg-card">
        {/* tab bar + copy */}
        <div className="flex items-center gap-1 border-b border-border bg-surface px-2 py-1.5">
          {(Object.keys(TAB_LABEL) as Tab[]).map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              aria-pressed={tab === id}
              className={cn(
                "h-7 rounded-md px-2.5 text-[12.5px] font-medium outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-accent/50",
                tab === id ? "bg-accent/10 text-accent" : "text-muted hover:bg-foreground/[0.04] hover:text-foreground",
              )}
            >
              {TAB_LABEL[id]}
            </button>
          ))}
          <button
            type="button"
            onClick={copy}
            className="ml-auto inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[12px] font-medium text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.05] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
          >
            {copied ? <Check size={13} weight="bold" /> : <Copy size={13} />}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>

        {/* code — crossfades on tab switch */}
        <div className="relative">
          <AnimatePresence initial={false} mode="wait">
            <motion.div
              key={tab}
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: 0.25, ease: EXPO }}
              className="overflow-x-auto p-4"
            >
              <pre className="min-w-max font-mono text-[12px] leading-[20px]">
                <code>
                  {lines.map((l, i) => (
                    <div
                      key={i}
                      className={cn(
                        "transition-opacity",
                        l.magic
                          ? "-ml-2 rounded-sm border-l-2 border-accent bg-accent/[0.06] pl-2 opacity-100"
                          : "border-l-2 border-transparent pl-2 opacity-50",
                      )}
                    >
                      {l.code === "" ? "\u00A0" : hl(l.code, `${tab}-${i}`)}
                      {l.note && <span className="pl-3 text-accent"># {l.note}</span>}
                    </div>
                  ))}
                </code>
              </pre>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      <p className="mt-3 text-[12px] text-faint">
        Works with the OpenAI &amp; Anthropic SDKs, curl, and any HTTP client.
      </p>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────
 * SECTION
 * ──────────────────────────────────────────────────────────────────────── */

export function HowItWorks() {
  const reduce = useReducedMotion();

  const container: Variants = {
    hidden: {},
    show: { transition: { staggerChildren: 0.1, delayChildren: 0.04 } },
  };
  const item: Variants = reduce
    ? { hidden: { opacity: 0 }, show: { opacity: 1, transition: { duration: 0.4 } } }
    : { hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EXPO } } };

  return (
    <section className="px-5 py-14 sm:py-20">
      <motion.div
        variants={container}
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, margin: "-100px" }}
        className="mx-auto max-w-6xl"
      >
        <motion.header variants={item} className="mx-auto mb-10 max-w-2xl text-center sm:mb-12">
          <h2
            className="tracking-[-0.02em]"
            style={{ fontWeight: 400, fontSize: "clamp(1.75rem, 3.2vw, 2.5rem)", lineHeight: 1.12 }}
          >
            <span className="text-foreground">Simple on the surface.</span>{" "}
            <span className="text-muted">Accountable underneath.</span>
          </h2>
        </motion.header>

        <div className="grid grid-cols-1 xl:grid-cols-2 xl:items-center">
          {/* LEFT — machinery */}
          <motion.div
            variants={item}
            className="flex items-center justify-center border-b border-border pb-10 xl:border-b-0 xl:border-r xl:pb-0 xl:pr-12"
          >
            <FlowDiagram reduce={!!reduce} />
          </motion.div>

          {/* RIGHT — surface */}
          <motion.div variants={item} className="pt-10 xl:pl-12 xl:pt-0">
            <CodePanel reduce={!!reduce} />
          </motion.div>
        </div>
      </motion.div>
    </section>
  );
}

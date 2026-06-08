"use client";

/*
 * Landing SECTION 5 — "how it works": the surface vs. the machinery.
 *
 * Two halves split by a hairline divider. LEFT is the machinery — a Stripe-style
 * center-node architecture map with warg as the emphasized dark center node,
 * agents/models clustering in via the gateway, the four stages radiating across
 * the top, and the world warg acts on radiating right (plus an evidence ledger
 * below). Bright indigo pulses travel the dotted connectors (Stripe technique:
 * pathLength dash + animated pathOffset), staggered and seamless. RIGHT is the
 * surface — the real gateway snippet where exactly ONE line changes (base_url),
 * highlighted while the rest dims.
 *
 * Motion (Emil): pulses are seamless linear loops on stroke only; nodes fade +
 * scale in from their own centers, staggered. Tab switch crossfades ~250ms expo.
 * Reduced-motion shows the static map and the final highlighted code — no loop,
 * no entrance.
 */

import { useEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useInView,
  useReducedMotion,
  type Variants,
} from "framer-motion";
import { Check, Copy } from "@phosphor-icons/react";
import { SiAnthropic, SiLangchain, SiCrewai, SiVercel } from "@icons-pack/react-simple-icons";
import { cn } from "@/lib/utils";

const EXPO = [0.16, 1, 0.3, 1] as const;
const GATEWAY = "https://gateway.trywarg.com";

/* ─────────────────────────────────────────────────────────────────────────
 * LEFT — Stripe-style center-node architecture map (one responsive SVG).
 *
 * warg is the emphasized (dark) center node. A bordered cluster of real agent/
 * model brand marks sits on the left and connects in via the gateway; warg's
 * four stages radiate across the top; the world it acts on (Provider, Databases,
 * Payments) radiates right; the evidence ledger drops out the bottom. Dotted
 * grid background + dotted elbow connectors, with bright indigo pulses traveling
 * the connectors (animated pathOffset on a pathLength dash) — staggered, seamless.
 * ──────────────────────────────────────────────────────────────────────── */

const STAGES = ["Record", "Intercept", "Govern", "Reverse"] as const;
const DASH = 0.22; // visible fraction of a connector the traveling pulse occupies
const PULSE_DUR = 2.4; // s per pulse loop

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

const OPENAI_PATH =
  "M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z";

/* A dotted elbow connector with a bright pulse traveling along it. */
function Connector({ d, delay, reduce }: { d: string; delay: number; reduce: boolean }) {
  return (
    <>
      <path
        d={d}
        fill="none"
        stroke={T.borderStrong}
        strokeWidth={1.5}
        strokeDasharray="1.5 5"
        strokeLinecap="round"
      />
      {!reduce && (
        <motion.path
          d={d}
          fill="none"
          stroke={T.accent}
          strokeWidth={2.5}
          strokeLinecap="round"
          pathLength={DASH}
          initial={{ pathOffset: 0 }}
          animate={{ pathOffset: 1 }}
          transition={{ duration: PULSE_DUR, ease: "linear", repeat: Infinity, delay }}
        />
      )}
    </>
  );
}

type NodeProps = { i: number; reduce: boolean; children: React.ReactNode };

/* Each node fades + scales in from its own center on scroll-into-view, staggered. */
function NodeG({ i, reduce, children }: NodeProps) {
  if (reduce) return <g>{children}</g>;
  return (
    <motion.g
      initial={{ opacity: 0, scale: 0.96 }}
      whileInView={{ opacity: 1, scale: 1 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.4, ease: EXPO, delay: 0.05 * i }}
      style={{ transformBox: "fill-box", transformOrigin: "center" } as React.CSSProperties}
    >
      {children}
    </motion.g>
  );
}

function Chip({
  cx,
  cy,
  w,
  label,
  active,
}: {
  cx: number;
  cy: number;
  w: number;
  label: string;
  active?: boolean;
}) {
  const h = 38;
  return (
    <>
      <rect
        x={cx - w / 2}
        y={cy - h / 2}
        width={w}
        height={h}
        rx={9}
        fill={active ? T.surface : T.card}
        stroke={active ? "rgb(var(--accent) / 0.45)" : T.border}
        style={{ transition: "fill 0.25s ease, stroke 0.25s ease" }}
      />
      <text
        x={cx}
        y={cy + 4}
        textAnchor="middle"
        fontSize={12.5}
        fontWeight={active ? 500 : 400}
        fill={active ? T.fg : T.muted}
        style={{ transition: "fill 0.25s ease" }}
      >
        {label}
      </text>
    </>
  );
}

/* Brand marks placed inside the cluster (real Simple Icons + inline OpenAI). */
function ClusterLogos() {
  const cell = (cx: number, cy: number, node: React.ReactNode) => (
    <g transform={`translate(${cx - 10} ${cy - 10})`} style={{ color: T.muted }}>
      {node}
    </g>
  );
  return (
    <g aria-hidden>
      {cell(50, 196, <g transform="scale(0.833)" style={{ color: T.muted }}><path fill="currentColor" d={OPENAI_PATH} /></g>)}
      {cell(94, 196, <SiAnthropic size={20} />)}
      {cell(50, 240, <SiLangchain size={20} />)}
      {cell(94, 240, <SiCrewai size={20} />)}
      {cell(50, 284, <SiVercel size={20} />)}
      <text x={94} y={285} textAnchor="middle" fontSize={11.5} fontWeight={600} fill={T.muted}>
        Li
      </text>
    </g>
  );
}

function FlowDiagram({ reduce }: { reduce: boolean }) {
  const ref = useRef<SVGSVGElement | null>(null);
  const inView = useInView(ref, { margin: "-80px" });
  const [stage, setStage] = useState(-1);

  // Cycle the four stages so each lights briefly, like a pulse passing through warg.
  useEffect(() => {
    if (reduce || !inView) {
      setStage(-1);
      return;
    }
    let n = 0;
    setStage(0);
    const id = setInterval(() => {
      n = (n + 1) % STAGES.length;
      setStage(n);
    }, 760);
    return () => clearInterval(id);
  }, [reduce, inView]);

  const stageX = [108, 244, 396, 548];
  const wargTop = 204;

  return (
    <svg
      ref={ref}
      viewBox="0 0 640 480"
      className="h-auto w-full"
      role="img"
      aria-label="Architecture map: agents and models connect through the warg gateway, which records, intercepts, governs and can reverse every action before it reaches the provider, databases, and payments — writing to an evidence ledger."
    >
      <defs>
        <pattern id="warg-dots" width={16} height={16} patternUnits="userSpaceOnUse">
          <circle cx={1} cy={1} r={0.75} fill={T.borderStrong} opacity={0.3} />
        </pattern>
      </defs>

      {/* dotted-grid background */}
      <rect x={0} y={0} width={640} height={480} fill="url(#warg-dots)" />

      {/* ── connectors + traveling pulses (drawn behind nodes) ── */}
      {/* top: four stages converge down into warg */}
      {stageX.map((cx, i) => (
        <Connector key={`top-${i}`} d={`M ${cx} 63 V 150 H 320 V ${wargTop}`} delay={i * 0.4} reduce={reduce} />
      ))}
      {/* left: agent cluster → gateway → warg */}
      <Connector d="M 124 240 H 262" delay={0.2} reduce={reduce} />
      {/* right: warg → provider / databases / payments */}
      <Connector d="M 378 240 H 462 V 150 H 506" delay={1.1} reduce={reduce} />
      <Connector d="M 378 240 H 506" delay={1.4} reduce={reduce} />
      <Connector d="M 378 240 H 462 V 330 H 506" delay={1.7} reduce={reduce} />
      {/* bottom: warg → evidence ledger */}
      <Connector d="M 320 276 V 412" delay={1.0} reduce={reduce} />

      {/* ── nodes ── */}
      {/* top stage chips */}
      {STAGES.map((s, i) => (
        <NodeG key={s} i={i} reduce={reduce}>
          <Chip cx={stageX[i]!} cy={44} w={108} label={s} active={stage === i} />
        </NodeG>
      ))}

      {/* left: brand cluster + label */}
      <NodeG i={1} reduce={reduce}>
        <rect x={20} y={158} width={104} height={164} rx={14} fill={T.surface} stroke={T.border} />
        <ClusterLogos />
        <text x={72} y={150} textAnchor="middle" fontSize={10.5} fill={T.muted}>
          Agents &amp; models
        </text>
        <text x={193} y={231} textAnchor="middle" fontSize={9.5} fill={T.faint}>
          via gateway
        </text>
      </NodeG>

      {/* right: outputs */}
      <NodeG i={2} reduce={reduce}>
        <Chip cx={566} cy={150} w={120} label="Provider / Tools" />
      </NodeG>
      <NodeG i={3} reduce={reduce}>
        <Chip cx={566} cy={240} w={120} label="Databases" />
      </NodeG>
      <NodeG i={4} reduce={reduce}>
        <Chip cx={566} cy={330} w={120} label="Payments" />
      </NodeG>

      {/* bottom: evidence ledger */}
      <NodeG i={3} reduce={reduce}>
        <Chip cx={320} cy={432} w={156} label="Evidence ledger" />
      </NodeG>

      {/* center: warg — the emphasized dark node */}
      <NodeG i={0} reduce={reduce}>
        <rect x={262} y={204} width={116} height={72} rx={16} fill={T.fg} />
        <rect
          x={262}
          y={204}
          width={116}
          height={72}
          rx={16}
          fill="none"
          stroke="rgb(var(--accent) / 0.5)"
          strokeWidth={1}
        />
        <text x={320} y={246} textAnchor="middle" fontSize={20} fontWeight={500} fontFamily="ui-monospace, monospace">
          <tspan fill={T.accent}>//</tspan>
          <tspan fill="#fff" dx={4}>
            warg
          </tspan>
        </text>
      </NodeG>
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

/* Lock the code window to the tallest tab so curl never shrinks the panel. */
const CODE_LINE_H = 20;
const CODE_PAD_Y = 32;
const CODE_MAX_LINES = Math.max(...Object.values(SNIPPETS).map((s) => s.length));
const CODE_MIN_H = CODE_MAX_LINES * CODE_LINE_H + CODE_PAD_Y;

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

function DiagramPanel({ reduce }: { reduce: boolean }) {
  return (
    <div className="w-full">
      <h3 className="text-[18px] font-medium tracking-[-0.01em] text-foreground">
        Every call runs through warg.
      </h3>
      <p className="mt-2 text-[14px] leading-relaxed text-muted">
        Agents connect in via the gateway. Every action is recorded, intercepted, governed, and
        reversible — before it reaches your tools.
      </p>
      <div className="mt-5 overflow-hidden rounded-xl border border-border bg-card">
        <FlowDiagram reduce={reduce} />
      </div>
    </div>
  );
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

        {/* code — fixed height (tallest tab); content crossfades inside */}
        <div className="relative overflow-x-auto" style={{ minHeight: CODE_MIN_H }}>
          <AnimatePresence initial={false} mode="wait">
            <motion.div
              key={tab}
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: 0.25, ease: EXPO }}
              className="absolute inset-0 overflow-x-auto p-4"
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

        <div className="grid grid-cols-1 xl:grid-cols-2 xl:items-start">
          {/* LEFT — machinery */}
          <motion.div
            variants={item}
            className="border-b border-border pb-10 xl:border-b-0 xl:border-r xl:pb-0 xl:pr-12"
          >
            <DiagramPanel reduce={!!reduce} />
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

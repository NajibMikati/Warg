"use client";

/*
 * Landing SECTION 5 - "Simple on the surface. Accountable underneath."
 *
 * LEFT: a hub-and-spoke architecture diagram on a fixed 500×420 canvas that
 * scales down to fit its column (never up). Agents & models (a 3×3 of real brand
 * marks) connect through the //warg hub; the four stages sit across the top;
 * the world warg acts on (Provider/Tools, Databases, Payments) sits to the
 * right; the hash-chained Event log drops below. ONE pulse travels the graph
 * sequentially - enter (agents→hub), each stage in turn, out to each tool, then
 * a fresh record into the log - and loops. Exactly one pulse is ever on screen;
 * the node it reaches lights up.
 *
 * RIGHT: the one-line integration. OpenAI / Anthropic / curl tabs over a real
 * gateway snippet. Both columns are equal height.
 *
 * Motion: transform/opacity/stroke + color transitions only. Reduced-motion
 * removes the pulse and shows the resolved, static diagram.
 */

import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Check, Copy } from "@phosphor-icons/react";
import { SiGooglegemini, SiMistralai, SiOllama } from "@icons-pack/react-simple-icons";
import { FrameworkMark, LogoLinkOverlay, type FrameworkId } from "@/components/marketing/brand-marks";
import { cn } from "@/lib/utils";

const EXPO = [0.16, 1, 0.3, 1] as const;
const MONO = "var(--font-mono, ui-monospace, SFMono-Regular, Menlo, monospace)";
const GATEWAY = "https://gateway.trywarg.com";

/* Token shorthands for the heavily positioned SVG/box layout. */
const C = {
  fg: "rgb(var(--foreground))",
  secondary: "rgb(var(--secondary-foreground))",
  muted: "rgb(var(--muted-foreground))",
  faint: "rgb(var(--faint-foreground))",
  accent: "rgb(var(--accent))",
  accentWash: "rgb(var(--accent) / 0.10)",
  border: "rgb(var(--border))",
  borderStrong: "rgb(var(--border-strong))",
  card: "rgb(var(--card))",
  surface: "rgb(var(--surface))",
  background: "rgb(var(--background))",
  verified: "rgb(var(--verified))",
};

/* ── Scales a fixed w×h canvas down to fit its container width (never up). ──── */
function Fit({ w, h, children }: { w: number; h: number; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [s, setS] = useState(1);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setS(Math.min(1, e!.contentRect.width / w)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [w]);
  return (
    <div ref={ref} style={{ width: "100%", height: h * s }}>
      <div style={{ width: w, height: h, transform: `scale(${s})`, transformOrigin: "top left" }}>{children}</div>
    </div>
  );
}

/* ── Model marks outside the framework set. Logo Link layers the live color logo
 * over the bundled monochrome mark when the key is set, so these stay consistent
 * with the FrameworkMark neighbors in the same grid. ───────────────────────── */
const EXTRA_DOMAINS: Record<string, string> = {
  googlegemini: "gemini.google.com",
  mistralai: "mistral.ai",
  ollama: "ollama.com",
};
const EXTRA_MARKS: Record<string, (size: number) => React.ReactElement> = {
  googlegemini: (size) => <SiGooglegemini size={size} aria-hidden />,
  mistralai: (size) => <SiMistralai size={size} aria-hidden />,
  ollama: (size) => <SiOllama size={size} aria-hidden />,
};
function Logo({ id }: { id: string }) {
  const extra = EXTRA_MARKS[id];
  if (extra) {
    return (
      <LogoLinkOverlay domain={EXTRA_DOMAINS[id] ?? null} size={17} alt={`${id} logo`}>
        {extra(17)}
      </LogoLinkOverlay>
    );
  }
  return <FrameworkMark id={id as FrameworkId} size={17} />;
}

/* Filled 3×3 of agent/model + framework marks (static). */
const AGENTS = ["openai", "anthropic", "langchain", "langgraph", "crewai", "vercel", "googlegemini", "mistralai", "ollama"];
const STAGES = [
  { k: "Record", sub: "Tamper-evident log" },
  { k: "Intercept", sub: "Block before run" },
  { k: "Govern", sub: "Policies & tiers" },
  { k: "Reverse", sub: "Causal undo" },
];
const TOOLS = [
  { k: "Provider / Tools", sub: "LLMs & APIs" },
  { k: "Databases", sub: "Your data stores" },
  { k: "Payments", sub: "Charges & refunds" },
];
const HASHES = ["7b2e91f0c6a8…", "9f30ab7c1e55…", "c41b08f5a6c2…", "d514c0a7e2b9…"];

/* Every wire, oriented source→destination so the pulse flows outward from the hub. */
const WIRES = [
  "M 156 220 L 198 220", // agents → hub
  "M 250 196 L 250 100", // hub → stage bus
  "M 250 100 L 76 100", // bus → left
  "M 250 100 L 424 100", // bus → right
  "M 76 100 L 76 58", // → Record
  "M 192 100 L 192 58", // → Intercept
  "M 308 100 L 308 58", // → Govern
  "M 424 100 L 424 58", // → Reverse
  "M 302 220 L 325 220", // hub → tools spine
  "M 325 220 L 325 142", // tools spine up
  "M 325 220 L 325 258", // tools spine down
  "M 325 142 L 346 142", // → Provider
  "M 325 200 L 346 200", // → Databases
  "M 325 258 L 346 258", // → Payments
  "M 250 244 L 250 360", // hub → ledger
];

/* One pulse, sequential. The lifecycle advances one beat at a time and loops:
 *   0 enter (agents→hub) · 1–4 each stage · 5–7 each tool · 8 record.
 *
 * The pulse travels at ONE constant speed everywhere - long spokes take longer
 * than short ones, instead of every segment finishing in the same time (which
 * made the dot zip and crawl unevenly). Each beat = travel time + a fixed hold
 * so the node it reaches has a beat to stay lit before the pulse moves on. */
const STAGE_X = [76, 192, 308, 424];
const TOOL_Y = [142, 200, 258];

/* The route the single pulse takes on each beat (source → destination). */
const PULSE_PATHS = [
  "M 156 220 L 198 220",
  `M 250 196 L 250 100 L ${STAGE_X[0]} 100 L ${STAGE_X[0]} 58`,
  `M 250 196 L 250 100 L ${STAGE_X[1]} 100 L ${STAGE_X[1]} 58`,
  `M 250 196 L 250 100 L ${STAGE_X[2]} 100 L ${STAGE_X[2]} 58`,
  `M 250 196 L 250 100 L ${STAGE_X[3]} 100 L ${STAGE_X[3]} 58`,
  `M 302 220 L 325 220 L 325 ${TOOL_Y[0]} L 346 ${TOOL_Y[0]}`,
  `M 302 220 L 325 220 L 325 ${TOOL_Y[1]} L 346 ${TOOL_Y[1]}`,
  `M 302 220 L 325 220 L 325 ${TOOL_Y[2]} L 346 ${TOOL_Y[2]}`,
  "M 250 244 L 250 360",
];

/* Geometric length of a polyline `d` (M then L commands) in user units. */
function polylineLength(d: string): number {
  const n = (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  let len = 0;
  for (let i = 2; i + 1 < n.length; i += 2) len += Math.hypot(n[i]! - n[i - 2]!, n[i + 1]! - n[i - 1]!);
  return len;
}

const PULSE_SPEED = 0.26; // user-units per ms - constant across every segment
const PULSE_HOLD = 360; // ms the reached node stays lit before the next beat
const PULSE_NIB = 16; // visible length of the travelling dash
const PULSE_LEN = PULSE_PATHS.map(polylineLength);
const PULSE_TRAVEL = PULSE_LEN.map((l) => Math.round(l / PULSE_SPEED));
const BEAT_MS = PULSE_TRAVEL.map((t) => t + PULSE_HOLD);

function usePhase(reduce: boolean) {
  const [p, setP] = useState(reduce ? -1 : 0);
  useEffect(() => {
    if (reduce) {
      setP(-1);
      return;
    }
    let i = 0;
    let t: ReturnType<typeof setTimeout>;
    setP(0);
    const go = () => {
      t = setTimeout(() => {
        i = (i + 1) % BEAT_MS.length;
        setP(i);
        go();
      }, BEAT_MS[i]);
    };
    go();
    return () => clearTimeout(t);
  }, [reduce]);
  return p;
}

function Diagram({ reduce }: { reduce: boolean }) {
  const phase = usePhase(reduce);
  const [ln, setLn] = useState(0);
  useEffect(() => {
    if (phase === 8) setLn((n) => n + 1);
  }, [phase]);

  const box: React.CSSProperties = {
    position: "absolute",
    borderRadius: 9,
    border: `1px solid ${C.border}`,
    background: C.card,
    boxSizing: "border-box",
  };
  const stageActive = (i: number) => phase === i + 1;
  const toolActive = (i: number) => phase === i + 5;
  const ledgerActive = phase === 8;
  const hubHot = phase >= 1 && phase <= 7;

  const pulseD = phase >= 0 ? PULSE_PATHS[phase] : null;
  const pulseLen = phase >= 0 ? PULSE_LEN[phase]! : 0;
  const pulseTravel = phase >= 0 ? PULSE_TRAVEL[phase]! : 0;

  return (
    <div style={{ position: "relative", width: 500, height: 420, margin: "0 auto" }}>
      <svg width="500" height="420" style={{ position: "absolute", inset: 0, pointerEvents: "none" }} aria-hidden>
        <g stroke={C.borderStrong} strokeWidth={1.25} strokeDasharray="3 4" fill="none">
          {WIRES.map((d, i) => (
            <path key={i} d={d} />
          ))}
        </g>
        {!reduce && pulseD && (
          <motion.path
            key={phase}
            d={pulseD}
            fill="none"
            stroke={C.accent}
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeDasharray={`${PULSE_NIB} ${pulseLen}`}
            initial={{ strokeDashoffset: pulseLen, opacity: 0 }}
            animate={{ strokeDashoffset: 0, opacity: [0, 1, 1, 0] }}
            transition={{
              strokeDashoffset: { duration: pulseTravel / 1000, ease: "linear" },
              opacity: { duration: pulseTravel / 1000, ease: "linear", times: [0, 0.1, 0.82, 1] },
            }}
          />
        )}
      </svg>

      {/* stages across the top */}
      {STAGES.map((s, i) => {
        const on = stageActive(i);
        return (
          <div
            key={s.k}
            style={{
              ...box,
              left: STAGE_X[i]! - 52,
              top: 8,
              width: 104,
              height: 50,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 2,
              borderColor: on ? "rgb(var(--accent) / 0.5)" : C.border,
              background: on ? C.accentWash : C.card,
              transition: "background-color 0.3s, border-color 0.3s",
            }}
          >
            <span style={{ fontSize: 12.5, fontWeight: 500, color: on ? C.accent : C.secondary, transition: "color 0.3s" }}>{s.k}</span>
            <span style={{ fontSize: 10, color: C.faint }}>{s.sub}</span>
          </div>
        );
      })}

      {/* agents (left) */}
      <div style={{ ...box, left: 6, top: 115, width: 150, height: 190, padding: "12px 12px 10px" }}>
        <div style={{ fontSize: 11, fontWeight: 500, letterSpacing: "0.03em", textTransform: "uppercase", color: C.faint, marginBottom: 10, textAlign: "center" }}>
          Agents &amp; models
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, color: C.secondary }}>
          {AGENTS.map((id) => (
            <div key={id} style={{ height: 34, display: "grid", placeItems: "center", borderRadius: 7, border: `1px solid ${C.border}`, background: C.background }}>
              <Logo id={id} />
            </div>
          ))}
        </div>
        <div style={{ fontSize: 10.5, color: C.faint, marginTop: 10, textAlign: "center" }}>Any framework</div>
      </div>

      {/* hub */}
      <div
        style={{
          position: "absolute",
          left: 198,
          top: 196,
          width: 104,
          height: 48,
          borderRadius: 11,
          background: C.fg,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 2,
          fontFamily: MONO,
          fontSize: 17,
          fontWeight: 600,
          boxShadow: hubHot ? "0 0 0 4px rgb(var(--accent) / 0.22)" : "0 0 0 4px rgb(var(--accent) / 0.08)",
          transition: "box-shadow 0.3s ease",
        }}
      >
        <span style={{ color: C.accent }}>//</span>
        <span style={{ color: "#fff" }}>warg</span>
      </div>

      {/* tools (right) */}
      {TOOLS.map((t, i) => {
        const on = toolActive(i);
        return (
          <div
            key={t.k}
            style={{
              ...box,
              left: 346,
              top: 120 + i * 58,
              width: 148,
              height: 44,
              padding: "0 12px",
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              gap: 2,
              borderColor: on ? "rgb(var(--accent) / 0.5)" : C.border,
              background: on ? C.accentWash : C.card,
              transition: "background-color 0.3s, border-color 0.3s",
            }}
          >
            <span style={{ fontSize: 12.5, fontWeight: 500, color: on ? C.accent : C.secondary, transition: "color 0.3s" }}>{t.k}</span>
            <span style={{ fontSize: 10, color: C.faint }}>{t.sub}</span>
          </div>
        );
      })}

      {/* event log (bottom) */}
      <div
        style={{
          ...box,
          left: 168,
          top: 358,
          width: 164,
          height: 54,
          padding: "0 14px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          gap: 3,
          borderColor: ledgerActive ? "rgb(var(--verified) / 0.5)" : C.border,
          transition: "border-color 0.3s",
        }}
      >
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 500, color: C.secondary }}>
          <span style={{ width: 6, height: 6, borderRadius: 9999, background: C.verified }} />
          Event log
        </span>
        <motion.code
          key={ln}
          initial={!reduce && ln > 0 ? { opacity: 0, y: -6 } : false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: EXPO }}
          style={{ fontSize: 10.5, fontFamily: MONO, color: C.faint, paddingLeft: 12 }}
        >
          + {HASHES[ln % HASHES.length]}
        </motion.code>
      </div>
    </div>
  );
}

/* ── Code panel ────────────────────────────────────────────────────────────── */

const SNIPPETS: Record<string, string> = {
  OpenAI: `from openai import OpenAI

client = OpenAI(
    base_url="${GATEWAY}/v1",  # the only change
    api_key="warg_sk_live_…",                    # your warg key
)

client.chat.completions.create(
    model="gpt-4o-mini",
    messages=[{"role": "user", "content": "hi"}],
    extra_headers={"x-warg-agent-id": "support-bot"},
)`,
  Anthropic: `from anthropic import Anthropic

client = Anthropic(
    base_url="${GATEWAY}/anthropic",  # the only change
    api_key="warg_sk_live_…",                          # your warg key
)

client.messages.create(
    model="claude-sonnet-4",
    max_tokens=256,
    messages=[{"role": "user", "content": "hi"}],
    extra_headers={"x-warg-agent-id": "support-bot"},
)`,
  curl: `curl ${GATEWAY}/v1/chat/completions \\
  -H "Authorization: Bearer warg_sk_live_…" \\
  -H "x-warg-agent-id: support-bot" \\
  -d '{
    "model": "gpt-4o-mini",
    "messages": [{"role": "user", "content": "hi"}]
  }'`,
};

function CodePanel() {
  const [tab, setTab] = useState<keyof typeof SNIPPETS>("OpenAI");
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(SNIPPETS[tab]!);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {}
  };

  return (
    <div className="flex flex-1 flex-col overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex h-10 flex-none items-center border-b border-border bg-surface px-2">
        {Object.keys(SNIPPETS).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            aria-pressed={tab === k}
            className={cn(
              "h-10 border-b-2 px-3 text-[13px] outline-none transition-colors focus-visible:text-foreground",
              tab === k ? "border-accent font-medium text-foreground" : "border-transparent font-normal text-muted hover:text-foreground",
            )}
          >
            {k}
          </button>
        ))}
        <span className="flex-1" />
        <button
          type="button"
          onClick={copy}
          className="mr-1 inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[12px] text-faint outline-none transition-colors hover:text-foreground focus-visible:text-foreground"
        >
          {copied ? <Check size={13} weight="bold" /> : <Copy size={13} />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre
        className="m-0 flex-1 overflow-x-auto bg-card px-5 py-[18px] text-secondary"
        style={{ font: `400 12.5px/1.7 ${MONO}`, tabSize: 2 }}
      >
        {SNIPPETS[tab]}
      </pre>
    </div>
  );
}

/* ── Column + Section ──────────────────────────────────────────────────────── */

function Column({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <div className="flex h-full flex-col">
      <h3 className="mb-1.5 text-[19px] font-medium tracking-[-0.01em] text-foreground">{title}</h3>
      <p className="mb-5 min-h-[44px] text-[14px] leading-relaxed text-muted">{sub}</p>
      {children}
    </div>
  );
}

function useIsNarrow(bp = 820) {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${bp}px)`);
    const update = () => setNarrow(mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, [bp]);
  return narrow;
}

export function HowItWorks() {
  const reduce = useReducedMotion();
  const narrow = useIsNarrow();

  return (
    <section className="bg-background px-6 py-14 sm:py-20">
      <div className="mx-auto max-w-6xl">
        <h2
          className="mb-12 text-center tracking-[-0.02em] text-foreground"
          style={{ fontWeight: 400, fontSize: "clamp(1.75rem, 3.4vw, 2.6rem)", lineHeight: 1.12 }}
        >
          Simple on the surface. <span className="text-muted">Accountable underneath.</span>
        </h2>

        <div
          className="grid items-stretch"
          style={{ gridTemplateColumns: narrow ? "1fr" : "1fr 1fr", gap: narrow ? 36 : 28 }}
        >
          <Column
            title="Every call runs through warg."
            sub="Agents connect through the gateway. Every action is recorded, intercepted, governed, and reversible before it ever reaches your tools."
          >
            <div className="flex flex-1 items-center justify-center overflow-hidden rounded-xl border border-border bg-surface p-3.5 sm:p-5">
              <Fit w={500} h={420}>
                <Diagram reduce={!!reduce} />
              </Fit>
            </div>
          </Column>

          <Column
            title="One line in. Full accountability."
            sub="Point your agent's base URL at warg. Your code, your provider, and your responses stay exactly the same."
          >
            <CodePanel />
            <p className="mt-4 text-[13px] text-faint">Works with the OpenAI and Anthropic SDKs, curl, and any HTTP client.</p>
          </Column>
        </div>
      </div>
    </section>
  );
}

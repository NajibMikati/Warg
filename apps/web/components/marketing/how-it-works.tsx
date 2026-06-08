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
 * Motion (Emil): logo tiles crossfade together on a shared 5s beat (opacity only);
 * pulses travel dotted connectors (linear, varied delays/speeds); destination
 * labels crossfade (opacity only). Transform/opacity/stroke only.
 * Reduced-motion: static logos, fixed labels, no pulses or crossfades.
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
import {
  SiAnthropic,
  SiLangchain,
  SiLanggraph,
  SiCrewai,
  SiVercel,
  SiPydantic,
} from "@icons-pack/react-simple-icons";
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

const STAGE_NODES = [
  { label: "Record", caption: "Tamper-evident log" },
  { label: "Intercept", caption: "Block before run" },
  { label: "Govern", caption: "Policies & tiers" },
  { label: "Reverse", caption: "Causal undo" },
] as const;
const DASH = 0.18;
const LOGO_CYCLE_MS = 5000;
const CHIP_H = 36;
const CHIP_PAD = 28;
const CAPTION_GAP = 12;

/* Warg-relevant destinations — not third-party brand names. */
const PROVIDER_LABELS = ["Provider / Tools", "LLM APIs", "SaaS tools"] as const;
const DATABASE_LABELS = ["Databases", "Postgres", "Webhooks"] as const;
const PROVIDER_CAPTION = "LLMs & APIs";
const DATABASE_CAPTION = "Your data stores";
const PAYMENTS_CAPTION = "Charges & refunds";
const EVIDENCE_CAPTION = "Hash-chain proof";
const CLUSTER_CAPTION = "Any framework";
const WARG_CAPTION = "Accountability layer";

/* Six tiles, each offset in the pool so every logo is visible at once. */
const LOGO_OFFSETS = [0, 2, 4, 1, 3, 5] as const;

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

const ICON = 18;

type LogoDef = { id: string; mark: React.ReactNode };

function OpenAIMark({ size = ICON }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d={OPENAI_PATH} />
    </svg>
  );
}

const LOGO_POOL: LogoDef[] = [
  { id: "openai", mark: <OpenAIMark /> },
  { id: "anthropic", mark: <SiAnthropic size={ICON} aria-hidden /> },
  { id: "langchain", mark: <SiLangchain size={ICON} aria-hidden /> },
  { id: "langgraph", mark: <SiLanggraph size={ICON} aria-hidden /> },
  { id: "crewai", mark: <SiCrewai size={ICON} aria-hidden /> },
  { id: "vercel", mark: <SiVercel size={ICON} aria-hidden /> },
  { id: "pydantic", mark: <SiPydantic size={ICON} aria-hidden /> },
];

/* Fit chip width to label — prevents overflow into connectors. */
function chipW(label: string) {
  return Math.max(76, Math.ceil(label.length * 6.8) + CHIP_PAD);
}

function chipWMax(labels: readonly string[]) {
  return Math.max(...labels.map(chipW));
}

/* Dotted elbow connector + bright pulse (varied delay + duration so nothing syncs). */
function Connector({
  d,
  delay,
  duration,
  reduce,
}: {
  d: string;
  delay: number;
  duration: number;
  reduce: boolean;
}) {
  return (
    <>
      <path
        d={d}
        fill="none"
        stroke={T.borderStrong}
        strokeWidth={1.5}
        strokeDasharray="1.5 5"
        strokeLinecap="round"
        opacity={0.7}
      />
      {!reduce && (
        <motion.path
          d={d}
          fill="none"
          stroke={T.accent}
          strokeWidth={2}
          opacity={0.9}
          strokeLinecap="round"
          pathLength={DASH}
          initial={{ pathOffset: 0 }}
          animate={{ pathOffset: 1 }}
          transition={{ duration, ease: "linear", repeat: Infinity, delay }}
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
  return (
    <>
      <rect
        x={cx - w / 2}
        y={cy - CHIP_H / 2}
        width={w}
        height={CHIP_H}
        rx={9}
        fill={active ? T.surface : T.card}
        stroke={active ? "rgb(var(--accent) / 0.45)" : T.border}
        style={{ transition: "fill 0.25s ease, stroke 0.25s ease" }}
      />
      <foreignObject x={cx - w / 2} y={cy - CHIP_H / 2} width={w} height={CHIP_H}>
        <div className="flex h-full w-full items-center justify-center px-2">
          <span
            className="whitespace-nowrap text-[12px] font-medium leading-none"
            style={{
              color: active ? "rgb(var(--foreground))" : "rgb(var(--muted-foreground))",
              transition: "color 0.25s ease",
            }}
          >
            {label}
          </span>
        </div>
      </foreignObject>
    </>
  );
}

function NodeCaption({ cx, y, text }: { cx: number; y: number; text: string }) {
  return (
    <text
      x={cx}
      y={y}
      textAnchor="middle"
      fontSize={9}
      fill={T.faint}
      fontFamily="ui-sans-serif, system-ui, sans-serif"
    >
      {text}
    </text>
  );
}

/* Outer destination chips cycle labels (Stripe ERP→CRM treatment). */
function CyclingChip({
  cx,
  cy,
  w,
  labels,
  reduce,
  active,
  cycleMs,
}: {
  cx: number;
  cy: number;
  w: number;
  labels: readonly string[];
  reduce: boolean;
  active: boolean;
  cycleMs: number;
}) {
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    if (reduce || !active) return;
    const id = setInterval(() => setIdx((i) => (i + 1) % labels.length), cycleMs);
    return () => clearInterval(id);
  }, [reduce, active, labels.length, cycleMs]);

  const label = labels[idx]!;

  return (
    <>
      <rect
        x={cx - w / 2}
        y={cy - CHIP_H / 2}
        width={w}
        height={CHIP_H}
        rx={9}
        fill={T.card}
        stroke={T.border}
      />
      <foreignObject x={cx - w / 2} y={cy - CHIP_H / 2} width={w} height={CHIP_H}>
        <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-2">
          <AnimatePresence initial={false} mode="wait">
            <motion.span
              key={label}
              initial={reduce ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={reduce ? undefined : { opacity: 0 }}
              transition={{ duration: 0.35, ease: EXPO }}
              className="absolute whitespace-nowrap text-[12px] font-medium leading-none text-foreground"
            >
              {label}
            </motion.span>
          </AnimatePresence>
        </div>
      </foreignObject>
    </>
  );
}

function LogoTile({
  offset,
  step,
  reduce,
}: {
  offset: number;
  step: number;
  reduce: boolean;
}) {
  const idx = (offset + step) % LOGO_POOL.length;
  const mark = LOGO_POOL[idx]!.mark;

  if (reduce) {
    return (
      <div className="grid h-full w-full place-items-center rounded-lg border border-border bg-card text-muted">
        {LOGO_POOL[offset % LOGO_POOL.length]!.mark}
      </div>
    );
  }

  return (
    <div className="relative grid h-full w-full place-items-center overflow-hidden rounded-lg border border-border bg-card text-muted">
      <AnimatePresence mode="wait">
        <motion.div
          key={idx}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35, ease: EXPO }}
          className="grid place-items-center"
        >
          {mark}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

/* All tiles advance on the same beat — calm, synchronized crossfade. */
function LogoGrid({ reduce, active }: { reduce: boolean; active: boolean }) {
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (reduce || !active) return;
    const id = setInterval(() => setStep((s) => s + 1), LOGO_CYCLE_MS);
    return () => clearInterval(id);
  }, [reduce, active]);

  return (
    <div className="grid h-full w-full grid-cols-2 gap-2 p-2.5" aria-hidden>
      {LOGO_OFFSETS.map((offset, i) => (
        <LogoTile key={i} offset={offset} step={step} reduce={reduce} />
      ))}
    </div>
  );
}

function FlowDiagram({ reduce }: { reduce: boolean }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const inView = useInView(ref, { margin: "-80px" });
  const [stage, setStage] = useState(-1);

  // Stage nodes light in sequence as pulses flow through warg.
  useEffect(() => {
    if (reduce || !inView) {
      setStage(-1);
      return;
    }
    let n = 0;
    setStage(0);
    const id = setInterval(() => {
      n = (n + 1) % STAGE_NODES.length;
      setStage(n);
    }, 1100);
    return () => clearInterval(id);
  }, [reduce, inView]);

  /* Layout constants — connectors attach to node EDGES, not through text. */
  const cluster = { x: 20, y: 158, w: 104, h: 164 };
  const clusterRight = cluster.x + cluster.w;
  const clusterMidY = cluster.y + cluster.h / 2;

  const warg = { x: 262, y: 204, w: 116, h: 72 };
  const wargCx = warg.x + warg.w / 2;
  const wargTop = warg.y;
  const wargBottom = warg.y + warg.h;
  const wargRight = warg.x + warg.w;

  const stageY = 44;
  const stageBottom = stageY + CHIP_H / 2;
  const stageXs = STAGE_NODES.map((s) => {
    const w = chipW(s.label);
    return { ...s, w, cx: 0 };
  });
  // distribute top stages evenly
  const stageTotalW = stageXs.reduce((a, s) => a + s.w, 0) + 24 * (stageXs.length - 1);
  let sx = (640 - stageTotalW) / 2;
  stageXs.forEach((s) => {
    s.cx = sx + s.w / 2;
    sx += s.w + 24;
  });

  const rightX = 618; // right edge anchor — chips grow leftward
  const providerW = chipWMax(PROVIDER_LABELS);
  const databaseW = chipWMax(DATABASE_LABELS);
  const paymentsW = chipW("Payments");
  const evidenceW = chipW("Evidence ledger");

  const providerCx = rightX - providerW / 2;
  const databaseCx = rightX - databaseW / 2;
  const paymentsCx = rightX - paymentsW / 2;
  const providerLeft = rightX - providerW;
  const databaseLeft = rightX - databaseW;
  const paymentsLeft = rightX - paymentsW;

  const providerY = 150;
  const databaseY = 240;
  const paymentsY = 330;
  const evidenceY = 418;
  const evidenceCx = wargCx;

  const wargMidY = warg.y + warg.h / 2;
  const railX = 432;
  const stageSpineY = 118;
  const stageLeft = stageXs[0]!.cx;
  const stageRight = stageXs[stageXs.length - 1]!.cx;

  return (
    <div ref={ref} className="relative w-full" style={{ aspectRatio: "640 / 500" }}>
      <svg
        viewBox="0 0 640 500"
        className="absolute inset-0 h-full w-full"
        role="img"
        aria-label="Architecture map: agents and models connect through the warg gateway, which records, intercepts, governs and can reverse every action before it reaches providers, databases, and payments — writing to an evidence ledger."
      >
        <defs>
          <pattern id="warg-dots" width={16} height={16} patternUnits="userSpaceOnUse">
            <circle cx={1} cy={1} r={0.75} fill={T.borderStrong} opacity={0.3} />
          </pattern>
        </defs>

        <rect x={0} y={0} width={640} height={500} fill="url(#warg-dots)" />

        {/* stage spine — drops to one bus, one trunk into warg (no spaghetti) */}
        <path
          d={`M ${stageLeft} ${stageSpineY} H ${stageRight}`}
          fill="none"
          stroke={T.borderStrong}
          strokeWidth={1.5}
          strokeDasharray="1.5 5"
          strokeLinecap="round"
          opacity={0.55}
        />
        {stageXs.map((s) => (
          <path
            key={`drop-${s.label}`}
            d={`M ${s.cx} ${stageBottom} V ${stageSpineY}`}
            fill="none"
            stroke={T.borderStrong}
            strokeWidth={1.5}
            strokeDasharray="1.5 5"
            strokeLinecap="round"
            opacity={0.55}
          />
        ))}
        <Connector
          d={`M ${wargCx} ${stageSpineY} V ${wargTop}`}
          delay={0.2}
          duration={3.0}
          reduce={reduce}
        />

        {/* agents in — clean horizontal */}
        <Connector
          d={`M ${clusterRight} ${clusterMidY} H ${warg.x}`}
          delay={0.6}
          duration={3.2}
          reduce={reduce}
        />

        {/* destinations out — each exits a different point on warg's right edge */}
        <Connector
          d={`M ${wargRight} ${warg.y + 22} H ${railX} V ${providerY} H ${providerLeft}`}
          delay={1.0}
          duration={3.3}
          reduce={reduce}
        />
        <Connector
          d={`M ${wargRight} ${wargMidY} H ${databaseLeft}`}
          delay={1.45}
          duration={2.9}
          reduce={reduce}
        />
        <Connector
          d={`M ${wargRight} ${wargBottom - 22} H ${railX} V ${paymentsY} H ${paymentsLeft}`}
          delay={1.85}
          duration={3.5}
          reduce={reduce}
        />

        <Connector
          d={`M ${wargCx} ${wargBottom} V ${evidenceY - CHIP_H / 2}`}
          delay={0.85}
          duration={3.1}
          reduce={reduce}
        />

        {/* top stage chips — fixed labels + captions */}
        {stageXs.map((s, i) => (
          <NodeG key={s.label} i={i} reduce={reduce}>
            <Chip cx={s.cx} cy={stageY} w={s.w} label={s.label} active={stage === i} />
            <NodeCaption cx={s.cx} y={stageY + CHIP_H / 2 + CAPTION_GAP} text={s.caption} />
          </NodeG>
        ))}

        {/* left cluster frame */}
        <NodeG i={1} reduce={reduce}>
          <rect
            x={cluster.x}
            y={cluster.y}
            width={cluster.w}
            height={cluster.h}
            rx={14}
            fill={T.surface}
            stroke={T.border}
          />
          <text x={cluster.x + cluster.w / 2} y={cluster.y - 8} textAnchor="middle" fontSize={10.5} fill={T.muted}>
            Agents &amp; models
          </text>
          <NodeCaption
            cx={cluster.x + cluster.w / 2}
            y={cluster.y + cluster.h + CAPTION_GAP}
            text={CLUSTER_CAPTION}
          />
        </NodeG>

        {/* right destinations — two cycle, one fixed */}
        <NodeG i={2} reduce={reduce}>
          <CyclingChip
            cx={providerCx}
            cy={providerY}
            w={providerW}
            labels={PROVIDER_LABELS}
            reduce={reduce}
            active={inView}
            cycleMs={LOGO_CYCLE_MS}
          />
          <NodeCaption cx={providerCx} y={providerY + CHIP_H / 2 + CAPTION_GAP} text={PROVIDER_CAPTION} />
        </NodeG>
        <NodeG i={3} reduce={reduce}>
          <CyclingChip
            cx={databaseCx}
            cy={databaseY}
            w={databaseW}
            labels={DATABASE_LABELS}
            reduce={reduce}
            active={inView}
            cycleMs={LOGO_CYCLE_MS}
          />
          <NodeCaption cx={databaseCx} y={databaseY + CHIP_H / 2 + CAPTION_GAP} text={DATABASE_CAPTION} />
        </NodeG>
        <NodeG i={4} reduce={reduce}>
          <Chip cx={paymentsCx} cy={paymentsY} w={paymentsW} label="Payments" />
          <NodeCaption cx={paymentsCx} y={paymentsY + CHIP_H / 2 + CAPTION_GAP} text={PAYMENTS_CAPTION} />
        </NodeG>

        <NodeG i={5} reduce={reduce}>
          <Chip cx={evidenceCx} cy={evidenceY} w={evidenceW} label="Evidence ledger" />
          <NodeCaption cx={evidenceCx} y={evidenceY + CHIP_H / 2 + CAPTION_GAP} text={EVIDENCE_CAPTION} />
        </NodeG>

        {/* center warg node */}
        <NodeG i={0} reduce={reduce}>
          <rect x={warg.x} y={warg.y} width={warg.w} height={warg.h} rx={16} fill={T.fg} />
          <rect
            x={warg.x}
            y={warg.y}
            width={warg.w}
            height={warg.h}
            rx={16}
            fill="none"
            stroke="rgb(var(--accent) / 0.45)"
            strokeWidth={1}
          />
          <text
            x={wargCx}
            y={warg.y + warg.h / 2 + 6}
            textAnchor="middle"
            fontSize={19}
            fontWeight={500}
            fontFamily="ui-monospace, monospace"
          >
            <tspan fill={T.accent}>//</tspan>
            <tspan fill="#fff" dx={4}>
              warg
            </tspan>
          </text>
          <NodeCaption cx={wargCx} y={wargBottom + CAPTION_GAP} text={WARG_CAPTION} />
        </NodeG>
      </svg>

      {/* logo tiles — HTML overlay for crisp brand marks */}
      <div
        className="pointer-events-none absolute"
        style={{
          left: `${(cluster.x / 640) * 100}%`,
          top: `${(cluster.y / 500) * 100}%`,
          width: `${(cluster.w / 640) * 100}%`,
          height: `${(cluster.h / 500) * 100}%`,
        }}
      >
        <LogoGrid reduce={reduce} active={inView} />
      </div>
    </div>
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

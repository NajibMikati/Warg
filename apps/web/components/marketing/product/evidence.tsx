"use client";

/*
 * EVIDENCE SECTION — the "under the feed" trio, given product texture.
 *
 * Three cards, each with a small, real-looking console artifact on top (a hash
 * chain, a redaction diff, a fail-safe capture flow) rather than a flat icon.
 * The artifacts are static (no layout shift); only the cards fade in on scroll.
 */

import { motion, useReducedMotion } from "framer-motion";
import { SealCheck, EyeSlash, Lightning, ArrowRight } from "@phosphor-icons/react";
import { EXPO, Eyebrow, SectionHeading } from "./primitives";

export function EvidenceSection() {
  const reduce = useReducedMotion();
  return (
    <section className="px-5 py-20 sm:py-28">
      <div className="mx-auto max-w-6xl">
        <div className="max-w-2xl">
          <Eyebrow icon={SealCheck}>Under the feed</Eyebrow>
          <SectionHeading className="mt-4">
            Evidence first, <span className="text-muted">by construction.</span>
          </SectionHeading>
          <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-muted sm:text-[16px]">
            The feed is not a log you have to trust. Every row is sealed, redacted, and captured
            off the agent&apos;s critical path, so the record holds up on its own.
          </p>
        </div>

        <motion.div
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: "-100px" }}
          variants={{ hidden: {}, show: { transition: { staggerChildren: 0.08 } } }}
          className="mt-12 grid gap-4 lg:grid-cols-3"
        >
          <Card
            reduce={reduce}
            icon={<SealCheck size={16} className="text-accent" />}
            title="Hash-chained"
            desc="Each event's SHA-256 binds the one before it, so any edit, reorder, or deletion breaks the chain and is obvious."
            visual={<ChainVisual />}
          />
          <Card
            reduce={reduce}
            icon={<EyeSlash size={16} className="text-accent" />}
            title="Redacted at capture"
            desc="Cards, secrets, and custom patterns are redacted before hashing. Only the redacted form is ever stored."
            visual={<RedactionVisual />}
          />
          <Card
            reduce={reduce}
            icon={<Lightning size={16} className="text-accent" />}
            title="Fail-safe capture"
            desc="Recording is async and never throws into your agent's path. Capture can never slow or break a run."
            visual={<FailSafeVisual />}
          />
        </motion.div>
      </div>
    </section>
  );
}

function Card({
  reduce,
  icon,
  title,
  desc,
  visual,
}: {
  reduce: boolean | null;
  icon: React.ReactNode;
  title: string;
  desc: string;
  visual: React.ReactNode;
}) {
  return (
    <motion.div
      variants={{
        hidden: reduce ? { opacity: 0 } : { opacity: 0, y: 14 },
        show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EXPO } },
      }}
      className="flex flex-col overflow-hidden rounded-xl border border-border bg-card"
    >
      {/* Artifact */}
      <div className="h-[148px] overflow-hidden border-b border-border bg-background p-3.5">{visual}</div>
      {/* Copy */}
      <div className="p-5">
        <div className="flex items-center gap-2">
          {icon}
          <h3 className="text-[15px] font-medium tracking-[-0.01em] text-foreground">{title}</h3>
        </div>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">{desc}</p>
      </div>
    </motion.div>
  );
}

/* ── Artifacts ─────────────────────────────────────────────────────────────*/

/* A 3-link hash chain: each node carries its own hash and points back at the
 * previous one's, connected by a rail — the tamper-evident structure, drawn. */
function ChainVisual() {
  const nodes = [
    { id: "evt_8a47", hash: "9f4c…2a17", prev: "7b20…9de1" },
    { id: "evt_8a46", hash: "7b20…9de1", prev: "41ab…0c62" },
    { id: "evt_8a45", hash: "41ab…0c62", prev: "c0de…11f4" },
  ];
  return (
    <div className="flex h-full flex-col justify-center">
      {nodes.map((n, i) => (
        <div key={n.id} className="flex items-stretch gap-2.5">
          <div className="flex w-2.5 flex-col items-center">
            <span className="mt-[5px] h-2 w-2 shrink-0 rounded-full border border-verified/50 bg-verified/20" />
            {i < nodes.length - 1 && <span className="w-px flex-1 bg-border" />}
          </div>
          <div className={i < nodes.length - 1 ? "pb-2.5" : ""}>
            <div className="flex items-center gap-1.5 font-mono text-[11px] leading-none">
              <span className="text-secondary">{n.id}</span>
              <span className="text-muted">sha256 {n.hash}</span>
            </div>
            <div className="mt-1 font-mono text-[10px] leading-none text-faint">↳ prev {n.prev}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

/* A redaction diff: the raw value struck out, the stored (redacted) value below
 * it — what the gateway hashes and persists. */
function RedactionVisual() {
  return (
    <div className="flex h-full flex-col justify-center gap-2 font-mono text-[11px]">
      <div className="rounded-md border border-border bg-card px-2.5 py-1.5">
        <span className="text-faint">&quot;card&quot;: </span>
        <span className="text-tampered/80 line-through decoration-tampered/40">
          &quot;4242 4242 4242 4242&quot;
        </span>
      </div>
      <div className="flex items-center gap-1.5 pl-1 text-[10px] text-muted">
        <EyeSlash size={12} /> redacted before hashing
      </div>
      <div className="rounded-md border border-verified/30 bg-verified/[0.06] px-2.5 py-1.5">
        <span className="text-faint">&quot;card&quot;: </span>
        <span className="text-foreground">&quot;•••• •••• •••• 4242&quot;</span>
      </div>
    </div>
  );
}

/* Fail-safe capture: the agent's call runs straight through; recording branches
 * off async, so it can never block or break the run. */
function FailSafeVisual() {
  return (
    <div className="flex h-full flex-col justify-center gap-3.5">
      <Lane label="runs" tone="muted">
        <Chip>agent</Chip>
        <Connector tone="muted" />
        <Chip>tool</Chip>
      </Lane>
      <Lane label="records · async" tone="accent">
        <Chip>agent</Chip>
        <Connector tone="accent" dashed />
        <Chip accent>warg</Chip>
      </Lane>
    </div>
  );
}

function Lane({
  label,
  tone,
  children,
}: {
  label: string;
  tone: "muted" | "accent";
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-2">
      {children}
      <span
        className={
          tone === "accent"
            ? "ml-0.5 text-[9.5px] font-medium uppercase tracking-[0.06em] text-accent"
            : "ml-0.5 text-[9.5px] font-medium uppercase tracking-[0.06em] text-faint"
        }
      >
        {label}
      </span>
    </div>
  );
}

function Chip({ children, accent }: { children: React.ReactNode; accent?: boolean }) {
  return (
    <span
      className={
        accent
          ? "inline-flex items-center rounded-md border border-accent/30 bg-accent/[0.08] px-2 py-1 font-mono text-[11px] text-accent"
          : "inline-flex items-center rounded-md border border-border bg-card px-2 py-1 font-mono text-[11px] text-secondary"
      }
    >
      {children}
    </span>
  );
}

function Connector({ tone, dashed }: { tone: "muted" | "accent"; dashed?: boolean }) {
  const color = tone === "accent" ? "rgb(var(--accent) / 0.45)" : "rgb(var(--border-strong))";
  return (
    <span className="relative flex flex-1 items-center">
      <span
        className="h-px flex-1"
        style={
          dashed
            ? { backgroundImage: `linear-gradient(to right, ${color} 0 4px, transparent 4px 8px)`, backgroundSize: "8px 1px" }
            : { backgroundColor: color }
        }
      />
      <ArrowRight
        size={11}
        weight="bold"
        className={tone === "accent" ? "-ml-0.5 text-accent/70" : "-ml-0.5 text-border-strong"}
      />
    </span>
  );
}

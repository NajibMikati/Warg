"use client";

/*
 * Landing SECTION 6 - the security / trust bar.
 *
 * Supabase's security-bar format, on warg's identity: one clean horizontal band
 * (hairline top + bottom border) with a statement + "More on Security" link on
 * the left and a row of certification badges on the right. warg isn't certified
 * yet, so each badge carries a small clock icon to the right - minimal, muted,
 * honest roadmap signal without shouting "coming soon."
 */

import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight } from "@phosphor-icons/react";

const EXPO = [0.16, 1, 0.3, 1] as const;

const CERTS = ["SOC 2 Type II", "ISO 27001", "GDPR"] as const;

function CertBadge({ name }: { name: string }) {
  // Honest roadmap signal in plain words — no ambiguous clock glyphs.
  return (
    <div className="inline-flex items-baseline gap-1.5 whitespace-nowrap">
      <span className="text-[13.5px] text-foreground">{name}</span>
      <span className="text-[11.5px] text-faint">soon</span>
    </div>
  );
}

export function Section6_TrustBar() {
  const reduce = useReducedMotion();

  return (
    <section className="border-y border-border">
      <motion.div
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: 10 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-80px" }}
        transition={{ duration: 0.5, ease: EXPO }}
        className="mx-auto flex max-w-6xl flex-col gap-x-10 gap-y-6 px-5 py-7 sm:py-8 lg:flex-row lg:items-center lg:justify-between"
      >
        {/* Left - statement + link */}
        <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-4">
          <span className="text-[15px] font-medium tracking-[-0.01em] text-foreground">
            We protect your data.
          </span>
          <a
            href="/security"
            className="inline-flex items-center gap-1 text-[13.5px] font-medium text-foreground outline-none transition-opacity duration-150 hover:opacity-80 focus-visible:underline"
          >
            More on Security
            <ArrowRight size={14} weight="bold" />
          </a>
        </div>

        {/* Right - certification badges */}
        <div className="flex flex-wrap items-center gap-x-7 gap-y-3">
          {CERTS.map((name) => (
            <CertBadge key={name} name={name} />
          ))}
        </div>
      </motion.div>
    </section>
  );
}

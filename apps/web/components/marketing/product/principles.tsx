"use client";

/*
 * PRINCIPLE GRID - the reusable closing trio for product pages (the same shape
 * Monitor's EvidenceSection uses). Each card carries a small artifact on top
 * (a real-looking console fragment) rather than a flat icon, so the closer has
 * product texture. Static artifacts - only the cards fade in on scroll.
 */

import { motion, useReducedMotion } from "framer-motion";
import type { Icon as PhosphorIcon } from "@phosphor-icons/react";
import { EXPO, Eyebrow, SectionHeading } from "./primitives";

export type Principle = {
  icon: PhosphorIcon;
  title: string;
  desc: string;
  visual: React.ReactNode;
};

export function PrincipleGrid({
  eyebrow,
  eyebrowIcon,
  title,
  intro,
  items,
}: {
  eyebrow: string;
  eyebrowIcon?: PhosphorIcon;
  title: React.ReactNode;
  intro: React.ReactNode;
  items: Principle[];
}) {
  const reduce = useReducedMotion();
  return (
    <section className="px-5 py-20 sm:py-28">
      <div className="mx-auto max-w-6xl">
        <div className="max-w-2xl">
          <Eyebrow icon={eyebrowIcon}>{eyebrow}</Eyebrow>
          <SectionHeading className="mt-4">{title}</SectionHeading>
          <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-muted sm:text-[16px]">{intro}</p>
        </div>

        <motion.div
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: "-100px" }}
          variants={{ hidden: {}, show: { transition: { staggerChildren: 0.08 } } }}
          className="mt-12 grid gap-4 lg:grid-cols-3"
        >
          {items.map((it) => {
            const Icon = it.icon;
            return (
              <motion.div
                key={it.title}
                variants={{
                  hidden: reduce ? { opacity: 0 } : { opacity: 0, y: 14 },
                  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EXPO } },
                }}
                className="flex flex-col overflow-hidden rounded-xl border border-border bg-card"
              >
                <div className="h-[148px] overflow-hidden border-b border-border bg-background p-3.5">{it.visual}</div>
                <div className="p-5">
                  <div className="flex items-center gap-2">
                    <Icon size={16} className="text-accent" />
                    <h3 className="text-[15px] font-medium tracking-[-0.01em] text-foreground">{it.title}</h3>
                  </div>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">{it.desc}</p>
                </div>
              </motion.div>
            );
          })}
        </motion.div>
      </div>
    </section>
  );
}

"use client";

/*
 * Landing SECTION 7 - final CTA band + footer.
 *
 * Part A: a calm, centered closing push (headline + subhead + two CTAs) sitting
 * above the footer, separated by a hairline.
 * Part B: Supabase-style footer - a logo/tagline/socials block on the left and
 * Product / Developers / Company / Legal nav columns on the right, then a bottom
 * bar with the copyright.
 *
 * warg identity: light, indigo accent only on the primary CTA + link hovers,
 * weight restraint (400 default; 500 only on headers/buttons), depth from
 * hairline borders. Emil restraint - the CTA gets a subtle fade-in; the footer
 * itself is static.
 */

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { XLogo, LinkedinLogo, ArrowRight } from "@phosphor-icons/react";
import { CascadeText } from "@/components/marketing/landing/demo-kit";
import { DASHBOARD_URL } from "@/lib/site";

const EXPO = [0.16, 1, 0.3, 1] as const;
const CONSOLE = `${DASHBOARD_URL}/console`;

type FooterLink = { label: string; href: string };
type FooterColumn = { heading: string; links: FooterLink[] };

const COLUMNS: FooterColumn[] = [
  {
    heading: "Product",
    links: [
      { label: "Monitor", href: "/product/monitor" },
      { label: "Governance", href: "/product/governance" },
      { label: "Reversibility", href: "/product/reversibility" },
      { label: "Integrity", href: "/product/integrity" },
      { label: "Pricing", href: "/pricing" },
    ],
  },
  {
    heading: "Developers",
    links: [
      { label: "Docs", href: "/docs" },
      { label: "API reference", href: "/docs/api-reference" },
      { label: "Quickstart", href: "/docs/quickstart" },
      { label: "Gateway", href: "/docs/gateway" },
      { label: "SDK", href: "/docs/sdk" },
      { label: "Changelog", href: "/changelog" },
    ],
  },
  {
    heading: "Company",
    links: [
      { label: "Blog", href: "/blog" },
      { label: "Support", href: "/support" },
      { label: "System status", href: "/status" },
      { label: "Careers", href: "/careers" },
      { label: "Contact", href: "/contact" },
    ],
  },
  {
    heading: "Legal",
    links: [
      { label: "Privacy Policy", href: "/privacy" },
      { label: "Terms of Service", href: "/terms" },
      { label: "Security", href: "/security" },
    ],
  },
];

/**
 * Per-page closing CTA copy. Attio keeps one global footer but tailors the
 * closing line per product surface; we do the same so the four pillar pages
 * don't all end on the identical sentence. Omit `cta` for the default landing
 * copy.
 */
export interface ClosingCta {
  title: string;
  accent: string;
  subtitle: string;
}

export function Section7_Footer({ cta }: { cta?: ClosingCta }) {
  const reduce = useReducedMotion();
  const c: ClosingCta = cta ?? {
    title: "Put your agents on the record.",
    accent: "Start in minutes.",
    subtitle: "Record, intercept, and reverse every action your agents take. No code changes.",
  };

  return (
    <>
      {/* ── PART A - final CTA band ─────────────────────────────────────── */}
      <section className="border-t border-border px-5 py-20 sm:py-24">
        <motion.div
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.55, ease: EXPO }}
          className="mx-auto max-w-2xl text-center"
        >
          <h2
            className="tracking-[-0.02em]"
            style={{ fontWeight: 400, fontSize: "clamp(1.875rem, 3.4vw, 2.75rem)", lineHeight: 1.1 }}
          >
            <span className="text-foreground">
              <CascadeText text={c.title} />
            </span>
            <br />
            <span className="text-muted">
              <CascadeText text={c.accent} delay={0.2} />
            </span>
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-[16px] leading-relaxed text-muted sm:text-[17px]">
            {c.subtitle}
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href={CONSOLE}
              className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-foreground px-5 text-[14.5px] font-medium tracking-[-0.01em] text-background outline-none transition-[opacity,transform] duration-150 ease-out hover:opacity-90 active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-foreground/30 sm:w-auto"
            >
              Start building
            </Link>
            <Link
              href="/docs"
              className="inline-flex h-11 w-full items-center justify-center rounded-lg border border-border px-5 text-[14.5px] font-medium tracking-[-0.01em] text-foreground outline-none transition-[background-color,transform] duration-150 ease-out hover:bg-surface active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-foreground/30 sm:w-auto"
            >
              Read the docs
            </Link>
          </div>
        </motion.div>
      </section>

      {/* ── PART B - footer ─────────────────────────────────────────────── */}
      <footer className="border-t border-border bg-surface/40">
        <div className="mx-auto max-w-6xl px-5 py-14 sm:py-16">
          <div className="flex flex-col gap-12 lg:flex-row lg:justify-between lg:gap-16">
            {/* Logo block */}
            <div className="max-w-xs">
              <Link
                href="/"
                aria-label="Warg home"
                className="inline-flex items-center gap-1.5 font-mono text-[17px] font-medium tracking-tight"
              >
                <span className="text-muted">//</span>
                <span className="text-foreground">warg</span>
              </Link>
              <p className="mt-3 text-[13.5px] leading-relaxed text-muted">
                Accountability for every action your agents take.
              </p>
              <div className="mt-5 flex items-center gap-2">
                <SocialLink href="https://x.com/trywarg" label="warg on X">
                  <XLogo size={16} weight="fill" />
                </SocialLink>
                <SocialLink href="https://www.linkedin.com/company/trywarg" label="warg on LinkedIn">
                  <LinkedinLogo size={16} weight="fill" />
                </SocialLink>
              </div>

              {/* Email subscribe (stub) */}
              <form
                onSubmit={(e) => e.preventDefault()}
                className="mt-6 flex max-w-[18rem] items-center gap-2"
              >
                <input
                  type="email"
                  required
                  placeholder="Get product updates"
                  aria-label="Email address"
                  className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-background px-3 text-[13px] outline-none transition-colors duration-150 placeholder:text-faint focus-visible:border-border-strong focus-visible:ring-2 focus-visible:ring-foreground/15"
                />
                <button
                  type="submit"
                  className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-border px-3 text-[13px] font-medium text-foreground outline-none transition-[background-color,transform] duration-150 ease-out hover:bg-surface active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-foreground/30"
                >
                  Subscribe
                  <ArrowRight size={13} weight="bold" />
                </button>
              </form>
            </div>

            {/* Nav columns */}
            <div className="grid grid-cols-2 gap-x-8 gap-y-10 sm:grid-cols-4 lg:gap-x-14">
              {COLUMNS.map((col) => (
                <nav key={col.heading} aria-label={col.heading} className="flex flex-col">
                  <p className="mb-3 text-[12px] font-medium uppercase tracking-[0.04em] text-muted">
                    {col.heading}
                  </p>
                  <ul className="flex flex-col gap-2.5">
                    {col.links.map((link) => (
                      <li key={link.label}>
                        <Link
                          href={link.href}
                          className="text-[14px] text-muted outline-none transition-colors duration-150 hover:text-foreground focus-visible:text-foreground focus-visible:underline"
                        >
                          {link.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </nav>
              ))}
            </div>
          </div>

          {/* Bottom bar */}
          <div className="mt-14 flex flex-col gap-3 border-t border-border pt-6 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[12.5px] text-faint">© 2026 warg</p>
            <p className="text-[12.5px] text-faint">
              Accountability layer for AI agents.
            </p>
          </div>
        </div>
      </footer>
    </>
  );
}

function SocialLink({
  href,
  label,
  children,
}: {
  href: string;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      className="grid h-8 w-8 place-items-center rounded-lg border border-border text-muted outline-none transition-colors duration-150 hover:bg-surface hover:text-foreground focus-visible:ring-2 focus-visible:ring-foreground/30"
    >
      {children}
    </a>
  );
}

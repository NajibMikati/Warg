"use client";

/* Shared settings primitives — the single-column Stripe/Linear model. See DESIGN.md. */

import { useState } from "react";
import { Check, Copy } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

/* ── Page header ───────────────────────────────────────────────────────────*/
export function PageHeader({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <div>
      <h1 className="text-[19px] font-medium tracking-[-0.01em] text-foreground">{title}</h1>
      {description && <p className="mt-1 text-pretty text-[13px] text-muted">{description}</p>}
      <hr className="mt-6 h-px border-0 bg-border" />
    </div>
  );
}

/* ── Scaffold shell — the wide two-column settings model (Stripe/Vercel) ────*/

/** The page frame: a centered, wide column. Holds PageHeader + ScaffoldSections. */
export function ScaffoldContainer({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto w-full max-w-[1100px] px-8 py-8">{children}</div>;
}

/**
 * A settings section: a left rail (title + description) beside a right content
 * column. Below `lg` the rail stacks above the content. Every section carries a
 * description so the left rail is never empty.
 */
export function ScaffoldSection({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="grid grid-cols-1 gap-x-12 gap-y-3 border-b border-border py-8 first:pt-2 last:border-b-0 lg:grid-cols-[1fr,2fr]">
      <div>
        <h2 className="text-[14px] font-medium text-foreground">{title}</h2>
        <p className="mt-1 text-pretty text-[12.5px] text-muted">{description}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

/** The bordered card that lives in a ScaffoldSection's right column. */
export function SettingsCard({
  mode = "form",
  footer,
  children,
}: {
  mode?: "list" | "form";
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-border bg-card shadow-card">
      <div className={mode === "list" ? "divide-y divide-border" : "flex flex-col gap-3 p-4"}>
        {children}
      </div>
      {footer}
    </div>
  );
}

/* ── Section — header above a full-width card; LIST or FORM body ────────────*/
export function Section({
  title,
  description,
  mode = "form",
  footer,
  children,
}: {
  title: string;
  description?: string;
  mode?: "list" | "form" | "bare";
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-10 first:mt-8">
      <div className="mb-3">
        <h2 className="text-[13px] font-medium text-foreground">{title}</h2>
        {description && <p className="mt-0.5 text-pretty text-[12.5px] text-muted">{description}</p>}
      </div>
      {mode === "bare" ? (
        <div className="flex flex-col gap-3">{children}</div>
      ) : (
        <div className="rounded-lg border border-border bg-card shadow-card">
          <div className={mode === "list" ? "divide-y divide-border" : "flex flex-col gap-3 p-4"}>
            {children}
          </div>
          {footer}
        </div>
      )}
    </section>
  );
}

/* ── CardFooter — the home for a section's one primary action ──────────────*/
export function CardFooter({
  helper,
  children,
}: {
  helper?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex h-[52px] items-center justify-between gap-4 rounded-b-lg border-t border-border px-4">
      {helper ? <p className="text-[12px] text-muted">{helper}</p> : <span />}
      {children}
    </div>
  );
}

/* ── StateRow — the dense Stripe/Linear list row (52px) ────────────────────*/
export function StateRow({
  leading,
  name,
  meta,
  mono = true,
  trailing,
}: {
  leading?: React.ReactNode;
  name: React.ReactNode;
  meta?: React.ReactNode;
  mono?: boolean;
  trailing?: React.ReactNode;
}) {
  return (
    <div className="flex h-[52px] items-center gap-3 px-3.5">
      {leading != null && (
        <span className="flex shrink-0 items-center justify-center">{leading}</span>
      )}
      <div className="min-w-0 flex-1">
        <div className={cn("truncate text-[12.5px] text-foreground", mono && "font-mono tabular-nums")}>
          {name}
        </div>
        {meta != null && <div className="truncate text-[12px] tabular-nums text-muted">{meta}</div>}
      </div>
      {trailing != null && (
        <div className="flex shrink-0 items-center gap-2.5">{trailing}</div>
      )}
    </div>
  );
}

/* An 8px status dot for the StateRow leading slot. */
export function StatusDot({ tone = "muted" }: { tone?: "verified" | "muted" | "blocked" | "danger" }) {
  const color =
    tone === "verified"
      ? "bg-verified"
      : tone === "blocked"
        ? "bg-blocked"
        : tone === "danger"
          ? "bg-tampered"
          : "bg-muted/50";
  return <span className={cn("h-2 w-2 rounded-full", color)} />;
}

/* ── StatusChip ────────────────────────────────────────────────────────────*/
const CHIP_TONE: Record<string, string> = {
  verified: "border-verified/30 bg-verified/10 text-verified",
  blocked: "border-blocked/30 bg-blocked/10 text-blocked",
  danger: "border-tampered/30 bg-tampered/10 text-tampered",
  accent: "border-accent/30 bg-accent/10 text-accent",
  neutral: "border-border bg-foreground/[0.04] text-muted",
};

export function StatusChip({
  tone = "neutral",
  dot = false,
  children,
}: {
  tone?: "verified" | "blocked" | "danger" | "accent" | "neutral";
  dot?: boolean;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-[22px] items-center gap-1.5 rounded-full border px-2 text-[11px] font-medium",
        CHIP_TONE[tone],
      )}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

/* A quiet trailing action button for a StateRow. */
export function QuietButton({
  children,
  onClick,
  type = "button",
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type === "submit" ? "submit" : "button"}
      onClick={onClick}
      className="inline-flex h-7 items-center rounded-md border border-border bg-card px-2.5 text-[12px] text-secondary outline-none transition-colors duration-150 hover:border-border-strong hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50"
      {...rest}
    >
      {children}
    </button>
  );
}

/* ── EmptyState — inside a LIST card when n = 0 ────────────────────────────*/
export function EmptyState({ children }: { children: React.ReactNode }) {
  return <div className="px-3.5 py-5">{children}</div>;
}

/* ── CodeBlock — a clean white card (no grey fill): hairline border + soft
 * elevation, a quiet header with the label and a copy button. ───────────────*/
export function CodeBlock({ label, code }: { label?: string; code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card shadow-card">
      {label && (
        <div className="flex h-9 items-center justify-between border-b border-border px-3">
          <span className="font-mono text-[11px] tracking-tight text-faint">{label}</span>
          <button
            type="button"
            aria-label="Copy"
            onClick={() => {
              navigator.clipboard?.writeText(code).then(
                () => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1200);
                },
                () => {},
              );
            }}
            className="grid h-6 w-6 place-items-center rounded text-faint outline-none transition-colors duration-150 hover:bg-foreground/[0.05] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
          >
            {copied ? <Check size={13} weight="bold" className="text-verified" /> : <Copy size={13} />}
          </button>
        </div>
      )}
      <pre className="overflow-x-auto bg-card px-3.5 py-3 font-mono text-[11.5px] leading-relaxed text-foreground">
        {code}
      </pre>
    </div>
  );
}

/* ── Row — label left, control right (FORM mode) ───────────────────────────*/
export function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-[13px] font-medium text-secondary">{label}</span>
      <div className="flex min-w-0 justify-end">{children}</div>
    </div>
  );
}

export function Divider() {
  return <div className="h-px bg-border" />;
}

/*
 * Switch — interactive (optional onChange) with a keyboard focus ring. When
 * read-only (no onChange) it renders as a static indicator. Track/thumb tint only.
 */
export function Switch({
  checked,
  disabled,
  onChange,
  label,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange?: () => void;
  label?: string;
}) {
  const inner = (
    <span
      className={cn(
        "relative inline-flex h-5 w-9 items-center rounded-full transition-colors duration-150",
        checked ? "bg-accent" : "bg-foreground/15",
        disabled && "opacity-60",
      )}
    >
      <span
        className={cn(
          "inline-block h-4 w-4 transform rounded-full bg-white transition-transform duration-150",
          checked ? "translate-x-[18px]" : "translate-x-0.5",
        )}
      />
    </span>
  );

  if (!onChange) {
    return (
      <span role="switch" aria-checked={checked} aria-label={label}>
        {inner}
      </span>
    );
  }
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:cursor-not-allowed"
    >
      {inner}
    </button>
  );
}

/** "Coming soon" stub used by Members + Billing tabs. */
export function ComingSoon({
  title,
  description,
  icon,
}: {
  title: string;
  description: string;
  icon: React.ReactNode;
}) {
  return (
    <ScaffoldContainer>
      <PageHeader title={title} description={description} />
      <ScaffoldSection title={title} description={description}>
        <div className="rounded-lg border border-border bg-card">
          <div className="flex flex-col items-center gap-2.5 py-10 text-center">
            <span className="grid h-10 w-10 place-items-center rounded-md border border-border text-faint">
              {icon}
            </span>
            <p className="text-[13px] font-medium text-foreground">Coming soon</p>
            <p className="max-w-sm text-[13px] text-muted">{description}</p>
          </div>
        </div>
      </ScaffoldSection>
    </ScaffoldContainer>
  );
}

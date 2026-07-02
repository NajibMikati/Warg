"use client";

/* Shared settings primitives, the single-column Stripe/Linear model. See DESIGN.md. */

import { forwardRef, useLayoutEffect, useRef, useState } from "react";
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
  /* No rule under the title — Linear's settings separate the header from the
   * first section with whitespace, not a hard divider (the divider read boxy). */
  return (
    <div>
      <h1 className="text-[21px] font-semibold leading-[1.15] tracking-[-0.022em] text-foreground">
        {title}
      </h1>
      {description && (
        <p className="mt-2 max-w-[60ch] text-pretty text-[13.5px] leading-relaxed text-muted">
          {description}
        </p>
      )}
    </div>
  );
}

/* ── Scaffold shell, the centered single-column settings model (Linear) ────
 * One palette with the console: the canvas is `bg-background` (#FCFCFD) and each
 * card is `bg-card` (#FFFFFF), so the card lifts off the canvas without a third
 * grey. ~720px keeps a comfortable measure. */

/** The page frame: a centered ~720px column. Holds PageHeader + sections. */
export function ScaffoldContainer({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto w-full max-w-[720px] px-8 py-10">{children}</div>;
}

/**
 * A settings section: a small heading ABOVE its card (never a left column). The
 * child is the section's single card (one card per section). Below `lg` nothing
 * changes; the column is already centered and narrow.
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
    <section className="mt-11 first:mt-9">
      <div className="mb-3">
        <h2 className="text-[14px] font-semibold tracking-[-0.012em] text-foreground">{title}</h2>
        <p className="mt-1 text-pretty text-[13px] leading-relaxed text-muted">{description}</p>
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
    <div className="rounded-surface border border-border bg-card">
      <div className={mode === "list" ? "divide-y divide-border/70" : "flex flex-col gap-3.5 p-4"}>
        {children}
      </div>
      {footer}
    </div>
  );
}

/* ── Section, header above a full-width card; LIST or FORM body ────────────*/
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
    <section className="mt-11 first:mt-9">
      <div className="mb-3">
        <h2 className="text-[14px] font-semibold tracking-[-0.012em] text-foreground">{title}</h2>
        {description && <p className="mt-1 text-pretty text-[13px] leading-relaxed text-muted">{description}</p>}
      </div>
      {mode === "bare" ? (
        <div className="flex flex-col gap-3">{children}</div>
      ) : (
        <div className="rounded-surface border border-border bg-card">
          <div className={mode === "list" ? "divide-y divide-border/70" : "flex flex-col gap-3.5 p-4"}>
            {children}
          </div>
          {footer}
        </div>
      )}
    </section>
  );
}

/* ── SettingRow, the canonical 56px settings row ──────────────────────────
 * Bold label + grey description on the left, a control on the right, sitting in
 * a breathing 56px band. Lives inside a `mode="list"` card so the hairline
 * between rows comes from the card's `divide-y`. This is the spec's core row. */
export function SettingRow({
  label,
  description,
  children,
}: {
  label: React.ReactNode;
  description?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex min-h-[56px] items-center justify-between gap-6 px-4 py-2.5">
      <div className="min-w-0">
        <div className="text-[13px] font-medium text-foreground">{label}</div>
        {description && (
          <p className="mt-0.5 text-pretty text-[12.5px] leading-relaxed text-muted">{description}</p>
        )}
      </div>
      {children != null && <div className="flex shrink-0 items-center justify-end gap-2.5">{children}</div>}
    </div>
  );
}

/* ── CardFooter, the home for a section's one primary action ──────────────*/
export function CardFooter({
  helper,
  children,
}: {
  helper?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex h-11 items-center justify-between gap-4 rounded-b-surface border-t border-border px-4">
      {helper ? <p className="text-[11px] text-muted">{helper}</p> : <span />}
      {children}
    </div>
  );
}

/* ── StateRow, the dense Stripe/Linear list row (52px) ────────────────────*/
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
    <div className="flex min-h-[56px] items-center gap-3 px-4 py-2.5">
      {leading != null && (
        <span className="flex shrink-0 items-center justify-center">{leading}</span>
      )}
      <div className="min-w-0 flex-1">
        <div
          className={cn(
            "truncate text-[13px] text-foreground",
            mono ? "font-mono tabular-nums" : "font-medium",
          )}
        >
          {name}
        </div>
        {meta != null && (
          <div
            className={cn(
              "truncate text-[12px] text-muted",
              mono && "tabular-nums font-mono text-[11px]",
            )}
          >
            {meta}
          </div>
        )}
      </div>
      {trailing != null && (
        <div className="flex shrink-0 items-center gap-2.5">{trailing}</div>
      )}
    </div>
  );
}

/* A small status dot for a leading slot. 6px by default (Stripe/Linear). */
export function StatusDot({
  tone = "muted",
  size = "sm",
}: {
  tone?: "verified" | "muted" | "blocked" | "danger";
  size?: "sm" | "md";
}) {
  const color =
    tone === "verified"
      ? "bg-verified"
      : tone === "blocked"
        ? "bg-blocked"
        : tone === "danger"
          ? "bg-tampered"
          : "bg-muted/50";
  return <span className={cn("rounded-full", size === "md" ? "h-2 w-2" : "h-1.5 w-1.5", color)} />;
}

/* ── StatusChip — a display label: colored DOT + neutral text ────────────────
 * PRIMITIVES.md (Pill · label): status is a dot + neutral text, NEVER a filled
 * color block. The dot carries the state; the text stays neutral so a dense
 * strip of chips reads calm (one of warg's three load-bearing rules). This
 * mirrors the console's `PillLabel` so settings and the product speak one
 * language. `dot` is accepted for back-compat but the dot is always shown. */
const CHIP_DOT: Record<string, string> = {
  verified: "bg-verified",
  blocked: "bg-blocked",
  danger: "bg-tampered",
  accent: "bg-accent",
  neutral: "bg-muted/50",
};

export function StatusChip({
  tone = "neutral",
  children,
}: {
  tone?: "verified" | "blocked" | "danger" | "accent" | "neutral";
  /** @deprecated the dot is always shown; kept so existing callers don't break. */
  dot?: boolean;
  children: React.ReactNode;
}) {
  return (
    <span className="inline-flex h-6 items-center gap-1.5 rounded-full border border-border px-2 text-[12px] text-secondary">
      <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", CHIP_DOT[tone])} />
      <span className="truncate">{children}</span>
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
      className="ui-press inline-flex h-7 items-center rounded-control border border-border bg-card px-2.5 text-[13px] text-secondary outline-none [@media(hover:hover)and(pointer:fine)]:hover:border-border-strong [@media(hover:hover)and(pointer:fine)]:hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50"
      {...rest}
    >
      {children}
    </button>
  );
}

/* ── EmptyState, inside a LIST card when n = 0 ────────────────────────────*/
export function EmptyState({ children }: { children: React.ReactNode }) {
  return <div className="px-3.5 py-5">{children}</div>;
}

/*
 * Minimal two-tone highlight: comments, strings, and a small keyword set read in
 * --muted; everything else in --foreground. Not a rainbow, just enough contrast
 * to make a snippet scannable. The copied text is always the raw `code`, so the
 * spans never affect what lands on the clipboard.
 */
const HL =
  /(#[^\n]*|\/\/[^\n]*)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)|\b(from|import|const|let|var|return|async|await|function|def|class|new|export|default|if|else|elif|for|while|in|true|false|null|None|True|False|await)\b/g;

function highlightInto(text: string, out: React.ReactNode[], key: { i: number }): void {
  let last = 0;
  let m: RegExpExecArray | null;
  HL.lastIndex = 0;
  while ((m = HL.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(
      <span key={`hl${key.i++}`} className="text-muted">
        {m[0]}
      </span>,
    );
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
}

/*
 * Two-tone keyword/string/comment highlight. When `mark` is given (the user's
 * real injected key), every occurrence is wrapped in a faint accent background so
 * the eye lands on "your value, already filled in", the accent wins over string
 * coloring. The clipboard copy is always the raw `code`, untouched by spans.
 */
function highlight(code: string, mark?: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  const key = { i: 0 };
  if (!mark || !code.includes(mark)) {
    highlightInto(code, out, key);
    return out;
  }
  const parts = code.split(mark);
  parts.forEach((part, idx) => {
    highlightInto(part, out, key);
    if (idx < parts.length - 1) {
      out.push(
        <span
          key={`mk${idx}`}
          className="rounded-[3px] bg-accent/[0.08] px-0.5 text-foreground"
        >
          {mark}
        </span>,
      );
    }
  });
  return out;
}

/* ── CodeBlock, the hero. A tab header with the filename + a copy button that
 * confirms inline; two-tone body in JetBrains Mono. Hairline border, no shadow.
 * Lines wrap (overflow-wrap: anywhere) so a long URL or key never forces a
 * horizontal scrollbar. `highlight` marks the injected key with a faint accent. */
export function CodeBlock({
  label,
  code,
  highlight: mark,
}: {
  label?: string;
  code: string;
  highlight?: string;
}) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard?.writeText(code).then(
      () => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1000);
      },
      () => {},
    );
  };
  return (
    <div className="overflow-hidden rounded-surface border border-border bg-card">
      <div className="flex h-9 items-center justify-between border-b border-border pl-3 pr-1.5">
        {label && <span className="font-mono text-[11px] text-faint">{label}</span>}
        <button
          type="button"
          aria-label={copied ? "Copied" : "Copy"}
          onClick={copy}
          className="ui-tap ml-auto inline-flex h-6 items-center gap-1 rounded-control px-1.5 text-[11px] text-faint outline-none [@media(hover:hover)and(pointer:fine)]:hover:bg-foreground/[0.05] [@media(hover:hover)and(pointer:fine)]:hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          <span className="relative grid h-3.5 w-3.5 place-items-center">
            <Copy
              size={13}
              className={cn("absolute transition-opacity duration-100", copied && "opacity-0")}
            />
            <Check
              size={13}
              weight="bold"
              className={cn(
                "absolute text-verified transition-opacity duration-100",
                copied ? "opacity-100" : "opacity-0",
              )}
            />
          </span>
          {copied && <span className="text-verified">Copied</span>}
        </button>
      </div>
      <pre className="whitespace-pre-wrap [overflow-wrap:anywhere] bg-card px-3.5 py-3 font-mono text-[13px] leading-[1.6] tabular-nums text-foreground">
        {highlight(code, mark)}
      </pre>
    </div>
  );
}

/* ── SegmentedControl, path & language selector. The active segment is the inset
 * highlight WASH (bg-accent/[0.06], the same token components/console/segmented.tsx
 * and Menu rows use) — NOT an accent block, so settings and the product share one
 * selection language. The wash slides between options (transform + width, 180ms
 * ease-out) rather than jumping; reduced motion drops the slide. */
export interface Segment<T extends string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
}

export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
}: {
  value: T;
  onChange: (id: T) => void;
  options: Segment<T>[];
  ariaLabel?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null);

  useLayoutEffect(() => {
    const el = refs.current[value];
    const c = containerRef.current;
    if (!el || !c) return;
    setPill({ left: el.offsetLeft, width: el.offsetWidth });
  }, [value, options]);

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label={ariaLabel}
      className="relative inline-flex h-8 flex-wrap items-center gap-0.5 rounded-control border border-border bg-surface p-0.5"
    >
      {pill && (
        <span
          aria-hidden
          className="pointer-events-none absolute bottom-0.5 top-0.5 rounded-[5px] bg-accent/[0.06] transition-[transform,width] duration-[180ms] ease-out-expo"
          style={{ transform: `translateX(${pill.left - 2}px)`, width: pill.width }}
        />
      )}
      {options.map((o) => {
        const sel = o.id === value;
        return (
          <button
            key={o.id}
            ref={(el) => {
              refs.current[o.id] = el;
            }}
            type="button"
            role="tab"
            aria-selected={sel}
            onClick={() => onChange(o.id)}
            className={cn(
              "ui-tap relative z-10 inline-flex h-full items-center gap-1.5 rounded-[5px] px-2.5 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-accent/50",
              sel
                ? "font-medium text-foreground"
                : "text-muted [@media(hover:hover)and(pointer:fine)]:hover:text-foreground",
            )}
          >
            {o.icon}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/* The single primary action button (accent, scale-on-press). */
export function PrimaryButton({
  children,
  className,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={cn(
        "ui-press inline-flex h-8 items-center gap-1.5 rounded-control bg-accent px-3.5 text-[13px] font-medium text-white outline-none [@media(hover:hover)and(pointer:fine)]:hover:bg-accent-hover focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-60",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

/* Wraps list items so they fade + rise in, staggered, capped at 8. Decorative. */
export function Stagger({ index, children }: { index: number; children: React.ReactNode }) {
  return (
    <div className="ui-row-in" style={{ ["--row-i" as string]: Math.min(index, 8) }}>
      {children}
    </div>
  );
}

/* ── StepFlow, the activation journey spine (Stripe/Clerk onboarding) ──────
 * A subtle vertical connector rule with small nodes that fill to a green check as
 * each step completes, never big numbered circles. Decorative motion is limited
 * to the node's color transition; reduced motion keeps the color, drops nothing
 * essential. */
export function StepFlow({ children }: { children: React.ReactNode }) {
  return <ol className="mt-1">{children}</ol>;
}

export function FlowStep({
  done,
  title,
  description,
  last,
  children,
}: {
  done?: boolean;
  title: React.ReactNode;
  description?: React.ReactNode;
  last?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <li className="grid grid-cols-[20px,minmax(0,1fr)] gap-x-3.5">
      <div className="relative flex justify-center">
        <span
          className={cn(
            "z-10 mt-px grid h-4 w-4 place-items-center rounded-full transition-colors duration-200 ease-out-expo",
            done ? "bg-verified text-white" : "border border-border-strong bg-card",
          )}
        >
          {done ? (
            <Check size={10} weight="bold" />
          ) : (
            <span className="h-[5px] w-[5px] rounded-full bg-faint" />
          )}
        </span>
        {!last && (
          <span
            className={cn(
              "absolute bottom-0 top-[18px] w-px transition-colors duration-200",
              done ? "bg-verified/40" : "bg-border",
            )}
          />
        )}
      </div>
      <div className="min-w-0 pb-7">
        <div className="text-[13px] font-medium text-foreground">{title}</div>
        {description && (
          <p className="mt-0.5 text-pretty text-[13px] leading-relaxed text-muted">{description}</p>
        )}
        {children && <div className="mt-3">{children}</div>}
      </div>
    </li>
  );
}

/* ── Input, the one settings text field ───────────────────────────────────
 * A recessed inset well (reads tactile against the white card) that lifts to a
 * white surface with an accent ring on focus. One field style everywhere so the
 * forms stop drifting into hand-rolled inputs. */
export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...rest }, ref) {
    return (
      <input
        ref={ref}
        className={cn(
          "ui-tap h-9 w-full rounded-control border border-border bg-inset px-2.5 text-[13px] text-foreground outline-none placeholder:text-faint focus-visible:border-accent focus-visible:bg-card focus-visible:ring-2 focus-visible:ring-accent/25",
          className,
        )}
        {...rest}
      />
    );
  },
);

/* ── Row, label left, control right (FORM mode) ───────────────────────────*/
export function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-[13px] font-medium text-foreground">{label}</span>
      <div className="flex min-w-0 justify-end">{children}</div>
    </div>
  );
}

export function Divider() {
  return <div className="h-px bg-border" />;
}

/*
 * Switch, interactive (optional onChange) with a keyboard focus ring. When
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
  /* Dimensions match components/console/toggle.tsx exactly so a toggle reads
   * identically in settings and in the product (h-[18px] w-[30px], 14px knob). */
  const inner = (
    <span
      className={cn(
        "relative inline-flex h-[18px] w-[30px] shrink-0 items-center rounded-full transition-colors duration-200 motion-reduce:transition-none",
        checked ? "bg-accent" : "bg-foreground/20",
        disabled && "opacity-50",
      )}
    >
      <span
        className={cn(
          "inline-block h-[14px] w-[14px] rounded-full bg-white shadow-[0_1px_2px_rgb(16_18_29_/_0.25)]",
          "transition-transform duration-200 motion-reduce:transition-none",
          checked ? "translate-x-[14px]" : "translate-x-[2px]",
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

/** A composed reserved/empty panel: a recessed icon chip, a quiet status pill,
 *  and one explanatory line. The single treatment for every "not built yet"
 *  surface (reserved routes, reserved sections) so they read intentional, not
 *  like an unfinished box. */
export function ReservedPanel({
  icon,
  label = "Coming soon",
  note,
  compact = false,
}: {
  icon: React.ReactNode;
  label?: string;
  note: React.ReactNode;
  /** A tighter, left-aligned row form for INLINE reserved sections (e.g. Skills,
   *  Automations), so two stacked reserved sections don't read as two big empty
   *  blocks. The full centered form stays the default for whole-page stubs. */
  compact?: boolean;
}) {
  if (compact) {
    return (
      <div className="flex items-center gap-3.5 rounded-surface border border-border bg-card px-4 py-3.5">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-control bg-inset text-muted ring-1 ring-inset ring-border/70">
          {icon}
        </span>
        <p className="min-w-0 flex-1 text-pretty text-[13px] leading-relaxed text-muted">{note}</p>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-foreground/[0.03] px-2.5 py-1 text-[11px] font-medium text-muted">
          <span className="h-1.5 w-1.5 rounded-full bg-pending/70" />
          {label}
        </span>
      </div>
    );
  }
  return (
    <div className="rounded-surface border border-border bg-card">
      <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
        <span className="grid h-12 w-12 place-items-center rounded-surface bg-inset text-muted ring-1 ring-inset ring-border/70">
          {icon}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-foreground/[0.03] px-2.5 py-1 text-[11px] font-medium text-muted">
          <span className="h-1.5 w-1.5 rounded-full bg-pending/70" />
          {label}
        </span>
        <p className="max-w-sm text-pretty text-[13px] leading-relaxed text-muted">{note}</p>
      </div>
    </div>
  );
}

/** "Coming soon" stub: a page header above one ReservedPanel. Used by the
 *  reserved settings routes (Members, Audit log, Billing) that have no data yet. */
export function ComingSoon({
  title,
  description,
  note,
  icon,
}: {
  title: string;
  description: string;
  note?: string;
  icon: React.ReactNode;
}) {
  return (
    <ScaffoldContainer>
      <PageHeader title={title} description={description} />
      <div className="mt-9">
        <ReservedPanel icon={icon} note={note ?? description} />
      </div>
    </ScaffoldContainer>
  );
}

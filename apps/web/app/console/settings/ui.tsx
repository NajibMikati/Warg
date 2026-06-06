"use client";

/* Shared settings primitives — used across the tabbed settings routes. See DESIGN.md. */

import { cn } from "@/lib/utils";

export function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <div className="mb-3">
        <h2 className="text-[15px] font-semibold tracking-tight text-foreground">{title}</h2>
        {description && <p className="mt-0.5 text-[13px] text-muted">{description}</p>}
      </div>
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
        {children}
      </div>
    </section>
  );
}

export function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-[13px] font-medium text-secondary">{label}</span>
      <div className="flex justify-end">{children}</div>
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
    <Section title={title} description={description}>
      <div className="flex flex-col items-center gap-2.5 py-8 text-center">
        <span className="grid h-10 w-10 place-items-center rounded-full border border-dashed border-border text-faint">
          {icon}
        </span>
        <p className="text-[13px] font-medium text-foreground">Coming soon</p>
        <p className="max-w-sm text-[13px] text-muted">{description}</p>
      </div>
    </Section>
  );
}

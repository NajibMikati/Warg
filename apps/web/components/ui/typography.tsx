import { cn } from "@/lib/utils";

/*
 * Typography tiers — see /DESIGN.md §2. Reusable so every screen shares the same
 * type rhythm: tuned Inter, tight tracking on titles, tabular-nums (global), and a
 * strict four-level grey scale (foreground / secondary / muted / faint).
 */

export function PageTitle({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <h1 className={cn("text-[18px] font-semibold tracking-tight text-foreground", className)}>
      {children}
    </h1>
  );
}

/*
 * Section label — quiet, never stamped. Sentence-case Inter, 13px, weight 400,
 * text-secondary, NO letter-spacing, NO background, NO filled bar. It names a
 * section; it does not announce it. Callers pass sentence case ("Spend over
 * time"), not caps. The all-caps + tracked + filled-grey-bar treatment is the
 * canonical AI-dashboard slop pattern and is banned — see DESIGN.md §3/§7.
 */
export function SectionLabel({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("text-[13px] font-normal text-secondary", className)}>{children}</div>
  );
}

export function BodyValue({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <span className={cn("text-[14px] text-foreground", className)}>{children}</span>;
}

export function Secondary({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <span className={cn("text-[13px] text-muted", className)}>{children}</span>;
}

/** Mono wrapper for LITERAL CODE ONLY: rule expressions, JSON, keys/field names,
 *  hashes, filenames/commands, tool/function tokens, model strings. NOT for amounts,
 *  IDs, dates, counts, or agent names — those are normal text (Inter). See DESIGN §3. */
export function Mono({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <span className={cn("font-mono tabular-nums", className)}>{children}</span>;
}

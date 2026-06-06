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

export function SectionLabel({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "text-[11px] font-medium uppercase tracking-[0.05em] text-muted",
        className,
      )}
    >
      {children}
    </div>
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

/** Mono wrapper for ALL technical values: ids, hashes, agent_ids, amounts, time. */
export function Mono({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <span className={cn("font-mono tabular-nums", className)}>{children}</span>;
}

import Link from "next/link";
import { cn } from "@/lib/utils";
import { Skeleton } from "./skeleton";

/*
 * KPI metric card for the Overview status strip — the Stripe/Supabase "is
 * everything okay?" answer at a glance. Card #fff on base for subtle elevation
 * via a 1px border (no shadow). Label uses a faint section tier; the value is
 * mono + tabular-nums. Color appears ONLY via `tone` (semantic status).
 */

type Tone = "neutral" | "verified" | "tampered" | "blocked" | "pending";

const VALUE_TONE: Record<Tone, string> = {
  neutral: "text-foreground",
  verified: "text-verified",
  tampered: "text-tampered",
  blocked: "text-blocked",
  pending: "text-foreground",
};

export function StatCard({
  label,
  value,
  tone = "neutral",
  icon,
  badge,
  hint,
  href,
  loading,
  emphasis,
}: {
  label: string;
  value: React.ReactNode;
  tone?: Tone;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  hint?: string;
  href?: string;
  loading?: boolean;
  emphasis?: boolean;
}) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.05em] text-muted">
          {icon}
          {label}
        </span>
        {badge}
      </div>
      {loading ? (
        <Skeleton className={cn("mt-3 h-6", emphasis ? "w-32" : "w-16")} />
      ) : (
        <div
          className={cn(
            "mt-2 font-mono font-semibold tabular-nums",
            emphasis ? "text-[20px]" : "text-[22px]",
            VALUE_TONE[tone],
          )}
        >
          {value}
        </div>
      )}
      {hint && <div className="mt-1 text-[12px] text-faint">{hint}</div>}
    </>
  );

  const base =
    "block rounded-lg border border-border bg-card p-4 transition-colors duration-150";

  if (href) {
    return (
      <Link
        href={href}
        className={cn(
          base,
          "outline-none [@media(hover:hover)and(pointer:fine)]:hover:border-border-strong [@media(hover:hover)and(pointer:fine)]:hover:bg-foreground/[0.02] focus-visible:border-accent",
        )}
      >
        {body}
      </Link>
    );
  }
  return <div className={base}>{body}</div>;
}

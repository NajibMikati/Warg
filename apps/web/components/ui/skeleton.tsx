import { cn } from "@/lib/utils";

/*
 * Skeleton — grey placeholder in the content's shape while loading (Linear). We
 * never show spinners for content. The `.skeleton` utility (globals.css) carries
 * the subtle pulse and respects prefers-reduced-motion.
 */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton", className)} />;
}

/** A run of N skeleton rows matching a grid table's row height + template. */
export function SkeletonRows({
  rows = 8,
  grid,
  cols,
  rowClassName = "h-10",
}: {
  rows?: number;
  grid: string;
  cols: number;
  rowClassName?: string;
}) {
  return (
    <>
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className={cn(grid, rowClassName)}>
          <div className="flex items-center justify-center border-b border-r border-border">
            <Skeleton className="h-3 w-4" />
          </div>
          {Array.from({ length: cols }).map((_, c) => (
            <div
              key={c}
              className="flex items-center border-b border-r border-border px-3 last:border-r-0"
            >
              <Skeleton className={cn("h-3", c === cols - 1 ? "w-16" : "w-24")} />
            </div>
          ))}
        </div>
      ))}
    </>
  );
}

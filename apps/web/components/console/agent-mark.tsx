/*
 * AgentMark — the quiet identity tile for an agent (PRIMITIVES §expressive
 * layer). Agents are not people: a saturated filled square with a white letter
 * reads like a fake avatar (rejected). The honest register is a neutral tile —
 * faint wash, hairline ring, the agent's initial in ink. Identity comes from
 * the LETTER, not a costume color; the row's text carries the full id.
 */

import { cn } from "@/lib/utils";

export function AgentMark({ id, className }: { id: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid h-6 w-6 shrink-0 place-items-center rounded-md text-[10.5px] font-semibold leading-none",
        "bg-foreground/[0.045] text-secondary ring-1 ring-inset ring-foreground/[0.07]",
        className,
      )}
    >
      {id.slice(0, 1).toUpperCase()}
    </span>
  );
}

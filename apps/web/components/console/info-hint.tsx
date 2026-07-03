"use client";

/*
 * HOVER-TO-LEARN — the primitive that lets any term in the console teach itself.
 *
 * Two surfaces over the same static glossary (lib/glossary.ts):
 *   <DefinedTerm term="compensable">Compensable</DefinedTerm>
 *       wraps a word with a quiet dotted underline; hover/focus reveals its
 *       definition. If the term is unknown, it renders the children unchanged
 *       (so it is always safe to wrap).
 *   <InfoHint term="hash chain" />
 *       a small, muted "?" affordance next to a label (Stripe's pattern) that
 *       reveals the same definition.
 *
 * Both use the existing Radix Tooltip (hover + keyboard focus, portalled, light
 * dismiss). Content is READ-ONLY text only — the correct, accessible use of a
 * tooltip. There is no LLM call and no network here: it is instant and free.
 */

import * as React from "react";
import { Info } from "@phosphor-icons/react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { glossary } from "@/lib/glossary";
import { cn } from "@/lib/utils";

function HintCard({ termKey }: { termKey: string }) {
  const entry = glossary(termKey);
  if (!entry) return null;
  return (
    <TooltipContent
      side="top"
      align="start"
      className="max-w-[268px] whitespace-normal px-3 py-2.5 text-left font-normal shadow-lg"
    >
      <span className="block text-[12px] font-semibold text-foreground">{entry.term}</span>
      <span className="mt-1 block text-[11.5px] leading-relaxed text-muted">{entry.body}</span>
    </TooltipContent>
  );
}

/** Wrap a term with a dotted underline + its definition on hover/focus. */
export function DefinedTerm({
  term,
  children,
  className,
}: {
  term: string;
  children: React.ReactNode;
  className?: string;
}) {
  // Unknown term → render the text plainly so this is always safe to drop in.
  if (!glossary(term)) return <>{children}</>;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          tabIndex={0}
          role="note"
          className={cn(
            "cursor-help underline decoration-dotted decoration-faint underline-offset-[3px] outline-none transition-colors hover:decoration-muted focus-visible:rounded-[3px] focus-visible:ring-2 focus-visible:ring-accent/40",
            className,
          )}
        >
          {children}
        </span>
      </TooltipTrigger>
      <HintCard termKey={term} />
    </Tooltip>
  );
}

/** Wrap ANY single interactive element (a link, a stat tile) so hovering it
 *  reveals a term's definition — for surfaces where nesting a separate "?"
 *  button would create an interactive-inside-interactive problem. Renders the
 *  child unchanged when the term is unknown. */
export function TermTooltip({
  term,
  children,
}: {
  term: string;
  children: React.ReactElement;
}) {
  if (!glossary(term)) return children;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <HintCard termKey={term} />
    </Tooltip>
  );
}

/** A quiet "?" / info dot next to a label that reveals a term's definition. */
export function InfoHint({
  term,
  className,
  label,
}: {
  term: string;
  className?: string;
  /** Accessible name; defaults to "What is <term>?". */
  label?: string;
}) {
  if (!glossary(term)) return null;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={label ?? `What is ${term}?`}
          className={cn(
            "inline-grid h-3.5 w-3.5 shrink-0 translate-y-px place-items-center rounded-full text-faint outline-none transition-colors hover:text-muted focus-visible:ring-2 focus-visible:ring-accent/40",
            className,
          )}
        >
          <Info size={13} weight="bold" />
        </button>
      </TooltipTrigger>
      <HintCard termKey={term} />
    </Tooltip>
  );
}

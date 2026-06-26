"use client";

/*
 * Button — the action primitive (DESIGN.md §4, PRIMITIVES.md step 3).
 * Flat, hairline, no shadow; hover = background tint; press = scale(0.98); keyboard
 * focus = accent ring (mouse focus shows nothing). Loading = a calm pulse, never a
 * spinner (DESIGN.md §7).
 *
 * Variants (names map to DESIGN.md §4; role in parens):
 *   primary     — indigo solid. Approve / Confirm / the one primary action.
 *   neutral     — hairline outline (the "secondary" action role). Reads quiet.
 *   ghost       — text only, wash on hover. Tertiary / icon buttons.
 *   danger      — QUIET outline → red on hover (DESIGN §2 deny treatment). The
 *                 default for Deny/Delete: neutral until hover so it never fights
 *                 a filled `primary` Approve at the decision moment.
 *   dangerSolid — filled red. ONLY for true destructive CONFIRM (rare, quarantined).
 *   link        — inline indigo text link.
 * Rule: Approve = `primary` (NOT green). Green is an integrity verdict, never an action.
 */

import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  cn(
    "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md font-medium text-[13px] outline-none",
    "transition-[background-color,border-color,color,transform] duration-150 ease-out",
    "focus-visible:ring-2 focus-visible:ring-accent/50",
    "disabled:pointer-events-none disabled:opacity-50",
    "motion-safe:active:scale-[0.98]",
  ),
  {
    variants: {
      variant: {
        primary: "bg-accent text-white hover:bg-accent-hover active:bg-accent-press",
        neutral:
          "border border-border bg-transparent text-foreground hover:border-border-strong hover:bg-foreground/[0.04]",
        ghost: "text-muted hover:bg-foreground/[0.04] hover:text-foreground",
        danger:
          "border border-border text-muted hover:border-tampered/40 hover:bg-tampered/10 hover:text-tampered",
        dangerSolid: "bg-tampered text-white hover:bg-tampered/90 active:bg-tampered",
        link: "text-accent underline-offset-4 hover:text-accent-hover hover:underline",
      },
      size: {
        sm: "h-7 px-2.5",
        md: "h-8 px-3",
        lg: "h-9 px-4",
        icon: "h-8 w-8",
      },
    },
    compoundVariants: [
      // link is inline — drop the box metrics.
      { variant: "link", className: "h-auto gap-1 px-0" },
    ],
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  /** Disable + a calm pulse (never a spinner). Ignored when `asChild`. */
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, loading = false, disabled, children, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        ref={ref}
        className={cn(
          buttonVariants({ variant, size }),
          loading && "animate-pulse motion-reduce:animate-none",
          className,
        )}
        disabled={asChild ? undefined : disabled || loading}
        aria-busy={loading || undefined}
        {...props}
      >
        {children}
      </Comp>
    );
  },
);
Button.displayName = "Button";

export { buttonVariants };

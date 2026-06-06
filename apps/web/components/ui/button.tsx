"use client";

import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  // Hover/press = background tint only (no transform, no shadow) — see DESIGN.md §5.
  // Keyboard focus gets the accent ring; mouse focus shows nothing.
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-[13px] font-medium outline-none transition-[background-color,border-color,color] duration-150 ease-out focus-visible:ring-2 focus-visible:ring-accent/50 disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary: "bg-primary text-primary-foreground hover:bg-primary-hover",
        ghost: "text-muted hover:bg-foreground/5 hover:text-foreground",
        outline:
          "border border-border bg-transparent text-foreground hover:bg-foreground/5",
        subtle: "bg-foreground/5 text-foreground hover:bg-foreground/10",
      },
      size: {
        sm: "h-7 px-2.5",
        default: "h-8 px-3",
        icon: "h-8 w-8",
      },
    },
    defaultVariants: { variant: "primary", size: "default" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        ref={ref}
        className={cn(buttonVariants({ variant, size }), className)}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";

export { buttonVariants };

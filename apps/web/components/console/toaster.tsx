"use client";

/*
 * ConsoleToaster — Sonner, dressed in the console's tokens (PRIMITIVES
 * §expressive layer). One toaster for the whole shell, bottom-right (above the
 * status bar, beside Ask warg). Rules of use:
 *
 *   • Toasts confirm MUTATIONS the user can't otherwise see land (approve/deny,
 *     saves, key creation, exports). Never for navigation or reads.
 *   • Success is quiet (default toast); failure uses toast.error. No emoji,
 *     no exclamation marks — "Approved · issue_refund" reads like a ledger.
 *   • Sonner is interruptible by design (transitions, not keyframes) and
 *     enters/exits through the same edge — the Emil bar for rapid toasts.
 */

import { Toaster } from "sonner";

export function ConsoleToaster() {
  return (
    <Toaster
      position="bottom-right"
      offset={{ bottom: 44, right: 12 }}
      gap={8}
      duration={3200}
      toastOptions={{
        style: {
          borderRadius: "var(--radius-surface)",
          border: "1px solid rgb(var(--border-strong))",
          background: "rgb(var(--card))",
          color: "rgb(var(--foreground))",
          boxShadow:
            "0 1px 2px rgb(16 18 23 / 0.04), 0 8px 24px -12px rgb(16 18 23 / 0.18)",
          fontSize: "12.5px",
          padding: "10px 14px",
        },
        classNames: {
          description: "!text-[12px] !text-[rgb(var(--muted-foreground))]",
        },
      }}
    />
  );
}

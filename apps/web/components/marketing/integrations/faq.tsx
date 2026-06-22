"use client";

/*
 * INTEGRATIONS FAQ - a centered, collapsible accordion in warg voice. Rows open
 * independently; the answer height animates with the grid-rows 0fr->1fr
 * technique (the console's .ui-reveal), so there are no magic numbers and
 * reduced motion keeps a plain opacity fade. Honest answers only: customer's own
 * credentials, the universal MCP fallback, real-inverse compensation.
 */

import { useState } from "react";
import { Plus } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { SectionHeading, useInViewOnce } from "@/components/marketing/product/primitives";

const FAQS: { q: string; a: string }[] = [
  {
    q: "How do connectors work?",
    a: "warg sits in front of your agent and records every action. A native connector executes the exact inverse of an action with your own credentials; anything without a native connector is still captured and governed through the universal MCP connector.",
  },
  {
    q: "Which connectors are available today?",
    a: "Stripe, GitHub, Shopify, Postgres, Gmail, Google Sheets, and Slack are live and execute real inverses. The rest of the catalog is on the roadmap, and anything reachable over MCP works right now.",
  },
  {
    q: "How does warg reverse an action through a connector?",
    a: "Each connector declares the logical inverse of an action: refund a charge, close a pull request, clear a written range, delete a posted message. warg runs it as a new, governed, hash-chained event linked to the original, never a silent rollback. If it lacks the coordinates to act safely, it records the reason instead of guessing.",
  },
  {
    q: "Can I connect a tool that isn't listed?",
    a: "Yes. The universal MCP connector captures and governs any tool reachable over MCP, and a declared inverse tool runs the undo. No native connector required, so breadth is never a wall.",
  },
  {
    q: "Do native connectors use my own credentials?",
    a: "Always. Connectors act with your credentials, encrypted at rest and decrypted only when warg executes an inverse. For OAuth connectors the connection is held and refreshed for you, and warg never holds a shared key on your behalf.",
  },
];

function FaqRow({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border-b border-border">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-4 py-5 text-left outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
      >
        <span className="text-[15px] font-medium tracking-[-0.01em] text-foreground sm:text-[16px]">
          {q}
        </span>
        <Plus
          size={17}
          className={cn(
            "shrink-0 text-muted transition-transform duration-200 ease-out",
            open && "rotate-45 text-accent",
          )}
        />
      </button>
      <div className="ui-reveal pb-1" data-open={open || undefined}>
        <div>
          <p className="max-w-2xl pb-5 text-[14px] leading-relaxed text-muted sm:text-[15px]">{a}</p>
        </div>
      </div>
    </div>
  );
}

export function IntegrationsFaq() {
  const { ref, inView } = useInViewOnce<HTMLDivElement>();
  return (
    <section className="px-5 py-20 sm:py-24">
      <div className="mx-auto max-w-2xl">
        <div ref={ref} data-shown={inView ? "true" : undefined} className="warg-reveal text-center">
          <SectionHeading>Frequently asked questions.</SectionHeading>
        </div>
        <div className="mt-10">
          {FAQS.map((f) => (
            <FaqRow key={f.q} {...f} />
          ))}
        </div>
      </div>
    </section>
  );
}

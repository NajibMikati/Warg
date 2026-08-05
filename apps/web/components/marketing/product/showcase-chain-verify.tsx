"use client";

/*
 * CHAIN VERIFY SHOWCASE - the Integrity hero. The product's signature element:
 * a per-session hash chain, recomputed (never trusted from a flag). Faithful to
 * the events grid + evidence panel verdict (IntegrityBadge, ShieldCheck rollup).
 * Not interactive - on a loop the chain verifies top to bottom to all-Verified,
 * then one field is tampered: that event flips to Tampered and every event after
 * it shows a broken link, exactly as verifyChain reports. Fixed height.
 */

import { Check, ShieldWarning, ShieldCheck, LinkBreak } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { IntegrityBadge } from "@/components/badges";
import { ShowcaseFrame, useInViewOnce, useLoopedPhases, useReduce } from "./primitives";

type Row = { action: string; hash: string };
const ROWS: Row[] = [
  { action: "lookup_order", hash: "a1b2c3d4e5f6" },
  { action: "llm_completion", hash: "e5f6a7b8c9d0" },
  { action: "issue_refund", hash: "i9j0k1l2m3n4" },
  { action: "stripe.charge", hash: "m3n4o5p6q7r8" },
  { action: "send_receipt", hash: "q7r8s9t0u1v2" },
];
const BREAK_AT = 2;

type State = "checking" | "verified" | "tampered" | "broken";

export function ChainVerifyShowcase({ lift = false, landing = false }: { lift?: boolean; landing?: boolean }) {
  const reduce = useReduce();
  const { ref, inView } = useInViewOnce<HTMLDivElement>();
  // reveal rows 1..5 (phases 1-5), hold all-verified (5), tamper (6), hold.
  const phase = useLoopedPhases(inView, [700, 460, 460, 460, 460, 1700, 2600], reduce);
  const tampered = !reduce && phase === 6;
  const verifiedCount = reduce ? ROWS.length : Math.min(phase, ROWS.length);

  const stateOf = (i: number): State => {
    if (reduce) return "verified";
    if (tampered) return i < BREAK_AT ? "verified" : i === BREAK_AT ? "tampered" : "broken";
    return i < verifiedCount ? "verified" : "checking";
  };

  const allVerified = !tampered && verifiedCount >= ROWS.length;

  return (
    <div ref={ref}>
      <ShowcaseFrame lift={lift} landing={landing}>
        <div className="flex h-11 items-center gap-2 border-b border-border bg-surface px-4">
          <span className="text-[13px] font-medium text-foreground">Integrity</span>
          {!landing && <span className="ml-auto font-mono text-[11px] text-faint">session sess_billing_1188</span>}
        </div>

        <div className="bg-background px-4 py-3">
          {ROWS.map((r, i) => {
            const st = stateOf(i);
            const isLast = i === ROWS.length - 1;
            const linkBad = (st === "broken") || (st === "tampered");
            return (
              <div key={i} className="flex gap-3">
                {/* Spine */}
                <div className="flex flex-col items-center">
                  <span
                    className={cn(
                      "mt-3 grid h-4 w-4 shrink-0 place-items-center rounded-full border transition-colors duration-300",
                      st === "verified" && "border-verified bg-verified text-white",
                      st === "tampered" && "border-tampered bg-tampered text-white",
                      st === "broken" && "border-tampered/50 bg-card text-tampered/60",
                      st === "checking" && "border-border-strong bg-card text-transparent",
                    )}
                  >
                    {st === "tampered" ? <ShieldWarning size={10} weight="fill" /> : <Check size={10} weight="bold" />}
                  </span>
                  {!isLast && (
                    <span
                      className={cn(
                        "w-px flex-1 transition-colors duration-300",
                        i + 1 > BREAK_AT && tampered ? "bg-tampered/40" : "bg-border-strong",
                      )}
                    />
                  )}
                </div>

                {/* Row */}
                <div className={cn("mb-1 flex flex-1 items-center gap-3 rounded-md px-2 py-2 transition-colors duration-300", st === "tampered" && "bg-tampered/[0.05]")}>
                  <code className="w-[120px] shrink-0 font-mono text-[12.5px] text-foreground">{r.action}</code>
                  <span className="flex items-center gap-1.5 font-mono text-[11px] text-faint">
                    {linkBad && st === "broken" && <LinkBreak size={12} className="text-tampered/60" />}
                    {r.hash}…
                  </span>
                  <span className="ml-auto">
                    {st === "broken" ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-tampered/20 bg-tampered/[0.04] px-1.5 py-0.5 text-[11px] font-medium text-tampered/70">
                        <LinkBreak size={12} /> broken chain
                      </span>
                    ) : (
                      <IntegrityBadge valid={st === "checking" ? null : st === "verified"} />
                    )}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex h-10 items-center border-t border-border bg-surface px-4 text-[12px]">
          {tampered ? (
            <span className="inline-flex items-center gap-1.5 rounded-md bg-tampered/10 px-1.5 py-0.5 font-medium text-tampered">
              <ShieldWarning size={14} weight="fill" /> 1 of 5 failed verification
            </span>
          ) : allVerified ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-verified">
              <ShieldCheck size={14} weight="fill" /> All 5 events verified
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-muted">
              <ShieldCheck size={14} /> Verifying…
            </span>
          )}
          {!landing && <span className="ml-auto font-mono text-[11px] text-faint">recomputed · /api/verify</span>}
        </div>
      </ShowcaseFrame>
    </div>
  );
}

"use client";

/*
 * Auto-playing mini-demos for the landing feature sections. Creed's marketing
 * patterns (step machine, typewriter, waterfall text, height-animated
 * expand/accept, staggered chips, count-up) telling warg's loop:
 * record -> hold -> undo, then control/proof, then setup.
 *
 * EVERY demo is a snipped region of the actual product rendered at TRUE
 * console scale inside ConsoleFrame (the real toolbar grammar, 13px rows,
 * real glyph sizes). The narrow marketing column does the cropping — same
 * surface, same sizes, just less of it visible.
 *
 * PRODUCT TRUTH (from the console design system, DESIGN.md et al):
 *  - StatusGlyph carries state; NEVER filled green/amber status pills.
 *  - Mono ONLY for literal code: tool tokens (issue_refund), rule expressions
 *    (amount_usd >= 1000), hashes, keys. Amounts/dates/counts/names = Inter
 *    with tabular-nums.
 *  - Decision moments use the dual register: a plain-language self-contained
 *    consequence leads ("$25,000 is above your $1,000 approval limit."), the
 *    machine value supports quietly in mono beneath. NO reversibility taxonomy
 *    words (compensable/pivot/irreversible) at a decision.
 *  - Approve = the one filled indigo primary. Deny = quiet outline. Never green.
 *  - Demonstrate, never narrate: no "Live" pills, no "verified" footers.
 *
 * Every demo animates only transform/opacity/height inside a stable frame,
 * pauses off-screen, and parks on a resting frame under reduced motion.
 * Client-only mock data, no backend.
 */

import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, ArrowUUpLeft, Check, ShieldCheck, X } from "@phosphor-icons/react";
import { StatusGlyph } from "@/components/console/status-glyph";
import {
  ConsoleFrame,
  DemoCard,
  EASE,
  useCountUp,
  useLoopSequence,
  useTypewriter,
  WaterfallText,
} from "@/components/marketing/landing/demo-kit";
import { cn } from "@/lib/utils";

/* Shared bits ---------------------------------------------------------------- */

/** A tool token, the way the console renders calls: mono chip on a quiet wash.
 *  The token is code; any amount beside it is Inter (see ApprovalCard). */
function ToolToken({ children, className }: { children: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded bg-foreground/5 px-1.5 py-0.5 font-mono text-[11.5px] leading-[1.4] text-foreground",
        className,
      )}
    >
      {children}
    </span>
  );
}

/* ----- beat 1: record -------------------------------------------------------
 * Cause above, effect below. The task types into your agent's chat bar (the
 * part of your stack that doesn't change), and the console's Activity page —
 * the real rows, real scale — records each call as it lands, receipt included.
 */

const RECORD_PROMPT = "Refund order 1188, the customer was double charged.";
// 0 typing, 1 sent, 2 acting (rows land), 3 recorded (receipt), 4 rest.
// Step 0 is sized to the 30ms/char typewriter plus a short beat.
const RECORD_STEPS = [1900, 450, 1000, 850, 3200] as const;

export function RecordDemo() {
  const { ref, step, playing } = useLoopSequence(RECORD_STEPS, RECORD_STEPS.length - 1);
  const typed = useTypewriter(RECORD_PROMPT, playing && step === 0);

  return (
    <div ref={ref} className="w-full space-y-3">
      {/* Your agent's chat bar — untouched stack, the cause. */}
      <div className="flex items-center gap-2 rounded-[12px] border border-border bg-card py-1.5 pl-3.5 pr-1.5 shadow-[0_4px_16px_rgba(15,17,26,0.05)]">
        <span className="min-w-0 flex-1 truncate text-[13px] text-foreground">
          {step === 0 && typed ? (
            <>
              {typed}
              <span className="warg-caret" />
            </>
          ) : step >= 1 ? (
            RECORD_PROMPT
          ) : (
            <span className="text-faint">Ask your agent anything…</span>
          )}
        </span>
        <span
          className={cn(
            "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] transition-colors duration-200",
            (step === 0 && typed) || step === 1 ? "bg-accent text-white" : "bg-surface text-faint",
          )}
        >
          <ArrowUp size={14} weight="bold" />
        </span>
      </div>

      {/* The console — the effect. Rows land on the real Activity page. */}
      <ConsoleFrame title="Activity" meta="772 events">
        <div className="divide-y divide-border/70">
          {/* The stream is never empty: earlier evidence rests above, exactly
              like the live page. The new rows land beneath it. */}
          <div className="flex h-10 items-center gap-2.5 opacity-60">
            <StatusGlyph state="verified" size={14} tooltip={false} />
            <ToolToken>query</ToolToken>
            <span className="text-[12.5px] tabular-nums text-muted">orders</span>
            <span className="ml-auto text-[11.5px] text-faint">returns-bot</span>
            <span className="text-[11.5px] tabular-nums text-faint">09:41</span>
          </div>
          <motion.div
            initial={false}
            animate={{
              opacity: step >= 2 ? 1 : 0,
              transform: step >= 2 ? "translateY(0px)" : "translateY(6px)",
            }}
            transition={{ duration: 0.3, ease: EASE }}
            className="flex h-10 items-center gap-2.5"
          >
            <StatusGlyph state="verified" size={14} tooltip={false} />
            <span className="min-w-0 flex-1 truncate text-[13px] text-foreground">
              Drafted the refund for the double charge.
            </span>
            <span className="text-[11.5px] text-faint">returns-bot</span>
            <span className="text-[11.5px] tabular-nums text-faint">just now</span>
          </motion.div>
          <motion.div
            initial={false}
            animate={{
              opacity: step >= 2 ? 1 : 0,
              transform: step >= 2 ? "translateY(0px)" : "translateY(6px)",
            }}
            transition={{ duration: 0.3, delay: 0.12, ease: EASE }}
            className="flex h-10 items-center gap-2.5"
          >
            {step >= 3 ? (
              <StatusGlyph state="verified" size={14} tooltip={false} />
            ) : (
              <span className="inline-block h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-[1.5px] border-current border-t-transparent text-muted" />
            )}
            <ToolToken>issue_refund</ToolToken>
            <span className="text-[12.5px] tabular-nums text-secondary">$49.00</span>
            <span className="ml-auto text-[11.5px] tabular-nums text-faint">just now</span>
          </motion.div>
        </div>

        {/* The receipt: the part no log file has. Plain lead, mono machine
            support — hashed and chained to the event before it. */}
        <motion.div
          initial={false}
          animate={{
            opacity: step >= 3 ? 1 : 0,
            transform: step >= 3 ? "translateY(0px)" : "translateY(6px)",
          }}
          transition={{ duration: 0.3, ease: EASE }}
          className="mt-2 flex items-center gap-2 border-t border-border pt-2.5"
        >
          <span className="text-[12px] font-medium text-secondary">Recorded</span>
          <span className="truncate font-mono text-[11px] text-faint">
            hash 9f2c…41aa · prev 8b1d…03fe
          </span>
        </motion.div>

        <div className="mt-2 min-h-[36px] text-[12px] leading-relaxed text-muted">
          <WaterfallText
            text="Evidence, not logs: every call hashed and chained to the one before it, as it lands."
            play={step >= 4}
          />
        </div>
      </ConsoleFrame>
    </div>
  );
}

/* ----- beat 2: hold ----------------------------------------------------------
 * The decide moment on the real Approvals page: two calls land verified, a
 * wire transfer lands HELD; the decision card drops with the plain-language
 * consequence leading and the machine condition as quiet mono support, then
 * Approve (the one filled indigo primary) resolves it.
 */

// 0 feed + held row, 1 decision expanded, 2 approved.
const HOLD_STEPS = [1600, 3600, 3000] as const;

const HOLD_FEED = [
  { tool: "fetch_invoice", detail: "order 1188" },
  { tool: "draft_reply", detail: "" },
] as const;

export function HoldDemo() {
  const { ref, step, setStep } = useLoopSequence(HOLD_STEPS, 1);
  const approved = step >= 2;

  return (
    <div ref={ref} className="w-full">
      <ConsoleFrame title="Approvals" meta={approved ? "0 pending" : "1 pending"}>
        <div className="divide-y divide-border/70">
          {HOLD_FEED.map((row) => (
            <div key={row.tool} className="flex h-10 items-center gap-2.5">
              <StatusGlyph state="verified" size={14} tooltip={false} />
              <ToolToken>{row.tool}</ToolToken>
              {row.detail ? (
                <span className="text-[12.5px] tabular-nums text-muted">{row.detail}</span>
              ) : null}
              <span className="ml-auto text-[11.5px] text-faint">finance-bot</span>
            </div>
          ))}
          <div className="flex h-10 items-center gap-2.5">
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={approved ? "ok" : "held"}
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
                transition={{ duration: 0.22, ease: EASE }}
                className="inline-flex"
              >
                <StatusGlyph state={approved ? "verified" : "held"} size={14} tooltip={false} />
              </motion.span>
            </AnimatePresence>
            <ToolToken>wire_transfer</ToolToken>
            <span className="text-[12.5px] tabular-nums text-secondary">$25,000</span>
            <span className="ml-auto">
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={approved ? "approved" : "held-t"}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.22, ease: EASE }}
                  className={cn(
                    "text-[11.5px] font-medium",
                    approved ? "text-muted" : "text-blocked",
                  )}
                >
                  {approved ? "Approved" : "Held"}
                </motion.span>
              </AnimatePresence>
            </span>
          </div>
        </div>

        {/* Stable container (Emil: never animate height in a loop — the card
            was shrinking and regrowing every cycle). The decision card KEEPS
            its space; states crossfade in place with transform+opacity only. */}
        <div className="relative mt-3">
          <motion.div
            initial={false}
            animate={{
              opacity: approved ? 0 : 1,
              transform: approved ? "translateY(-4px)" : "translateY(0px)",
            }}
            transition={{ duration: 0.25, ease: EASE }}
            className={cn(approved && "pointer-events-none")}
            aria-hidden={approved}
          >
            <div className="rounded-[10px] border border-border bg-surface/60">
              <div className="px-3.5 pb-1 pt-3">
                <div className="text-[11px] font-medium text-muted">Why it stopped</div>
                {/* Dual register: the plain consequence leads, the machine
                    condition supports quietly beneath. */}
                <p className="mt-1 text-[13px] leading-snug text-foreground">
                  $25,000 is above your $1,000 approval limit.
                </p>
                <p className="mt-0.5 font-mono text-[11px] tabular-nums text-muted">
                  amount_usd &gt;= 1000 · observed 25000
                </p>
                <p className="mt-2 text-[12px] text-muted">If this is wrong, it&apos;s fixable.</p>
              </div>
              <div className="flex gap-2 px-3.5 py-3">
                <button
                  type="button"
                  tabIndex={approved ? -1 : 0}
                  onClick={() => setStep(0)}
                  className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded-md border border-border bg-card text-[12px] font-medium text-secondary transition-colors hover:border-tampered/40 hover:text-tampered"
                >
                  <X size={13} weight="bold" /> Deny
                </button>
                <button
                  type="button"
                  tabIndex={approved ? -1 : 0}
                  onClick={() => setStep(2)}
                  className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded-md bg-accent text-[12px] font-medium text-white transition-colors hover:bg-accent-hover"
                >
                  <Check size={13} weight="bold" /> Approve
                </button>
              </div>
            </div>
          </motion.div>
          <motion.p
            initial={false}
            animate={{
              opacity: approved ? 1 : 0,
              transform: approved ? "translateY(0px)" : "translateY(4px)",
            }}
            transition={{ duration: 0.25, delay: approved ? 0.1 : 0, ease: EASE }}
            className="pointer-events-none absolute inset-x-0 top-0 text-[12px] leading-relaxed text-muted"
          >
            Executed once on the agent&apos;s retry. The hold and your decision are
            both on the chain.
          </motion.p>
        </div>
      </ConsoleFrame>
    </div>
  );
}

/* ----- beat 3: undo ----------------------------------------------------------
 * The causal walk-back on the run's own page, in plain language (no taxonomy
 * words): a finished run's actions sit verified; the walk reverses them
 * newest-first. The charge is made whole by a forward compensating action;
 * the order is already committed, so undo stops there.
 */

// 0 resting (all verified), 1-3 reverse rows bottom-up, 4 done + summary.
const UNDO_STEPS = [1600, 900, 900, 900, 3400] as const;

const UNDO_ROWS = [
  { tool: "place_order", detail: "9912", note: "committed · undo stops here", stop: true },
  { tool: "charge_card", detail: "$184.00", note: "made whole by refund()", stop: false },
  { tool: "send_receipt", detail: "", note: "undone", stop: false },
  { tool: "provision_access", detail: "", note: "undone", stop: false },
] as const;

export function UndoDemo() {
  const { ref, step } = useLoopSequence(UNDO_STEPS, UNDO_STEPS.length - 1);
  // Rows reverse newest-first: list index 3 at step>=1, 2 at step>=2, 1 at step>=3.
  const reversedCount = Math.max(0, Math.min(step, 3));

  return (
    <div ref={ref} className="w-full">
      <ConsoleFrame title="Run" meta="4 steps · returns-bot">
        <div className="flex items-center gap-2 pb-2">
          <ArrowUUpLeft size={14} className="text-secondary" />
          <span className="text-[13px] font-medium text-foreground">Undo run</span>
          <AnimatePresence>
            {step >= 4 ? (
              <motion.span
                key="done"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25, ease: EASE }}
                className="ml-auto text-[11.5px] tabular-nums text-muted"
              >
                3 of 4 walked back
              </motion.span>
            ) : null}
          </AnimatePresence>
        </div>

        <div className="divide-y divide-border/70 border-t border-border/70">
          {UNDO_ROWS.map((row, i) => {
            // List renders oldest first; the walk reverses from the newest row up.
            const orderFromBottom = UNDO_ROWS.length - 1 - i; // 0 = newest
            const reversed = !row.stop && orderFromBottom < reversedCount;
            const active =
              !row.stop && orderFromBottom === reversedCount - 1 && step >= 1 && step <= 3;
            const showNote = row.stop ? step >= 4 : reversed;
            return (
              <motion.div
                key={row.tool}
                animate={{ backgroundColor: active ? "rgb(var(--surface))" : "rgba(0,0,0,0)" }}
                transition={{ duration: 0.3 }}
                className="flex h-10 items-center gap-2.5 rounded-md px-0.5"
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={reversed ? "reversed" : "verified"}
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.8 }}
                    transition={{ duration: 0.22, ease: EASE }}
                    className="inline-flex"
                  >
                    <StatusGlyph state={reversed ? "reversed" : "verified"} size={14} tooltip={false} />
                  </motion.span>
                </AnimatePresence>
                <ToolToken className={cn(reversed && "text-muted")}>{row.tool}</ToolToken>
                {row.detail ? (
                  <span
                    className={cn(
                      "whitespace-nowrap text-[12.5px] tabular-nums transition-colors duration-300",
                      reversed ? "text-faint" : "text-secondary",
                    )}
                  >
                    {row.detail}
                  </span>
                ) : null}
                <motion.span
                  initial={false}
                  animate={{ opacity: showNote ? 1 : 0 }}
                  transition={{ duration: 0.25, ease: EASE }}
                  className={cn(
                    "ml-auto whitespace-nowrap text-right text-[11.5px]",
                    row.stop ? "font-medium text-blocked" : "text-muted",
                  )}
                >
                  {row.stop ? (
                    row.note
                  ) : (
                    <>
                      {row.note.includes("refund()") ? (
                        <>
                          made whole by <span className="font-mono text-[10.5px]">refund()</span>
                        </>
                      ) : (
                        row.note
                      )}
                    </>
                  )}
                </motion.span>
              </motion.div>
            );
          })}
        </div>

        <div className="mt-2.5 min-h-[36px] text-[12px] leading-relaxed text-muted">
          <WaterfallText
            text="Undo walks the chain newest first, running forward actions that make things whole, and stops where the world already committed."
            play={step >= 4}
          />
        </div>
      </ConsoleFrame>
    </div>
  );
}

/* ----- 2-up A: rules (interactive toggle) ------------------------------------
 * The real Rules page grammar: a rule row with the console Toggle (indigo =
 * on). Flip it and the same action's fate changes in place, told by the
 * StatusGlyph and plain language, not filled pills.
 */

export function RuleToggleDemo() {
  const { ref, step, setStep } = useLoopSequence([3600, 3600] as const, 0);
  const hold = step === 0;

  return (
    <div ref={ref} className="mx-auto w-full max-w-[420px]">
      <ConsoleFrame title="Rules" meta={hold ? "1 active" : "0 active"}>
        <div className="flex items-center justify-between gap-4 pb-3">
          <div className="min-w-0">
            <div className="text-[13px] font-medium text-foreground">
              Hold refunds over $1,000
            </div>
            <p className="mt-0.5 font-mono text-[11px] tabular-nums text-muted">
              issue_refund · amount_usd &gt;= 1000
            </p>
          </div>
          {/* The console Toggle: on = accent fill, knob right. */}
          <button
            type="button"
            role="switch"
            aria-checked={hold}
            aria-label="Hold matching actions for approval"
            onClick={() => setStep(hold ? 1 : 0)}
            className={cn(
              "relative inline-flex h-[18px] w-[30px] shrink-0 items-center rounded-full transition-colors duration-200",
              hold ? "bg-accent" : "bg-foreground/20",
            )}
          >
            <span
              className={cn(
                "inline-block h-[14px] w-[14px] rounded-full bg-white shadow-[0_1px_2px_rgb(16_18_29_/_0.25)] transition-transform duration-200",
                hold ? "translate-x-[14px]" : "translate-x-[2px]",
              )}
            />
          </button>
        </div>

        <div className="border-t border-border pt-3">
          <div className="flex items-center gap-2.5">
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={hold ? "held" : "verified"}
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
                transition={{ duration: 0.22, ease: EASE }}
                className="inline-flex"
              >
                <StatusGlyph state={hold ? "held" : "verified"} size={15} tooltip={false} />
              </motion.span>
            </AnimatePresence>
            <ToolToken>issue_refund</ToolToken>
            <span className="text-[12.5px] tabular-nums text-secondary">$4,200</span>
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={hold ? "t-held" : "t-ok"}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.22, ease: EASE }}
                className={cn(
                  "ml-auto text-[11.5px] font-medium",
                  hold ? "text-blocked" : "text-muted",
                )}
              >
                {hold ? "Held" : "Recorded"}
              </motion.span>
            </AnimatePresence>
          </div>
          <p className="mt-2.5 min-h-[54px] text-[12px] leading-relaxed text-muted">
            {hold
              ? "$4,200 is above your $1,000 limit. The call waits mid-flight; nothing reaches the provider until someone approves."
              : "The call went through and the receipt landed on the chain. Your channel got the alert."}
          </p>
        </div>
      </ConsoleFrame>
    </div>
  );
}

/* ----- 2-up B: tamper detection ----------------------------------------------
 * The Integrity page's evidence card. The record verifies, then a stored field
 * is edited, the hash recomputes on read, and the exact break is named. Keys
 * and hashes are mono (code); the amount is Inter tabular-nums. Auto-plays.
 */

// 0 clean, 1 field edited, 2 recomputed (mismatch named), 3 hold.
const TAMPER_STEPS = [2600, 900, 1200, 3400] as const;

export function TamperDemo() {
  const { ref, step } = useLoopSequence(TAMPER_STEPS, TAMPER_STEPS.length - 1);
  const edited = step >= 1;
  const broken = step >= 2;

  return (
    <div ref={ref} className="mx-auto w-full max-w-[420px]">
      <ConsoleFrame title="Integrity" meta="recomputed on read">
        <div className="flex items-center gap-2.5">
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={broken ? "bad" : "ok"}
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              transition={{ duration: 0.22, ease: EASE }}
              className="inline-flex"
            >
              <StatusGlyph state={broken ? "tampered" : "verified"} size={15} tooltip={false} />
            </motion.span>
          </AnimatePresence>
          <ToolToken>issue_refund</ToolToken>
          <span className="font-mono text-[11px] text-faint">evt_0292</span>
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={broken ? "t-bad" : "t-ok"}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22, ease: EASE }}
              className={cn(
                "ml-auto text-[11.5px] font-medium",
                broken ? "text-tampered" : "text-muted",
              )}
            >
              {broken ? "Tampered" : "Verified"}
            </motion.span>
          </AnimatePresence>
        </div>

        <dl className="mt-3 space-y-1.5 border-t border-border pt-3">
          <div className="flex items-baseline gap-3 text-[12px]">
            <dt className="w-24 shrink-0 font-mono text-[11px] text-faint">amount_usd</dt>
            <dd>
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={edited ? "9800" : "4200"}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.22, ease: EASE }}
                  className={cn(
                    "inline-block rounded px-1 text-[12px] tabular-nums",
                    edited ? "bg-tampered/10 text-tampered" : "text-foreground",
                  )}
                >
                  {edited ? "9,800.00" : "4,200.00"}
                </motion.span>
              </AnimatePresence>
            </dd>
          </div>
          <div className="flex items-baseline gap-3 text-[12px]">
            <dt className="w-24 shrink-0 font-mono text-[11px] text-faint">stored hash</dt>
            <dd className="font-mono text-[11px] text-secondary">9f2c…41aa</dd>
          </div>
          <div className="flex items-baseline gap-3 text-[12px]">
            <dt className="w-24 shrink-0 font-mono text-[11px] text-faint">recomputed</dt>
            <dd
              className={cn(
                "font-mono text-[11px] transition-colors duration-300",
                broken ? "text-tampered" : "text-secondary",
              )}
            >
              {broken ? "e07b…d913" : "9f2c…41aa"}
            </dd>
          </div>
        </dl>

        <div className="mt-3 min-h-[36px] border-t border-border pt-2.5 text-[12px] leading-relaxed text-muted">
          <WaterfallText
            text="Every read recomputes the hash instead of trusting it. One changed byte and the break is named at the exact event."
            play={broken}
          />
        </div>
      </ConsoleFrame>
    </div>
  );
}

/* ----- 3-up 1: connect --------------------------------------------------------
 * One line of code. The gateway URL types itself into the client config and the
 * connection confirms in plain language. Code is the one legitimate mono block —
 * this is the DEV side of the product, so it stays an editor, not a console.
 */

const CONNECT_URL = "https://gateway.trywarg.com";
// 0 idle, 1 typing, 2 settled, 3 connected.
const CONNECT_STEPS = [800, 1100, 500, 3200] as const;

export function ConnectDemo() {
  const { ref, step, playing } = useLoopSequence(CONNECT_STEPS, CONNECT_STEPS.length - 1);
  const typed = useTypewriter(CONNECT_URL, playing && step === 1);
  const url = step >= 2 ? CONNECT_URL : typed;

  return (
    <div ref={ref} className="w-full">
      <DemoCard>
        <div className="flex items-center gap-1.5 pb-2.5">
          <span className="h-2 w-2 rounded-full bg-border-strong" />
          <span className="h-2 w-2 rounded-full bg-border-strong" />
          <span className="h-2 w-2 rounded-full bg-border-strong" />
          <span className="ml-auto font-mono text-[10px] text-faint">agent.py</span>
        </div>
        <div className="rounded-[10px] bg-surface px-3 py-2.5 font-mono text-[11px] leading-[1.9] text-secondary">
          <div>
            <span className="text-faint">client = </span>OpenAI(
          </div>
          <div className="pl-3">
            <span className="text-faint">base_url=</span>
            <span className="text-foreground">
              &quot;{url}
              {step === 1 ? <span className="warg-caret" /> : null}&quot;
            </span>
          </div>
          <div>)</div>
        </div>
        <div className="mt-3 flex min-h-[22px] items-center gap-1.5">
          <AnimatePresence>
            {step >= 3 ? (
              <motion.span
                key="ok"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25, ease: EASE }}
                className="inline-flex items-center gap-1.5"
              >
                <StatusGlyph state="verified" size={13} tooltip={false} />
                <span className="text-[12px] text-secondary">
                  Connected. Same models, same responses.
                </span>
              </motion.span>
            ) : null}
          </AnimatePresence>
        </div>
      </DemoCard>
    </div>
  );
}

/* ----- 3-up 2: stream -----------------------------------------------------------
 * Actions land in the console's Activity canvas as verified evidence, one after
 * another, at true console scale. No "live" pill, no narration: the rows and
 * the count ARE the demonstration.
 */

// 0-2 rows land, 3 hold with count.
const STREAM_STEPS = [900, 900, 900, 3400] as const;
const STREAM_ROWS = [
  { tool: "query", detail: "customers" },
  { tool: "draft_email", detail: "renewal" },
  { tool: "update_crm", detail: "acct 2214" },
] as const;
const STREAM_TARGET = 4471;

export function StreamDemo() {
  const { ref, step, playing } = useLoopSequence(STREAM_STEPS, STREAM_STEPS.length - 1);
  const count = useCountUp(STREAM_TARGET, step >= 3, playing);

  return (
    <div ref={ref} className="w-full">
      <ConsoleFrame title="Activity" meta="support-bot">
        <div className="divide-y divide-border/70">
          {STREAM_ROWS.map((row, i) => (
            <motion.div
              key={row.tool}
              initial={false}
              animate={{
                opacity: step >= i ? 1 : 0,
                transform: step >= i ? "translateY(0px)" : "translateY(8px)",
              }}
              transition={{ duration: 0.32, ease: EASE }}
              className="flex h-10 items-center gap-2.5"
            >
              <StatusGlyph state="verified" size={14} tooltip={false} />
              <ToolToken>{row.tool}</ToolToken>
              <span className="text-[12.5px] tabular-nums text-muted">{row.detail}</span>
              <span className="ml-auto text-[11.5px] tabular-nums text-faint">just now</span>
            </motion.div>
          ))}
        </div>
        <div className="mt-2 flex min-h-[24px] items-center border-t border-border pt-2 text-[12px] text-muted">
          <motion.span
            animate={{ opacity: step >= 3 ? 1 : 0 }}
            transition={{ duration: 0.25 }}
            className="tabular-nums"
          >
            {count.toLocaleString()} events recorded
          </motion.span>
        </div>
      </ConsoleFrame>
    </div>
  );
}

/* ----- 3-up 3: guard ------------------------------------------------------------
 * A rule assembles itself on the console's Rules canvas: the plain sentence
 * leads, the expression builds in mono beneath (it's code), then the console
 * toggle arms it. Staggered cascade straight from Creed's ScoreDemo.
 */

// 0-2 expression chips land, 3 outcome lands, 4 enabled.
const GUARD_STEPS = [900, 700, 700, 900, 3400] as const;

const GUARD_CHIPS = ["amount_usd", ">=", "1000"] as const;

export function GuardDemo() {
  const { ref, step } = useLoopSequence(GUARD_STEPS, GUARD_STEPS.length - 1);
  const enabled = step >= 4;

  return (
    <div ref={ref} className="w-full">
      <ConsoleFrame title="Rules" meta="new rule">
        <div className="flex items-center gap-2 pb-3">
          <ShieldCheck size={14} className="text-secondary" />
          <span className="text-[13px] font-medium text-foreground">
            Hold refunds over $1,000
          </span>
          {/* The console Toggle arms the rule: on = accent, knob right. */}
          <span
            className={cn(
              "relative ml-auto inline-flex h-[18px] w-[30px] shrink-0 items-center rounded-full transition-colors duration-300",
              enabled ? "bg-accent" : "bg-foreground/20",
            )}
            aria-hidden
          >
            <span
              className={cn(
                "inline-block h-[14px] w-[14px] rounded-full bg-white shadow-[0_1px_2px_rgb(16_18_29_/_0.25)] transition-transform duration-300",
                enabled ? "translate-x-[14px]" : "translate-x-[2px]",
              )}
            />
          </span>
        </div>

        <div className="rounded-[10px] border border-border bg-surface px-3 py-3">
          <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-muted">
            <span>When</span>
            {GUARD_CHIPS.map((chip, i) => (
              <motion.span
                key={chip}
                initial={false}
                animate={{
                  opacity: step >= i ? 1 : 0,
                  transform: step >= i ? "translateY(0px)" : "translateY(4px)",
                }}
                transition={{ duration: 0.26, ease: EASE }}
                className="inline-flex items-center rounded-md border border-border bg-card px-1.5 py-0.5 font-mono text-[11px] text-foreground"
              >
                {chip}
              </motion.span>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[12px] text-muted">
            <span>then</span>
            <motion.span
              initial={false}
              animate={{
                opacity: step >= 3 ? 1 : 0,
                transform: step >= 3 ? "translateY(0px)" : "translateY(4px)",
              }}
              transition={{ duration: 0.26, ease: EASE }}
              className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-1.5 py-0.5 text-[11px] font-medium text-foreground"
            >
              <StatusGlyph state="held" size={11} tooltip={false} />
              hold for approval
            </motion.span>
          </div>
        </div>

        <div className="mt-3 min-h-[36px] text-[12px] leading-relaxed text-muted">
          <WaterfallText
            text="Written once, enforced everywhere: the gateway, the MCP proxy, and the SDK."
            play={enabled}
          />
        </div>
      </ConsoleFrame>
    </div>
  );
}

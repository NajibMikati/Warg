"use client";

/*
 * Ask warg — the CONVERSATIONAL SURFACE of warg's agent (mirrors Linear's "Ask
 * Linear"). Per Linear's model the agent is a first-class workspace ACTOR — a
 * teammate you ask, @-mention, and assign work to — and this panel is ONE surface
 * of it, not a generic chatbot and not search. Its configuration home is
 * Settings → AI & Agents (linked from the header); a future pass makes it an actor
 * on records (approvals, runs) via the same actor treatment as the non-human
 * __governance__/System actor. This file is only the conversational shell.
 *
 * A quiet pill tucked into the canvas's bottom-right corner POPS OUT a floating card
 * anchored to that same corner: transform-origin bottom-right, scale + fade, 200ms
 * strong ease-out. The panel is an "occasional" overlay (not a keyboard-spammed
 * action), so it earns a standard entrance per the animation standards, and as a true
 * floating overlay it carries the one allowed soft shadow (DESIGN §6).
 *
 * Presentational for now: the welcome state, suggestions, and composer match Linear's
 * layout; submitting echoes the message and a "coming soon" note — the real assistant is
 * wired later in its own deliberate pass. Composed from the design tokens.
 */

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Sparkle, X, ArrowUp, GearSix } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

type Msg = { role: "user" | "warg"; text: string };

const SUGGESTIONS = [
  "Summarize today's approvals",
  "Which runs were tampered with?",
  "Explain the last reversal",
];

const COMING_SOON =
  "The warg assistant isn't wired up yet — this is a preview of where it'll live. Ask away once it's connected.";

export function AskWarg() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Msg[]>([]);
  const wrapRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  // Close on Escape / outside click while open.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [open]);

  // Focus the composer on open; keep the hidden panel out of the tab order.
  useEffect(() => {
    panelRef.current?.toggleAttribute("inert", !open);
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  const send = (text: string) => {
    const t = text.trim();
    if (!t) return;
    setMessages((m) => [...m, { role: "user", text: t }, { role: "warg", text: COMING_SOON }]);
    setInput("");
  };

  return (
    <div ref={wrapRef} className="absolute bottom-2.5 right-2.5 z-30">
      {/* Pop-out panel — anchored to the corner, grows up-left from the trigger. */}
      <div
        ref={panelRef}
        role="dialog"
        aria-label="Ask warg"
        aria-hidden={!open}
        className={cn(
          "absolute bottom-[calc(100%+8px)] right-0 flex h-[460px] max-h-[calc(100vh-7rem)] w-[360px] max-w-[calc(100vw-2rem)] origin-bottom-right flex-col overflow-hidden rounded-frame border border-border bg-card shadow-[0_16px_48px_-12px_rgba(0,0,0,0.28)] transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]",
          open
            ? "pointer-events-auto scale-100 opacity-100"
            : "pointer-events-none scale-95 opacity-0",
        )}
      >
        <div className="flex h-11 shrink-0 items-center gap-2 border-b border-border px-3">
          <span className="rounded-full bg-accent/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-accent">
            Beta
          </span>
          <span className="text-[13px] font-medium text-foreground">New chat</span>
          <Link
            href="/console/settings/agents"
            onClick={() => setOpen(false)}
            aria-label="Agent settings"
            title="AI & Agents settings"
            className="ml-auto grid h-7 w-7 place-items-center rounded-control text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
          >
            <GearSix size={15} />
          </Link>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close"
            className="grid h-7 w-7 place-items-center rounded-control text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
          >
            <X size={15} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center px-6 text-center">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-accent/10 text-accent">
                <Sparkle size={20} weight="fill" />
              </span>
              <h2 className="mt-3 text-[14px] font-semibold text-foreground">Ask warg</h2>
              <p className="mt-1 text-pretty text-[12.5px] leading-relaxed text-muted">
                Ask anything about your agents, runs, approvals, and integrity.
              </p>
              <div className="mt-4 flex w-full flex-col gap-1.5">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      setInput(s);
                      inputRef.current?.focus();
                    }}
                    className="rounded-control border border-border bg-background px-2.5 py-1.5 text-left text-[12.5px] text-secondary outline-none transition-colors duration-150 hover:border-border-strong hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
                  >
                    {s}
                  </button>
                ))}
              </div>
              <p className="mt-4 text-[11px] text-faint">@ to mention a run, agent, or rule</p>
            </div>
          ) : (
            <div className="flex flex-col gap-3 p-3">
              {messages.map((m, i) => (
                <div
                  key={i}
                  className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}
                >
                  <div
                    className={cn(
                      "max-w-[85%] text-pretty rounded-surface px-3 py-2 text-[12.5px] leading-relaxed",
                      m.role === "user"
                        ? "bg-accent text-white"
                        : "bg-foreground/[0.05] text-secondary",
                    )}
                  >
                    {m.text}
                  </div>
                </div>
              ))}
              <div ref={endRef} />
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
          className="flex shrink-0 items-end gap-2 border-t border-border p-2.5"
        >
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(input);
              }
            }}
            rows={1}
            placeholder="Ask warg…"
            className="max-h-28 min-h-[34px] flex-1 resize-none rounded-control border border-border bg-background px-2.5 py-1.5 text-[13px] outline-none transition-colors duration-150 placeholder:text-faint focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30"
          />
          <button
            type="submit"
            disabled={!input.trim()}
            aria-label="Send"
            className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-control bg-accent text-white outline-none transition-[background-color,opacity] duration-150 hover:bg-accent-hover focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-40 motion-safe:active:scale-[0.98]"
          >
            <ArrowUp size={16} weight="bold" />
          </button>
        </form>
      </div>

      {/* Trigger — quiet pill in the corner; mirrors Linear's placement + glyph. */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Ask warg"
        aria-expanded={open}
        className={cn(
          "flex h-7 items-center gap-1.5 rounded-full border bg-card/70 px-2.5 text-[12px] font-medium shadow-sm backdrop-blur-sm outline-none transition-colors duration-150 hover:border-border hover:bg-card focus-visible:ring-2 focus-visible:ring-accent/50",
          open ? "border-border text-foreground" : "border-border/60 text-muted hover:text-foreground",
        )}
      >
        <Sparkle size={13} weight="fill" className="text-accent/80" />
        Ask warg
      </button>
    </div>
  );
}

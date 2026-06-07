"use client";

import { useState } from "react";
import { Copy, Check, OpenAiLogo, Asterisk, ThumbsUp, ThumbsDown } from "@phosphor-icons/react";

/*
 * Right-rail "Ask AI" tools for the docs — mirrors the Supabase docs pattern
 * (Copy as Markdown · Ask ChatGPT · Ask Claude) plus a lightweight "Is this
 * helpful?" prompt. Rendered into Nextra's TOC via `toc.extraContent`, then
 * floated above "On this page" with CSS (see docs-overrides.css).
 *
 * Pages-Router docs don't load Tailwind, so this leans on plain classes that the
 * docs stylesheet hooks into; only trivial state lives here.
 */

const askPrompt = (url: string) =>
  `I'm reading the Warg documentation at ${url}. Please read that page, then help me with questions about it.`;

function openAssistant(base: string) {
  if (typeof window === "undefined") return;
  const q = encodeURIComponent(askPrompt(window.location.href));
  window.open(`${base}${q}`, "_blank", "noopener,noreferrer");
}

export function DocsAiTools() {
  const [copied, setCopied] = useState(false);
  const [vote, setVote] = useState<"up" | "down" | null>(null);

  async function copyAsMarkdown() {
    if (typeof document === "undefined") return;
    const el = document.querySelector(".nextra-content");
    const heading = (document.querySelector(".nextra-content h1")?.textContent ?? document.title).trim();
    const body = el instanceof HTMLElement ? el.innerText.trim() : "";
    const url = window.location.href;
    const text = `# ${heading}\n\nSource: ${url}\n\n${body}`;

    // Async Clipboard API first; fall back to a hidden textarea + execCommand for
    // browsers/contexts where it's blocked. Either way we flash the confirmation.
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      } catch {
        /* both paths blocked — still confirm so the UI isn't a dead end */
      }
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="warg-aside">
      <section className="warg-aside-block">
        <p className="warg-aside-label">Ask AI</p>
        <button type="button" className="warg-aside-action" onClick={copyAsMarkdown}>
          {copied ? <Check size={15} weight="bold" /> : <Copy size={15} />}
          <span>{copied ? "Copied" : "Copy as Markdown"}</span>
        </button>
        <button
          type="button"
          className="warg-aside-action"
          onClick={() => openAssistant("https://chatgpt.com/?hints=search&q=")}
        >
          <OpenAiLogo size={15} />
          <span>Ask ChatGPT</span>
        </button>
        <button
          type="button"
          className="warg-aside-action"
          onClick={() => openAssistant("https://claude.ai/new?q=")}
        >
          <Asterisk size={15} weight="bold" />
          <span>Ask Claude</span>
        </button>
      </section>

      <section className="warg-aside-block">
        <p className="warg-aside-label">Is this page helpful?</p>
        {vote ? (
          <p className="warg-aside-thanks">Thanks for the feedback.</p>
        ) : (
          <div className="warg-aside-vote">
            <button type="button" aria-label="Yes, helpful" onClick={() => setVote("up")}>
              <ThumbsUp size={15} />
            </button>
            <button type="button" aria-label="No, not helpful" onClick={() => setVote("down")}>
              <ThumbsDown size={15} />
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

"use client";

/*
 * Ask warg — the CONVERSATIONAL SURFACE of warg's agent (mirrors Linear's "Ask
 * Linear"). Per Linear's model the agent is a first-class workspace ACTOR — a
 * teammate you ask, @-mention, and assign work to — and this panel is ONE surface
 * of it, not a generic chatbot and not search. Its configuration home is
 * Settings → AI & Agents (linked from the welcome state); a future pass makes it an
 * actor on records (approvals, runs) via the same actor treatment as the non-human
 * __governance__/System actor. This file is only the conversational shell.
 *
 * Trigger — a QUIET ghost affordance (icon + "Ask warg" + a history icon) docked to the
 * shell's bottom-right corner (the strip the shortened canvas + rail leave below them),
 * no fill/border/resting-shadow (Linear's "Ask Linear").
 * It POPS OUT a floating CARD over the canvas, anchored to that corner: transform-origin
 * bottom-right, scale + fade, 200ms strong ease-out. The card is its own window —
 * radius-surface, soft overlay shadow (the one allowed resting shadow, DESIGN §6), with
 * expand / minimize / close controls and a Beta tag — NOT a layout-pushing drawer.
 *
 * Presentational for now: the welcome state, suggestions, and composer match Linear's
 * layout; submitting echoes the message and a "coming soon" note — the real assistant is
 * wired later in its own deliberate pass. Composed from the design tokens.
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Sparkle,
  X,
  ArrowUp,
  ClockCounterClockwise,
  CornersOut,
  CornersIn,
  Minus,
  Robot,
  Path,
  NotePencil,
  TrashSimple,
  ShieldWarning,
  CurrencyDollar,
  Stamp,
  type Icon,
} from "@phosphor-icons/react";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";
import { cn } from "@/lib/utils";

/* ── @-mention: turn the composer into a way to point warg at a specific record ──
 * Typing "@" opens a picker of this workspace's agents and recent runs; choosing
 * one inserts a precise handle (the agent_id or run id) the assistant can look up
 * with its tools. The list is fetched once, lazily, on the first "@" — no cost
 * until used, and zero LLM involvement in the picker itself. */
type MentionItem = { type: "agent" | "run"; id: string; label: string };
type ActiveMention = { query: string; start: number; end: number };

/** The "@token" being typed at the caret, if any (no whitespace inside it). */
function activeMention(text: string, caret: number): ActiveMention | null {
  const upto = text.slice(0, caret);
  const m = upto.match(/(?:^|\s)@([\w-]*)$/);
  if (!m) return null;
  const query = m[1];
  return { query, start: caret - query.length - 1, end: caret };
}

type Msg = { role: "user" | "warg"; text: string };

const SUGGESTIONS: { icon: Icon; text: string }[] = [
  { icon: Stamp, text: "Summarize today's approvals" },
  { icon: ShieldWarning, text: "Which runs were tampered with?" },
  { icon: CurrencyDollar, text: "What's costing the most?" },
];

/* Decoupled bridge so any record (a run, an agent) can open Ask warg pre-filled
 * and on-demand — the AI half of the feature. Hover teaches the generic terms for
 * free; clicking "Ask warg about this" spends one cheap Haiku call on THIS record. */
export const ASK_WARG_EVENT = "ask-warg:ask";
export function askWarg(prompt: string) {
  if (typeof window === "undefined" || !prompt.trim()) return;
  window.dispatchEvent(new CustomEvent(ASK_WARG_EVENT, { detail: { prompt } }));
}

/* ── A past conversation, persisted to localStorage so the history button works ── */
type Chat = { id: string; title: string; messages: Msg[]; updatedAt: number };
const STORE_KEY = "warg.chats.v1";

function loadChats(): Chat[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Chat[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
function saveChats(chats: Chat[]) {
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(chats.slice(0, 30)));
  } catch {
    // localStorage can be unavailable (private mode); history is best-effort.
  }
}
function chatTitle(messages: Msg[]): string {
  const first = messages.find((m) => m.role === "user")?.text ?? "New chat";
  return first.length > 56 ? `${first.slice(0, 56)}…` : first;
}
function relTime(ts: number): string {
  const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  return `${d}d ago`;
}

/* ── Minimal, dependency-free markdown for warg's replies ─────────────────────
 * The model is told to format with **bold**, `code`, and bullet/numbered lists.
 * We render exactly those (plus paragraphs) as React nodes — never raw HTML, so
 * there is no injection surface. Anything else falls through as plain text. */
function mdInline(text: string, keyBase: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*([^*]+)\*\*|`([^`]+)`)/;
  let rest = text;
  let k = 0;
  for (;;) {
    const m = rest.match(re);
    if (!m || m.index === undefined) {
      if (rest) out.push(rest);
      break;
    }
    if (m.index > 0) out.push(rest.slice(0, m.index));
    if (m[2] !== undefined) {
      out.push(
        <strong key={`${keyBase}-b${k++}`} className="font-semibold text-foreground">
          {m[2]}
        </strong>,
      );
    } else if (m[3] !== undefined) {
      out.push(
        <code
          key={`${keyBase}-c${k++}`}
          className="rounded bg-foreground/[0.08] px-1 py-0.5 font-mono text-[11px]"
        >
          {m[3]}
        </code>,
      );
    }
    rest = rest.slice(m.index + m[0].length);
  }
  return out;
}

function Markdown({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);
  const blocks: ReactNode[] = [];
  let i = 0;
  let k = 0;
  const isBullet = (l: string) => /^\s*[-*]\s+/.test(l);
  const isNumber = (l: string) => /^\s*\d+\.\s+/.test(l);
  while (i < lines.length) {
    const line = lines[i];
    if (/^\s*$/.test(line)) {
      i++;
      continue;
    }
    if (isBullet(line)) {
      const items: string[] = [];
      while (i < lines.length && isBullet(lines[i])) items.push(lines[i++].replace(/^\s*[-*]\s+/, ""));
      blocks.push(
        <ul key={`u${k++}`} className="list-disc space-y-1 pl-4">
          {items.map((it, j) => (
            <li key={j}>{mdInline(it, `u${k}-${j}`)}</li>
          ))}
        </ul>,
      );
      continue;
    }
    if (isNumber(line)) {
      const items: string[] = [];
      while (i < lines.length && isNumber(lines[i])) items.push(lines[i++].replace(/^\s*\d+\.\s+/, ""));
      blocks.push(
        <ol key={`o${k++}`} className="list-decimal space-y-1 pl-4">
          {items.map((it, j) => (
            <li key={j}>{mdInline(it, `o${k}-${j}`)}</li>
          ))}
        </ol>,
      );
      continue;
    }
    const para: string[] = [line];
    i++;
    while (i < lines.length && !/^\s*$/.test(lines[i]) && !isBullet(lines[i]) && !isNumber(lines[i])) {
      para.push(lines[i++]);
    }
    blocks.push(<p key={`p${k++}`}>{mdInline(para.join(" "), `p${k}`)}</p>);
  }
  return <div className="space-y-2">{blocks}</div>;
}

/** Derive the page the user is on (and any run id) so "explain this" has context. */
function pageContext(pathname: string | null): { page?: string; runId?: string } {
  if (!pathname) return {};
  const runMatch = pathname.match(/\/runs\/([^/?]+)/);
  const PAGES: [string, string][] = [
    ["/console/monitor/runs/", "Run detail"],
    ["/console/monitor/runs", "Runs"],
    ["/console/monitor/approvals", "Approvals"],
    ["/console/monitor/agents", "Agents"],
    ["/console/monitor/costs", "Costs"],
    ["/console/monitor", "Activity"],
    ["/console/governance/rules", "Rules"],
    ["/console/governance/tiers", "Trust tiers"],
    ["/console/governance/activity", "Rule activity"],
    ["/console/reversibility", "Reversals"],
    ["/console/integrity", "Checkpoints"],
    ["/console/settings", "Settings"],
    ["/console", "Overview"],
  ];
  const page = PAGES.find(([p]) => pathname.startsWith(p))?.[1];
  return {
    ...(page ? { page } : {}),
    ...(runMatch ? { runId: decodeURIComponent(runMatch[1]) } : {}),
  };
}

export function AskWarg() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [busy, setBusy] = useState(false);

  // @-mention picker state.
  const [mention, setMention] = useState<ActiveMention | null>(null);
  const [mentionItems, setMentionItems] = useState<MentionItem[]>([]);
  const [mentionIndex, setMentionIndex] = useState(0);
  const mentionLoaded = useRef(false);

  // Chat history (persisted to localStorage so it survives close/reload).
  const [chats, setChats] = useState<Chat[]>([]);
  const [chatId, setChatId] = useState<string | null>(null);
  const chatIdRef = useRef<string | null>(null);
  chatIdRef.current = chatId;
  const [showHistory, setShowHistory] = useState(false);

  useEffect(() => {
    setChats(loadChats());
  }, []);

  /** Upsert the active thread into history (newest first), and persist. */
  const persistChat = useCallback((id: string, msgs: Msg[]) => {
    if (msgs.length === 0) return;
    setChats((prev) => {
      const chat: Chat = { id, title: chatTitle(msgs), messages: msgs, updatedAt: Date.now() };
      const next = [chat, ...prev.filter((c) => c.id !== id)].slice(0, 30);
      saveChats(next);
      return next;
    });
  }, []);

  // Minimize hides the card but keeps the thread; New chat / close start fresh.
  const minimize = () => setOpen(false);
  const newChat = () => {
    setMessages([]);
    setInput("");
    setChatId(null);
    setShowHistory(false);
    requestAnimationFrame(() => inputRef.current?.focus());
  };
  const close = () => {
    setOpen(false);
    setShowHistory(false);
    newChat();
  };
  const openChat = (c: Chat) => {
    setMessages(c.messages);
    setChatId(c.id);
    setShowHistory(false);
  };
  const deleteChat = (id: string) => {
    setChats((prev) => {
      const next = prev.filter((c) => c.id !== id);
      saveChats(next);
      return next;
    });
    if (chatIdRef.current === id) newChat();
  };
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
  }, [messages, busy]);

  const send = async (text: string) => {
    const t = text.trim();
    if (!t || busy) return;
    setShowHistory(false);
    // Pin (or start) this thread's id so the whole exchange lands in one history entry.
    const id =
      chatIdRef.current ??
      (typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `c${Date.now()}`);
    if (!chatIdRef.current) {
      chatIdRef.current = id;
      setChatId(id);
    }
    const next: Msg[] = [...messages, { role: "user", text: t }];
    setMessages(next);
    setInput("");
    setBusy(true);
    let reply: Msg;
    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages: next, context: pageContext(pathname) }),
      });
      const data = (await res.json()) as { text?: string };
      reply = { role: "warg", text: data.text?.trim() || "Sorry, I had trouble answering that." };
    } catch {
      reply = { role: "warg", text: "I couldn't reach the server. Try again in a moment." };
    } finally {
      setBusy(false);
    }
    setMessages([...next, reply]);
    persistChat(id, [...next, reply]);
  };

  // Keep the latest send reachable from the global listener without re-binding it.
  const sendRef = useRef(send);
  sendRef.current = send;
  useEffect(() => {
    const onAsk = (e: Event) => {
      const prompt = (e as CustomEvent<{ prompt?: string }>).detail?.prompt;
      if (typeof prompt === "string" && prompt.trim()) {
        setOpen(true);
        setExpanded(false);
        void sendRef.current(prompt);
      }
    };
    window.addEventListener(ASK_WARG_EVENT, onAsk);
    return () => window.removeEventListener(ASK_WARG_EVENT, onAsk);
  }, []);

  // Lazy-load mentionable records once, on the first "@".
  const loadMentions = useCallback(async () => {
    if (mentionLoaded.current) return;
    mentionLoaded.current = true;
    try {
      const [aRes, rRes] = await Promise.all([
        fetch(`/api/agents?account_id=${encodeURIComponent(ACCOUNT)}`, { cache: "no-store" }),
        fetch(`/api/runs?account_id=${encodeURIComponent(ACCOUNT)}&limit=15`, { cache: "no-store" }),
      ]);
      const a = (await aRes.json()) as { agents?: { agent_id: string }[] };
      const r = (await rRes.json()) as { runs?: { id: string; intent?: string | null }[] };
      const items: MentionItem[] = [];
      for (const ag of a.agents ?? []) items.push({ type: "agent", id: ag.agent_id, label: ag.agent_id });
      for (const run of r.runs ?? [])
        items.push({ type: "run", id: run.id, label: run.intent?.trim() || run.id });
      setMentionItems(items);
    } catch {
      mentionLoaded.current = false; // allow a retry on the next "@"
    }
  }, []);

  const mentionMatches = useMemo(() => {
    if (!mention) return [];
    const q = mention.query.toLowerCase();
    const items = q
      ? mentionItems.filter(
          (it) => it.label.toLowerCase().includes(q) || it.id.toLowerCase().includes(q),
        )
      : mentionItems;
    return items.slice(0, 6);
  }, [mention, mentionItems]);

  const onInput = (e: ChangeEvent<HTMLTextAreaElement>) => {
    const v = e.target.value;
    setInput(v);
    const caret = e.target.selectionStart ?? v.length;
    const m = activeMention(v, caret);
    setMention(m);
    if (m) {
      setMentionIndex(0);
      void loadMentions();
    }
  };

  const applyMention = (it: MentionItem) => {
    if (!mention) return;
    const before = input.slice(0, mention.start);
    const after = input.slice(mention.end);
    const token = `@${it.id} `;
    const next = before + token + after;
    setInput(next);
    setMention(null);
    const caret = (before + token).length;
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(caret, caret);
      }
    });
  };

  const mentionOpen = mention !== null && mentionMatches.length > 0;

  return (
    <div ref={wrapRef} className="absolute bottom-2 right-4 z-30">
      {/* Pop-out panel — anchored to the corner, grows up-left from the trigger. */}
      <div
        ref={panelRef}
        role="dialog"
        aria-label="Ask warg"
        aria-hidden={!open}
        className={cn(
          "absolute bottom-[calc(100%+8px)] right-0 flex max-h-[calc(100vh-7rem)] max-w-[calc(100vw-2rem)] origin-bottom-right flex-col overflow-hidden rounded-surface border border-border bg-card shadow-[0_16px_48px_-12px_rgba(0,0,0,0.28)] transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]",
          expanded ? "h-[600px] w-[440px]" : "h-[460px] w-[360px]",
          open
            ? "pointer-events-auto scale-100 opacity-100"
            : "pointer-events-none scale-95 opacity-0",
        )}
      >
        <div className="flex h-11 shrink-0 items-center gap-2 border-b border-border px-3">
          <span className="rounded-full bg-accent/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-accent">
            Beta
          </span>
          <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground">
            {showHistory ? "History" : messages.length > 0 ? chatTitle(messages) : "New chat"}
          </span>
          {/* Left actions: start a fresh chat, browse past chats. */}
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={newChat}
              aria-label="New chat"
              title="New chat"
              className="grid h-7 w-7 place-items-center rounded-control text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
            >
              <NotePencil size={15} />
            </button>
            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              aria-label="Chat history"
              aria-pressed={showHistory}
              title="Chat history"
              className={cn(
                "grid h-7 w-7 place-items-center rounded-control outline-none transition-colors duration-150 hover:bg-foreground/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50",
                showHistory ? "bg-foreground/[0.06] text-foreground" : "text-muted",
              )}
            >
              <ClockCounterClockwise size={15} />
            </button>
          </div>
          {/* Floating-window controls (Linear): expand / minimize / close, top-right. */}
          <div className="flex items-center gap-0.5 border-l border-border pl-1">
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-label={expanded ? "Shrink" : "Expand"}
              aria-pressed={expanded}
              className="grid h-7 w-7 place-items-center rounded-control text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
            >
              {expanded ? <CornersIn size={15} /> : <CornersOut size={15} />}
            </button>
            <button
              type="button"
              onClick={minimize}
              aria-label="Minimize"
              className="grid h-7 w-7 place-items-center rounded-control text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
            >
              <Minus size={15} />
            </button>
            <button
              type="button"
              onClick={close}
              aria-label="Close"
              className="grid h-7 w-7 place-items-center rounded-control text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {showHistory ? (
            chats.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center px-6 text-center">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-foreground/[0.05] text-muted">
                  <ClockCounterClockwise size={18} />
                </span>
                <p className="mt-3 text-[12.5px] text-muted">No past chats yet.</p>
              </div>
            ) : (
              <ul className="flex flex-col p-1.5">
                {chats.map((c) => (
                  <li key={c.id} className="group relative">
                    <button
                      type="button"
                      onClick={() => openChat(c)}
                      className={cn(
                        "flex w-full flex-col gap-0.5 rounded-control px-2.5 py-2 pr-8 text-left outline-none transition-colors duration-150 hover:bg-foreground/[0.05] focus-visible:bg-foreground/[0.05]",
                        c.id === chatId && "bg-foreground/[0.05]",
                      )}
                    >
                      <span className="truncate text-[12.5px] text-secondary">{c.title}</span>
                      <span className="text-[11px] text-faint">{relTime(c.updatedAt)}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteChat(c.id)}
                      aria-label="Delete chat"
                      className="absolute right-1.5 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-control text-faint opacity-0 outline-none transition-[opacity,color] duration-150 hover:text-tampered focus-visible:opacity-100 group-hover:opacity-100"
                    >
                      <TrashSimple size={13} />
                    </button>
                  </li>
                ))}
              </ul>
            )
          ) : messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center px-6 text-center">
              <Sparkle size={24} weight="regular" className="text-faint" />
              <h2 className="mt-3 text-[15px] font-semibold text-foreground">Ask warg</h2>
              <p className="mt-1 max-w-[260px] text-pretty text-[12.5px] leading-relaxed text-muted">
                Ask anything about your agents, runs, approvals, and integrity.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {SUGGESTIONS.map(({ icon: SuggestIcon, text }) => (
                  <button
                    key={text}
                    type="button"
                    onClick={() => void send(text)}
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1.5 text-[12px] text-secondary outline-none transition-colors duration-150 hover:border-border-strong hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50"
                  >
                    <SuggestIcon size={13} className="text-muted" />
                    {text}
                  </button>
                ))}
              </div>
              <p className="mt-5 flex items-center justify-center gap-1.5 text-[11.5px] text-muted">
                <kbd className="grid h-[18px] min-w-[18px] place-items-center rounded border border-border bg-background px-1 text-[11px] font-medium text-muted">
                  @
                </kbd>
                to mention a run or agent
              </p>
              <Link
                href="/console/settings/agents"
                onClick={() => setOpen(false)}
                className="mt-2 rounded-control text-[11px] text-faint underline-offset-2 outline-none transition-colors duration-150 hover:text-muted hover:underline focus-visible:ring-2 focus-visible:ring-accent/50"
              >
                Manage in Settings → AI &amp; Agents
              </Link>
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
                    {m.role === "warg" ? <Markdown text={m.text} /> : m.text}
                  </div>
                </div>
              ))}
              {busy && (
                <div className="flex justify-start">
                  <div className="flex items-center gap-1 rounded-surface bg-foreground/[0.05] px-3 py-2.5">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted [animation-delay:-0.2s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted [animation-delay:-0.1s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted" />
                  </div>
                </div>
              )}
              <div ref={endRef} />
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
          className="relative shrink-0 p-2.5"
        >
          {/* @-mention picker — floats above the composer; choosing inserts a handle. */}
          {mentionOpen && (
            <div className="absolute bottom-full left-2.5 right-2.5 mb-1 max-h-56 overflow-y-auto rounded-control border border-border bg-card py-1 shadow-lg">
              {mentionMatches.map((it, i) => (
                <button
                  key={`${it.type}:${it.id}`}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    applyMention(it);
                  }}
                  onMouseEnter={() => setMentionIndex(i)}
                  className={cn(
                    "flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[12.5px] outline-none",
                    i === mentionIndex ? "bg-foreground/[0.06]" : "hover:bg-foreground/[0.04]",
                  )}
                >
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded bg-foreground/[0.05] text-muted">
                    {it.type === "agent" ? <Robot size={13} /> : <Path size={13} />}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-secondary">{it.label}</span>
                  <span className="shrink-0 text-[10.5px] uppercase tracking-wide text-faint">
                    {it.type}
                  </span>
                </button>
              ))}
            </div>
          )}
          {/* One rounded composer (Linear): the field, then a toolbar row underneath. */}
          <div className="flex flex-col gap-1.5 rounded-xl border border-border bg-background px-3 py-2 transition-[border-color,box-shadow] duration-150 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20">
            <textarea
              ref={inputRef}
              value={input}
              onChange={onInput}
              onKeyDown={(e) => {
                if (mentionOpen) {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setMentionIndex((i) => (i + 1) % mentionMatches.length);
                    return;
                  }
                  if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setMentionIndex((i) => (i - 1 + mentionMatches.length) % mentionMatches.length);
                    return;
                  }
                  if (e.key === "Enter" || e.key === "Tab") {
                    e.preventDefault();
                    applyMention(mentionMatches[mentionIndex]);
                    return;
                  }
                  if (e.key === "Escape") {
                    e.preventDefault();
                    setMention(null);
                    return;
                  }
                }
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send(input);
                }
              }}
              rows={1}
              placeholder="Ask warg…"
              className="max-h-28 min-h-[24px] w-full resize-none bg-transparent text-[13px] leading-relaxed outline-none placeholder:text-faint"
            />
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1 text-[11px] text-faint">
                <kbd className="grid h-[16px] min-w-[16px] place-items-center rounded border border-border px-1 text-[10.5px] font-medium text-faint">
                  @
                </kbd>
                mention
              </span>
              <button
                type="submit"
                disabled={!input.trim() || busy}
                aria-label="Send"
                className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-accent text-white outline-none transition-[background-color,opacity] duration-150 hover:bg-accent-hover focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-40 motion-safe:active:scale-[0.96]"
              >
                <ArrowUp size={14} weight="bold" />
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* Trigger — a QUIET ghost affordance docked to the shell's bottom-right corner
          (Linear's "Ask Linear"): an icon + label button with a small history icon beside
          it. No fill, no border, no resting shadow — nearly invisible until wanted. */}
      <div className="flex items-center gap-0.5">
        <button
          type="button"
          onClick={() => {
            const willOpen = !open;
            setOpen(willOpen);
            if (willOpen) setShowHistory(false);
          }}
          aria-label="Ask warg"
          aria-expanded={open}
          className={cn(
            "flex h-7 items-center gap-1.5 rounded-control px-2 text-[12px] font-medium outline-none transition-colors duration-150 hover:bg-foreground/[0.05] focus-visible:ring-2 focus-visible:ring-accent/50",
            open ? "text-foreground" : "text-muted hover:text-foreground",
          )}
        >
          <Sparkle size={14} weight="regular" className="text-current" />
          Ask warg
        </button>
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            setShowHistory(true);
          }}
          aria-label="Chat history"
          title="Chat history"
          className="grid h-7 w-7 place-items-center rounded-control text-muted outline-none transition-colors duration-150 hover:bg-foreground/[0.05] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          <ClockCounterClockwise size={14} />
        </button>
      </div>
    </div>
  );
}

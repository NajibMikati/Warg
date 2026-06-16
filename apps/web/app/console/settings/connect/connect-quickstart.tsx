"use client";

/*
 * Connect building blocks — the reusable pieces the Gateway stepper assembles:
 * a masked API key field (reveal / copy / roll), the provider-key field
 * (encrypted on save, shown masked), a live "waiting for first request"
 * indicator, and the provider-tabbed code snippets.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, Copy, ArrowsClockwise, Lock, Eye, EyeSlash, ArrowRight } from "@phosphor-icons/react";
import { SiAnthropic } from "@icons-pack/react-simple-icons";
import { cn } from "@/lib/utils";
import { OpenAILogo } from "../brand-logos";
import { FrameworkMark } from "@/components/marketing/brand-marks";

type WargEvent = { metadata?: { gateway?: string } | null };

export type Provider = "openai" | "anthropic";

/* Real brand marks: Anthropic from Simple Icons, OpenAI from its official logo
 * (Simple Icons drops it for trademark). No text fallbacks. */
type LogoCmp = React.ComponentType<{ size?: number; color?: string; className?: string }>;
export const PROVIDER_LOGO: Record<Provider, LogoCmp> = {
  openai: OpenAILogo as LogoCmp,
  anthropic: SiAnthropic as LogoCmp,
};

/* ── API key — masked, with Reveal / Copy / Roll ───────────────────────────*/
export function ApiKeyField({
  rawKey,
  prefix,
  loading,
  onRoll,
}: {
  rawKey: string | null;
  prefix: string | null;
  loading: boolean;
  onRoll: () => void;
}) {
  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState(false);
  const masked = prefix ? `${prefix}${"•".repeat(20)}` : "warg_sk_…";
  const shown = loading ? "provisioning…" : revealed && rawKey ? rawKey : masked;

  return (
    <div className="flex items-center gap-1 rounded-md border border-border bg-background p-1 pl-2.5">
      <code className="flex-1 truncate font-mono text-[12px]">{shown}</code>
      <IconBtn
        title={revealed ? "Hide" : "Reveal"}
        onClick={() => setRevealed((v) => !v)}
        disabled={!rawKey}
      >
        {revealed ? <EyeSlash size={14} /> : <Eye size={14} />}
      </IconBtn>
      <IconBtn
        title="Copy"
        onClick={async () => {
          if (!rawKey) return;
          try {
            await navigator.clipboard.writeText(rawKey);
            setCopied(true);
            setTimeout(() => setCopied(false), 1400);
          } catch {}
        }}
        disabled={!rawKey}
      >
        {copied ? <Check size={14} weight="bold" /> : <Copy size={14} />}
      </IconBtn>
      <IconBtn title="Roll key (revokes the old one)" onClick={onRoll}>
        <ArrowsClockwise size={14} />
      </IconBtn>
    </div>
  );
}

function IconBtn({
  children,
  onClick,
  title,
  disabled,
}: {
  children: React.ReactNode;
  onClick: () => void;
  title: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      disabled={disabled}
      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted outline-none transition-colors duration-150 hover:bg-foreground/5 hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-40"
    >
      {children}
    </button>
  );
}

/* ── Live first-request status ─────────────────────────────────────────────
 * The "your request landed" confirmation every gateway/observability product
 * ships (Helicone, Stripe CLI, Resend): a calm status line that flips from
 * "listening" to "received", with a link straight to the logs. Folded into the
 * final setup step — never its own ceremony. */
export function WaitingIndicator({
  account,
  detect,
  idleLabel = "Listening for your first request",
  liveLabel = "First request received",
}: {
  account: string;
  /** Returns true once the relevant first event has landed. Defaults to "any event". */
  detect?: (events: WargEvent[]) => boolean;
  idleLabel?: string;
  liveLabel?: string;
}) {
  const [connected, setConnected] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    let stopped = false;
    const poll = async () => {
      try {
        const res = await fetch(`/api/events?account_id=${encodeURIComponent(account)}&limit=10`, {
          cache: "no-store",
        });
        const d = await res.json();
        const events: WargEvent[] = d.events ?? [];
        const landed = detect ? detect(events) : events.length > 0;
        if (landed && !stopped) {
          setConnected(true);
          if (timer.current) clearInterval(timer.current);
        }
      } catch {}
    };
    void poll();
    timer.current = setInterval(poll, 4000);
    return () => {
      stopped = true;
      if (timer.current) clearInterval(timer.current);
    };
  }, [account, detect]);

  return (
    <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2.5 shadow-card">
      {connected && <Check size={14} weight="bold" className="shrink-0 text-verified" />}
      <span className={cn("text-[12.5px]", connected ? "text-foreground" : "text-muted")}>
        {connected ? liveLabel : idleLabel}
      </span>
      <Link
        href="/console/monitor/events"
        className="ml-auto inline-flex items-center gap-1 text-[12px] font-medium text-accent underline-offset-2 hover:underline"
      >
        View in activity <ArrowRight size={12} />
      </Link>
    </div>
  );
}

/* ── Provider key (encrypted on save, shown masked) ────────────────────────*/
export function ProviderKeyField({ account }: { account: string }) {
  const [provider, setProvider] = useState<"openai" | "anthropic">("openai");
  const [value, setValue] = useState("");
  const [saving, setSaving] = useState(false);
  const [configured, setConfigured] = useState<{ provider: string; updated_at: string }[]>([]);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/provider-keys?account_id=${encodeURIComponent(account)}`, {
        cache: "no-store",
      });
      const d = await res.json();
      setConfigured(d.providers ?? []);
    } catch {}
  }, [account]);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    if (!value.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/provider-keys", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ account_id: account, provider, key: value.trim() }),
      });
      if (res.ok) {
        setValue("");
        void load();
      }
    } finally {
      setSaving(false);
    }
  };

  const savedFor = (p: string) => configured.find((c) => c.provider === p);

  return (
    <div className="flex flex-col gap-2">
      <p className="text-[12.5px] text-muted">
        Your OpenAI/Anthropic key. Encrypted at rest (AES-256-GCM) and never shown again.
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <select
          value={provider}
          onChange={(e) => setProvider(e.target.value as "openai" | "anthropic")}
          aria-label="Provider"
          className="h-9 rounded-md border border-border bg-background px-2 text-[13px] outline-none focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30"
        >
          <option value="openai">OpenAI</option>
          <option value="anthropic">Anthropic</option>
        </select>
        <input
          type="password"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={provider === "openai" ? "sk-…" : "sk-ant-…"}
          aria-label="Provider API key"
          className="h-9 flex-1 rounded-md border border-border bg-background px-2.5 font-mono text-[13px] outline-none placeholder:font-sans placeholder:text-faint focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30"
        />
        <button
          type="button"
          onClick={save}
          disabled={saving || !value.trim()}
          className="inline-flex h-9 items-center gap-1.5 rounded-md bg-accent px-3 text-[13px] font-medium text-white outline-none transition-colors duration-150 hover:bg-accent-hover focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50"
        >
          <Lock size={14} /> Save
        </button>
      </div>
      <div className="flex flex-col gap-1">
        {(["openai", "anthropic"] as const).map((p) => {
          const s = savedFor(p);
          return (
            <div key={p} className="flex items-center justify-between text-[12.5px]">
              <span className="inline-flex items-center gap-1.5 text-secondary">
                <FrameworkMark id={p} size={14} />
                {p === "openai" ? "OpenAI" : "Anthropic"}
              </span>
              {s ? (
                <span className="inline-flex items-center gap-1.5 text-verified">
                  <Check size={14} weight="bold" />
                  <span className="font-mono text-foreground">saved ••••••••</span>
                  <span className="text-muted">
                    · updated {new Date(s.updated_at).toLocaleDateString()}
                  </span>
                </span>
              ) : (
                <span className="text-muted">not set</span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ── Integrations ──────────────────────────────────────────────────────────
 * warg's gateway is OpenAI- and Anthropic-compatible. Every framework below is
 * a client that talks one of those two protocols, so "connecting" it is just
 * pointing its base URL at warg — no rewrites. We treat providers and the
 * frameworks that wrap them as one pick list (the Helicone/Portkey pattern) and
 * generate the exact setup for whichever you choose. */
export type IntegrationId =
  | "openai"
  | "anthropic"
  | "langchain"
  | "langgraph"
  | "llamaindex"
  | "crewai"
  | "autogen"
  | "pydantic"
  | "vercel"
  | "mastra";

export type Integration = {
  id: IntegrationId;
  name: string;
  /** Which gateway protocol it speaks → which base URL it points at. */
  protocol: Provider;
  /** Snippet language label shown on the code block. */
  lang: string;
  /** Native model provider vs. a framework that wraps one. */
  group: "provider" | "framework";
};

export const INTEGRATIONS: Integration[] = [
  { id: "openai", name: "OpenAI", protocol: "openai", lang: "python", group: "provider" },
  { id: "anthropic", name: "Anthropic", protocol: "anthropic", lang: "python", group: "provider" },
  { id: "langchain", name: "LangChain", protocol: "openai", lang: "python", group: "framework" },
  { id: "langgraph", name: "LangGraph", protocol: "openai", lang: "python", group: "framework" },
  { id: "llamaindex", name: "LlamaIndex", protocol: "openai", lang: "python", group: "framework" },
  { id: "crewai", name: "CrewAI", protocol: "openai", lang: "python", group: "framework" },
  { id: "autogen", name: "AutoGen", protocol: "openai", lang: "python", group: "framework" },
  { id: "pydantic", name: "Pydantic AI", protocol: "openai", lang: "python", group: "framework" },
  { id: "vercel", name: "Vercel AI SDK", protocol: "openai", lang: "typescript", group: "framework" },
  { id: "mastra", name: "Mastra", protocol: "openai", lang: "typescript", group: "framework" },
];

export const INTEGRATION_BY_ID: Record<IntegrationId, Integration> = Object.fromEntries(
  INTEGRATIONS.map((i) => [i.id, i]),
) as Record<IntegrationId, Integration>;

export function snippetFor(
  id: IntegrationId,
  ctx: { openaiBase: string; anthropicBase: string; keyValue: string },
): string {
  const k = ctx.keyValue;
  const base = INTEGRATION_BY_ID[id].protocol === "anthropic" ? ctx.anthropicBase : ctx.openaiBase;
  switch (id) {
    case "openai":
      return `from openai import OpenAI

client = OpenAI(
    base_url="${base}",   # ← the only change
    api_key="${k}",      # your Warg key
)

client.chat.completions.create(
    model="gpt-4o-mini",
    messages=[{"role": "user", "content": "hello"}],
    extra_headers={                  # identify agents (any number per key)
        "x-warg-agent-id": "support-bot",
        "x-warg-session-id": "sess-001",
    },
)`;
    case "anthropic":
      return `import anthropic

client = anthropic.Anthropic(
    base_url="${base}",  # ← the only change
    api_key="${k}",        # your Warg key
)

client.messages.create(
    model="claude-3-5-sonnet-latest",
    max_tokens=512,
    messages=[{"role": "user", "content": "hello"}],
    extra_headers={"x-warg-agent-id": "support-bot"},
)`;
    case "langchain":
      return `from langchain_openai import ChatOpenAI

llm = ChatOpenAI(
    model="gpt-4o-mini",
    base_url="${base}",   # ← the only change
    api_key="${k}",      # your Warg key
    default_headers={"x-warg-agent-id": "support-bot"},
)

llm.invoke("hello")`;
    case "langgraph":
      return `from langchain_openai import ChatOpenAI

# Point the model at warg once; every node in your graph is now gated.
llm = ChatOpenAI(
    model="gpt-4o-mini",
    base_url="${base}",   # ← the only change
    api_key="${k}",      # your Warg key
    default_headers={"x-warg-agent-id": "support-bot"},
)`;
    case "llamaindex":
      return `from llama_index.llms.openai import OpenAI

llm = OpenAI(
    model="gpt-4o-mini",
    api_base="${base}",   # ← the only change
    api_key="${k}",      # your Warg key
    default_headers={"x-warg-agent-id": "support-bot"},
)

llm.complete("hello")`;
    case "crewai":
      return `from crewai import LLM

llm = LLM(
    model="openai/gpt-4o-mini",
    base_url="${base}",   # ← the only change
    api_key="${k}",      # your Warg key
)`;
    case "autogen":
      return `from autogen_ext.models.openai import OpenAIChatCompletionClient

client = OpenAIChatCompletionClient(
    model="gpt-4o-mini",
    base_url="${base}",   # ← the only change
    api_key="${k}",      # your Warg key
)`;
    case "pydantic":
      return `from pydantic_ai import Agent
from pydantic_ai.models.openai import OpenAIChatModel
from pydantic_ai.providers.openai import OpenAIProvider

model = OpenAIChatModel(
    "gpt-4o-mini",
    provider=OpenAIProvider(
        base_url="${base}",   # ← the only change
        api_key="${k}",      # your Warg key
    ),
)
agent = Agent(model)`;
    case "vercel":
      return `import { createOpenAI } from "@ai-sdk/openai";
import { generateText } from "ai";

const warg = createOpenAI({
  baseURL: "${base}",   // ← the only change
  apiKey: "${k}",       // your Warg key
  headers: { "x-warg-agent-id": "support-bot" },
});

await generateText({
  model: warg("gpt-4o-mini"),
  prompt: "hello",
});`;
    case "mastra":
      return `import { Agent } from "@mastra/core/agent";
import { createOpenAI } from "@ai-sdk/openai";

const warg = createOpenAI({
  baseURL: "${base}",   // ← the only change
  apiKey: "${k}",       // your Warg key
  headers: { "x-warg-agent-id": "support-bot" },
});

export const supportBot = new Agent({
  name: "support-bot",
  model: warg("gpt-4o-mini"),
});`;
  }
}

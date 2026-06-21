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
import { FrameworkMark, type FrameworkId } from "@/components/marketing/brand-marks";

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
    <div className="flex items-center gap-1 rounded-lg border border-border bg-background p-1 pl-2.5">
      <code className="flex-1 truncate font-mono text-[13px]">{shown}</code>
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
      className="ui-tap inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted outline-none [@media(hover:hover)and(pointer:fine)]:hover:bg-foreground/5 [@media(hover:hover)and(pointer:fine)]:hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-40"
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
  idleLabel = "Listening for your first request…",
  liveLabel = "First request received",
  onReceived,
}: {
  account: string;
  /** Returns true once the relevant first event has landed. Defaults to "any event". */
  detect?: (events: WargEvent[]) => boolean;
  idleLabel?: string;
  liveLabel?: string;
  /** Fired once, the moment the first matching event lands (drives the step tick). */
  onReceived?: () => void;
}) {
  const [connected, setConnected] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const fired = useRef(false);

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
          if (!fired.current) {
            fired.current = true;
            onReceived?.();
          }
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
  }, [account, detect, onReceived]);

  return (
    <div
      className={cn(
        "flex items-center gap-2 rounded-xl border px-3 py-2.5 transition-colors duration-200",
        connected ? "border-verified/30 bg-verified/[0.05]" : "border-border bg-card",
      )}
    >
      {connected ? (
        <span className="ui-settle grid h-4 w-4 shrink-0 place-items-center rounded-full bg-verified text-white">
          <Check size={10} weight="bold" />
        </span>
      ) : (
        <span className="relative grid h-4 w-4 shrink-0 place-items-center">
          <span className="absolute h-2 w-2 animate-ping rounded-full bg-accent/40" />
          <span className="h-1.5 w-1.5 rounded-full bg-accent" />
        </span>
      )}
      <span className={cn("text-[13px]", connected ? "font-medium text-foreground" : "text-muted")}>
        {connected ? liveLabel : idleLabel}
      </span>
      <Link
        href="/console/monitor/events"
        className="ml-auto inline-flex items-center gap-1 text-[13px] font-medium text-accent underline-offset-2 hover:underline"
      >
        View in activity <ArrowRight size={12} />
      </Link>
    </div>
  );
}

/*
 * Workspace-key REFERENCE — the user's warg key is theirs to USE, not something
 * they give warg. On Connect we only reference it: reveal + copy + a link to the
 * API keys tab (the single source of truth for create/rotate/revoke). No roll
 * widget here, so the two credential concepts never blur together.
 */
export function WorkspaceKeyReference({
  rawKey,
  prefix,
  loading,
}: {
  rawKey: string | null;
  prefix: string | null;
  loading: boolean;
}) {
  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState(false);
  const masked = prefix ? `${prefix}${"•".repeat(20)}` : "warg_sk_…";
  const shown = loading ? "provisioning…" : revealed && rawKey ? rawKey : masked;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-1 rounded-lg border border-border bg-background p-1 pl-2.5">
        <code className="flex-1 truncate font-mono text-[13px]">{shown}</code>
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
              setTimeout(() => setCopied(false), 1000);
            } catch {}
          }}
          disabled={!rawKey}
        >
          {copied ? <Check size={14} weight="bold" className="text-verified" /> : <Copy size={14} />}
        </IconBtn>
      </div>
      <div className="flex items-center justify-between">
        <span className="text-[11px] text-faint">
          Server-only. Keep it on your backend; never ship it to a browser.
        </span>
        <Link
          href="/console/settings/keys"
          className="inline-flex items-center gap-1 text-[11px] font-medium text-accent underline-offset-2 hover:underline"
        >
          Manage in API keys <ArrowRight size={11} />
        </Link>
      </div>
    </div>
  );
}

/* ── Provider key (encrypted on save, shown masked) ────────────────────────*/
export function ProviderKeyField({
  account,
  provider: controlledProvider,
  onSavedChange,
}: {
  account: string;
  /** When set, the field follows this provider and hides its own selector. */
  provider?: Provider;
  /** Lifts "is the currently-shown provider's key saved?" up to drive a step tick. */
  onSavedChange?: (saved: boolean) => void;
}) {
  const [internalProvider, setInternalProvider] = useState<Provider>("openai");
  const provider = controlledProvider ?? internalProvider;
  const setProvider = setInternalProvider;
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
    onSavedChange?.(configured.some((c) => c.provider === provider));
  }, [configured, provider, onSavedChange]);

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
      <p className="text-[13px] text-muted">
        Your {provider === "openai" ? "OpenAI" : "Anthropic"} key. Encrypted at rest
        (AES-256-GCM) and never shown again.
      </p>
      <div className="flex flex-wrap items-end gap-2">
        {!controlledProvider && (
          <select
            value={provider}
            onChange={(e) => setProvider(e.target.value as Provider)}
            aria-label="Provider"
            className="ui-tap h-9 rounded-lg border border-border bg-background px-2 text-[13px] outline-none focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30"
          >
            <option value="openai">OpenAI</option>
            <option value="anthropic">Anthropic</option>
          </select>
        )}
        <input
          type="password"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={provider === "openai" ? "sk-…" : "sk-ant-…"}
          aria-label="Provider API key"
          className="ui-tap h-9 flex-1 rounded-lg border border-border bg-background px-2.5 font-mono text-[13px] outline-none placeholder:font-sans placeholder:text-faint focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30"
        />
        <button
          type="button"
          onClick={save}
          disabled={saving || !value.trim()}
          className="ui-press inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-3 text-[13px] font-medium text-white outline-none [@media(hover:hover)and(pointer:fine)]:hover:bg-accent-hover focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50"
        >
          <Lock size={14} /> Save
        </button>
      </div>
      <div className="flex flex-col gap-1">
        {(controlledProvider ? [controlledProvider] : (["openai", "anthropic"] as const)).map((p) => {
          const s = savedFor(p);
          return (
            <div key={p} className="flex items-center justify-between text-[13px]">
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
                <span className="text-muted">Not set</span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ── Provider × Client ─────────────────────────────────────────────────────
 * warg's gateway speaks two protocols: OpenAI and Anthropic. Those are the only
 * real PROVIDERS — they decide the base URL and which key warg uses upstream.
 * A framework (LangChain, LlamaIndex, …) is not a provider; it's a CLIENT that
 * wraps one. So setup is two independent choices: which provider, and how you
 * call it. We generate the exact snippet for that pair — including framework +
 * Anthropic, which a single merged list got wrong. */
export type ProviderId = Provider; // "openai" | "anthropic"
export type ClientId =
  | "direct"
  | "langchain"
  | "langgraph"
  | "llamaindex"
  | "crewai"
  | "autogen"
  | "pydantic"
  | "vercel"
  | "mastra";

export const PROVIDERS: { id: ProviderId; name: string }[] = [
  { id: "openai", name: "OpenAI" },
  { id: "anthropic", name: "Anthropic" },
];

export type ClientDef = {
  id: ClientId;
  name: string;
  lang: string;
  /** Brand mark id for the picker; null for the plain provider SDK. */
  brand: FrameworkId | null;
};

export const CLIENTS: ClientDef[] = [
  { id: "direct", name: "Direct SDK", lang: "python", brand: null },
  { id: "langchain", name: "LangChain", lang: "python", brand: "langchain" },
  { id: "langgraph", name: "LangGraph", lang: "python", brand: "langgraph" },
  { id: "llamaindex", name: "LlamaIndex", lang: "python", brand: "llamaindex" },
  { id: "crewai", name: "CrewAI", lang: "python", brand: "crewai" },
  { id: "autogen", name: "AutoGen", lang: "python", brand: "autogen" },
  { id: "pydantic", name: "Pydantic AI", lang: "python", brand: "pydantic" },
  { id: "vercel", name: "Vercel AI SDK", lang: "typescript", brand: "vercel" },
  { id: "mastra", name: "Mastra", lang: "typescript", brand: "mastra" },
];

export const CLIENT_BY_ID: Record<ClientId, ClientDef> = Object.fromEntries(
  CLIENTS.map((c) => [c.id, c]),
) as Record<ClientId, ClientDef>;

export function snippetFor(
  provider: ProviderId,
  client: ClientId,
  ctx: { openaiBase: string; anthropicBase: string; keyValue: string },
): string {
  const k = ctx.keyValue;
  const oa = provider === "openai";
  const base = oa ? ctx.openaiBase : ctx.anthropicBase;
  const model = oa ? "gpt-4o-mini" : "claude-3-5-sonnet-latest";

  switch (client) {
    case "direct":
      return oa
        ? `from openai import OpenAI

client = OpenAI(
    base_url="${base}",   # ← the only change
    api_key="${k}",      # your Warg key
)

client.chat.completions.create(
    model="${model}",
    messages=[{"role": "user", "content": "hello"}],
    extra_headers={                  # identify agents (any number per key)
        "x-warg-agent-id": "support-bot",
        "x-warg-session-id": "sess-001",
    },
)`
        : `import anthropic

client = anthropic.Anthropic(
    base_url="${base}",  # ← the only change
    api_key="${k}",        # your Warg key
)

client.messages.create(
    model="${model}",
    max_tokens=512,
    messages=[{"role": "user", "content": "hello"}],
    extra_headers={"x-warg-agent-id": "support-bot"},
)`;
    case "langchain":
      return oa
        ? `from langchain_openai import ChatOpenAI

llm = ChatOpenAI(
    model="${model}",
    base_url="${base}",   # ← the only change
    api_key="${k}",      # your Warg key
    default_headers={"x-warg-agent-id": "support-bot"},
)

llm.invoke("hello")`
        : `from langchain_anthropic import ChatAnthropic

llm = ChatAnthropic(
    model="${model}",
    base_url="${base}",  # ← the only change
    api_key="${k}",        # your Warg key
    default_headers={"x-warg-agent-id": "support-bot"},
)

llm.invoke("hello")`;
    case "langgraph":
      return oa
        ? `from langchain_openai import ChatOpenAI

# Point the model at warg once; every node in your graph is now gated.
llm = ChatOpenAI(
    model="${model}",
    base_url="${base}",   # ← the only change
    api_key="${k}",      # your Warg key
    default_headers={"x-warg-agent-id": "support-bot"},
)`
        : `from langchain_anthropic import ChatAnthropic

# Point the model at warg once; every node in your graph is now gated.
llm = ChatAnthropic(
    model="${model}",
    base_url="${base}",  # ← the only change
    api_key="${k}",        # your Warg key
    default_headers={"x-warg-agent-id": "support-bot"},
)`;
    case "llamaindex":
      return oa
        ? `from llama_index.llms.openai import OpenAI

llm = OpenAI(
    model="${model}",
    api_base="${base}",   # ← the only change
    api_key="${k}",      # your Warg key
    default_headers={"x-warg-agent-id": "support-bot"},
)

llm.complete("hello")`
        : `from llama_index.llms.anthropic import Anthropic

llm = Anthropic(
    model="${model}",
    base_url="${base}",  # ← the only change
    api_key="${k}",        # your Warg key
    default_headers={"x-warg-agent-id": "support-bot"},
)

llm.complete("hello")`;
    case "crewai":
      return `from crewai import LLM

llm = LLM(
    model="${oa ? "openai" : "anthropic"}/${model}",
    base_url="${base}",   # ← the only change
    api_key="${k}",      # your Warg key
)`;
    case "autogen":
      return oa
        ? `from autogen_ext.models.openai import OpenAIChatCompletionClient

client = OpenAIChatCompletionClient(
    model="${model}",
    base_url="${base}",   # ← the only change
    api_key="${k}",      # your Warg key
)`
        : `from autogen_ext.models.anthropic import AnthropicChatCompletionClient

client = AnthropicChatCompletionClient(
    model="${model}",
    base_url="${base}",  # ← the only change
    api_key="${k}",        # your Warg key
)`;
    case "pydantic":
      return oa
        ? `from pydantic_ai import Agent
from pydantic_ai.models.openai import OpenAIChatModel
from pydantic_ai.providers.openai import OpenAIProvider

model = OpenAIChatModel(
    "${model}",
    provider=OpenAIProvider(
        base_url="${base}",   # ← the only change
        api_key="${k}",      # your Warg key
    ),
)
agent = Agent(model)`
        : `from pydantic_ai import Agent
from pydantic_ai.models.anthropic import AnthropicModel
from pydantic_ai.providers.anthropic import AnthropicProvider

model = AnthropicModel(
    "${model}",
    provider=AnthropicProvider(
        base_url="${base}",  # ← the only change
        api_key="${k}",        # your Warg key
    ),
)
agent = Agent(model)`;
    case "vercel":
      return oa
        ? `import { createOpenAI } from "@ai-sdk/openai";
import { generateText } from "ai";

const warg = createOpenAI({
  baseURL: "${base}",   // ← the only change
  apiKey: "${k}",       // your Warg key
  headers: { "x-warg-agent-id": "support-bot" },
});

await generateText({
  model: warg("${model}"),
  prompt: "hello",
});`
        : `import { createAnthropic } from "@ai-sdk/anthropic";
import { generateText } from "ai";

const warg = createAnthropic({
  baseURL: "${base}",  // ← the only change
  apiKey: "${k}",       // your Warg key
  headers: { "x-warg-agent-id": "support-bot" },
});

await generateText({
  model: warg("${model}"),
  prompt: "hello",
});`;
    case "mastra":
      return oa
        ? `import { Agent } from "@mastra/core/agent";
import { createOpenAI } from "@ai-sdk/openai";

const warg = createOpenAI({
  baseURL: "${base}",   // ← the only change
  apiKey: "${k}",       // your Warg key
  headers: { "x-warg-agent-id": "support-bot" },
});

export const supportBot = new Agent({
  name: "support-bot",
  model: warg("${model}"),
});`
        : `import { Agent } from "@mastra/core/agent";
import { createAnthropic } from "@ai-sdk/anthropic";

const warg = createAnthropic({
  baseURL: "${base}",  // ← the only change
  apiKey: "${k}",       // your Warg key
  headers: { "x-warg-agent-id": "support-bot" },
});

export const supportBot = new Agent({
  name: "support-bot",
  model: warg("${model}"),
});`;
  }
}
